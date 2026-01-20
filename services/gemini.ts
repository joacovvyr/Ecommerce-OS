import { GoogleGenAI, GenerateContentResponse } from "@google/genai";
import { ProductDescription } from "../types";

// Helper to get client
const getClient = () => new GoogleGenAI({ apiKey: process.env.API_KEY });

// Retry helper for flaky APIs (503s)
const retryOperation = async <T>(operation: () => Promise<T>, retries = 2, delay = 2000): Promise<T> => {
  try {
    return await operation();
  } catch (error: any) {
    if (retries > 0 && (error.message?.includes('503') || error.message?.includes('Deadline') || error.message?.includes('UNAVAILABLE'))) {
      console.warn(`Retrying operation due to error: ${error.message}`);
      await new Promise(resolve => setTimeout(resolve, delay));
      return retryOperation(operation, retries - 1, delay * 2);
    }
    throw error;
  }
};

// Helper to extract JSON from potentially markdown-wrapped text
const extractJSON = (text: string): any => {
  try {
    // Try parsing directly first
    return JSON.parse(text);
  } catch (e) {
    // Look for markdown code blocks
    const match = text.match(/```json\s*([\s\S]*?)\s*```/) || text.match(/```\s*([\s\S]*?)\s*```/);
    if (match && match[1]) {
      try {
        return JSON.parse(match[1]);
      } catch (e2) {
        console.error("Failed to parse extracted JSON block", e2);
      }
    }
    // Try finding the first { and last }
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start !== -1 && end !== -1) {
      try {
        return JSON.parse(text.substring(start, end + 1));
      } catch (e3) {
        console.error("Failed to parse JSON substring", e3);
      }
    }
    throw new Error("Could not parse response as JSON");
  }
};

export const generateProductDescription = async (productName: string): Promise<ProductDescription> => {
  const ai = getClient();
  
  const prompt = `SEARCH GOOGLE for real, accurate technical specifications and details about: "${productName}".
  
  Based strictly on the search results, generate a professional e-commerce product sheet in Spanish.
  
  Return ONLY a valid JSON object with this exact structure:
  {
    "title": "Optimized SEO Title",
    "shortDescription": "2-3 persuasive sentences",
    "longDescription": "Detailed description based on real facts",
    "technicalSpecs": [
      { "name": "Spec Name", "value": "Real Value" }
    ],
    "features": ["Feature 1", "Feature 2", "Feature 3", "Feature 4", "Feature 5"],
    "seoKeywords": ["keyword1", "keyword2", "keyword3", "keyword4", "keyword5"]
  }
  
  If real specific numbers aren't found, use accurate estimates for the product category but prefer "N/A" over inventing false numbers.`;

  const response: GenerateContentResponse = await retryOperation(() => ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }]
    }
  }));

  const text = response.text;
  if (!text) throw new Error("No description generated");
  
  const data = extractJSON(text) as ProductDescription;

  const sources = response.candidates?.[0]?.groundingMetadata?.groundingChunks
    ?.map((chunk: any) => chunk.web)
    .filter((web: any) => web?.uri && web?.title)
    .map((web: any) => ({ title: web.title, uri: web.uri })) || [];

  return { ...data, sources };
};

// Use a public image proxy to handle CORS and resizing
// This allows the images to be drawn on canvas for editing/saving
const getProxyUrl = (url: string) => {
    // weserv.nl is a reliable open source image proxy
    return `https://images.weserv.nl/?url=${encodeURIComponent(url)}&w=1200&output=jpg&q=90`;
};

export const searchRealImages = async (productName: string): Promise<{ url: string; label: string }[]> => {
  const ai = getClient();
  
  // We use the TEXT model to search for URLs. 
  // This mimics a "Google Image Search" by finding direct links.
  const prompt = `You are a product image search engine. 
  Perform a Google Search to find 6 high-quality, direct image URLs for the product: "${productName}".
  
  Rules:
  1. The URLs must point directly to image files (jpg, png, webp).
  2. Prefer clean product shots, white background if available, or professional lifestyle shots.
  3. Avoid generic placeholder images.
  4. Return ONLY a valid JSON object with a property "images" containing an array of strings (the URLs).
  Example: { "images": ["https://site.com/img1.jpg", "https://site.com/img2.png"] }`;

  try {
    const response: GenerateContentResponse = await retryOperation(() => ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
        config: {
            tools: [{ googleSearch: {} }],
            responseMimeType: "application/json"
        }
    }));

    const text = response.text;
    if (!text) return [];

    const data = extractJSON(text);
    const urls: string[] = data.images || [];

    return urls.map((url, index) => ({
        url: getProxyUrl(url), // Wrap in proxy for CORS/Resize
        label: `Resultado Web ${index + 1}`
    }));
  } catch (e) {
      console.error("Search failed", e);
      return [];
  }
};

// Helper to convert proxy URL to base64 for the removeBackground API
const urlToBase64 = async (url: string): Promise<string> => {
    const response = await fetch(url);
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
};

export const removeBackgroundAI = async (imageUrl: string): Promise<string> => {
  const ai = getClient();
  
  // If the image is a URL (not base64 yet), convert it.
  // The imageUrl passed here is likely the Proxy URL, so fetch works (CORS allowed).
  let base64Image = imageUrl;
  if (imageUrl.startsWith('http')) {
      base64Image = await urlToBase64(imageUrl);
  }

  const data = base64Image.split(',')[1];
  const mimeType = base64Image.substring(base64Image.indexOf(':') + 1, base64Image.indexOf(';'));

  const prompt = "Detect the main object. Remove background completely. Return object on pure solid white background #FFFFFF. Keep high quality.";

  const response: GenerateContentResponse = await retryOperation(() => ai.models.generateContent({
    model: 'gemini-2.5-flash-image', 
    contents: {
      parts: [
        { inlineData: { mimeType, data } },
        { text: prompt }
      ]
    }
  }));

  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData && part.inlineData.data) {
      return `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`;
    }
  }
  
  throw new Error("Could not process background removal");
};