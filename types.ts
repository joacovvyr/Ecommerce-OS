export interface ProductDescription {
  title: string;
  shortDescription: string;
  longDescription: string;
  technicalSpecs: { name: string; value: string }[];
  features: string[];
  seoKeywords: string[];
  sources?: { title: string; uri: string }[];
}

export interface GeneratedImage {
  id: string;
  url: string; // Base64 data URL
  selected: boolean;
  label?: string; // e.g. "Vista Frontal", "Vista Lateral"
  status: 'loading' | 'success' | 'error';
}

export enum AppTab {
  SEARCH = 'SEARCH', // Results (Images)
  DESCRIPTION = 'DESCRIPTION', // Technical text
}

export interface EditorState {
  scale: number;
  position: { x: number; y: number };
}