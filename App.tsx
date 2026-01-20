import React, { useState, useEffect } from 'react';
import { generateProductDescription, searchRealImages, removeBackgroundAI } from './services/gemini';
import { AppTab, ProductDescription, GeneratedImage } from './types';
import { ImageEditor } from './components/ImageEditor';

// Interface for the AI Studio injected object
declare global {
  // Augment the existing AIStudio interface to include the required methods.
  // The Window interface already has 'aistudio: AIStudio' defined in the global scope.
  interface AIStudio {
    hasSelectedApiKey: () => Promise<boolean>;
    openSelectKey: () => Promise<void>;
  }
}

const generateId = () => Math.random().toString(36).substr(2, 9);

const App: React.FC = () => {
  const [query, setQuery] = useState('');
  const [globalLoading, setGlobalLoading] = useState(false); // Only for initial setup or background removal
  const [activeTab, setActiveTab] = useState<AppTab>(AppTab.SEARCH);
  const [hasSearched, setHasSearched] = useState(false);
  const [apiKeyReady, setApiKeyReady] = useState(false);
  const [searchingImages, setSearchingImages] = useState(false);
  
  // Data State
  const [description, setDescription] = useState<ProductDescription | null>(null);
  const [descriptionLoading, setDescriptionLoading] = useState(false);
  const [images, setImages] = useState<GeneratedImage[]>([]);
  
  const [editorImage, setEditorImage] = useState<GeneratedImage | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Check for API Key on mount
  useEffect(() => {
    const checkKey = async () => {
      if (window.aistudio && await window.aistudio.hasSelectedApiKey()) {
        setApiKeyReady(true);
      }
    };
    checkKey();
  }, []);

  const handleSelectKey = async () => {
    if (window.aistudio) {
      await window.aistudio.openSelectKey();
      // Assume success to mitigate race condition
      setApiKeyReady(true);
      setError(null);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    if (!apiKeyReady && window.aistudio) {
        await handleSelectKey();
    }

    // Reset State
    setError(null);
    setDescription(null);
    setHasSearched(true);
    setActiveTab(AppTab.SEARCH);
    setImages([]);

    // Start Processes
    setDescriptionLoading(true);
    setSearchingImages(true);

    // 1. Fetch Description
    generateProductDescription(query)
        .then(res => {
            setDescription(res);
        })
        .catch(err => {
            console.error("Desc Error", err);
        })
        .finally(() => setDescriptionLoading(false));

    // 2. Search Real Images
    searchRealImages(query)
        .then(results => {
            if (results.length === 0) {
                 // Fallback or just empty
                 setImages([]);
                 setError("No se encontraron imágenes públicas directas. Intenta ser más específico.");
            } else {
                 const newImages: GeneratedImage[] = results.map(r => ({
                     id: generateId(),
                     url: r.url,
                     label: r.label,
                     selected: false,
                     status: 'success'
                 }));
                 setImages(newImages);
            }
        })
        .catch(err => {
             console.error("Image Search Error", err);
             setError("Error al buscar imágenes. Verifica tu conexión o intenta de nuevo.");
        })
        .finally(() => setSearchingImages(false));
  };

  const handleRemoveBackground = async (img: GeneratedImage) => {
    setGlobalLoading(true);
    try {
        const newUrl = await removeBackgroundAI(img.url);
        // Add new image
        const newImg: GeneratedImage = { 
            id: generateId(), 
            url: newUrl, 
            label: 'Fondo Blanco (IA)', 
            selected: true,
            status: 'success'
        };
        setImages(prev => [newImg, ...prev]);
        setActiveTab(AppTab.SEARCH); // Ensure we stay on images to see the result
    } catch (e) {
        console.error(e);
        setError("Error al quitar el fondo. La imagen original podría estar protegida o ser inaccesible.");
    } finally {
        setGlobalLoading(false);
    }
  };

  const handleDownload = (url: string, filename: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const copyToClipboard = () => {
     if (!description) return;
     let text = `${description.title}\n\n${description.shortDescription}\n\n${description.longDescription}\n\nESPECIFICACIONES:\n`;
     description.technicalSpecs.forEach((spec) => {
         text += `- ${spec.name}: ${spec.value}\n`;
     });
     text += `\nCARACTERISTICAS:\n${description.features.map(f => `- ${f}`).join('\n')}`;
     
     navigator.clipboard.writeText(text);
     alert("Descripción copiada al portapapeles");
  };

  if (!apiKeyReady) {
      return (
        <div className="flex flex-col h-screen bg-slate-50 items-center justify-center p-4">
            <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 text-center border border-gray-100">
                <div className="w-20 h-20 bg-brand-100 text-brand-600 rounded-2xl flex items-center justify-center mx-auto mb-6">
                    <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" /></svg>
                </div>
                <h1 className="text-2xl font-bold text-gray-900 mb-2">Configuración Requerida</h1>
                <p className="text-gray-500 mb-8">
                    Para usar las funciones avanzadas de <b>Generación de Imágenes Reales</b> y <b>Búsqueda en Google</b>, necesitas seleccionar una API Key válida (Proyecto con facturación habilitada).
                </p>
                
                {error && (
                    <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                        {error}
                    </div>
                )}

                <button 
                    onClick={handleSelectKey}
                    className="w-full py-4 bg-brand-600 hover:bg-brand-700 text-white rounded-xl font-bold text-lg shadow-lg shadow-brand-500/30 transition-all active:scale-95 flex items-center justify-center gap-2"
                >
                    Seleccionar API Key
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" /></svg>
                </button>
                <p className="mt-4 text-xs text-gray-400">
                    <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noreferrer" className="underline hover:text-brand-600">Ver información de facturación</a>
                </p>
            </div>
        </div>
      );
  }

  return (
    <div className="flex flex-col h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-brand-600 rounded-lg flex items-center justify-center text-white font-bold text-xl shadow-brand-500/30 shadow-lg">Q</div>
            <h1 className="text-xl font-bold text-gray-900 tracking-tight">QuickProduct AI</h1>
          </div>
          
          <div className="flex items-center gap-4">
              <button onClick={() => setApiKeyReady(false)} className="text-xs font-medium text-gray-400 hover:text-brand-600">
                  Cambiar API Key
              </button>
              <div className="hidden md:flex text-sm text-gray-500 bg-gray-100 px-3 py-1 rounded-full">
                 Modo: Búsqueda Web Real & Edición
              </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-hidden flex flex-col max-w-7xl mx-auto w-full px-4 py-6">
        
        {/* Search Section */}
        <div className="mb-6 w-full max-w-4xl mx-auto">
          <form onSubmit={handleSearch} className="relative flex gap-2">
            <div className="relative flex-1">
                <input
                type="text"
                className="w-full pl-12 pr-4 py-4 rounded-xl border border-gray-200 shadow-sm focus:ring-2 focus:ring-brand-500 focus:border-brand-500 text-lg transition-all outline-none"
                placeholder="Ej: iPhone 15 Pro Max Titanium Natural 256GB..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                disabled={globalLoading || searchingImages}
                />
                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                </div>
            </div>
            <button 
              type="submit"
              disabled={globalLoading || searchingImages}
              className="px-8 bg-brand-600 text-white rounded-xl font-bold text-lg hover:bg-brand-700 disabled:opacity-70 disabled:cursor-not-allowed transition-all shadow-md active:scale-95 min-w-[140px]"
            >
              {globalLoading || searchingImages ? (
                  <span className="flex items-center gap-2">
                      <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                      {searchingImages ? 'Buscando...' : 'Procesando'}
                  </span>
              ) : 'Buscar'}
            </button>
          </form>
          <div className="text-center mt-2 text-xs text-gray-400">
             Búsqueda de imágenes reales y redacción técnica automatizada
          </div>
        </div>

        {error && (
            <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-center animate-pulse">
                {error}
            </div>
        )}

        {/* Content Area */}
        {hasSearched && (
            <div className="flex-1 flex flex-col overflow-hidden bg-white rounded-2xl shadow-xl border border-gray-200">
                
                {/* Tabs Header */}
                <div className="flex border-b border-gray-200 bg-gray-50/50">
                    <button 
                        onClick={() => setActiveTab(AppTab.SEARCH)}
                        className={`flex-1 py-4 text-center font-bold text-sm md:text-base flex items-center justify-center gap-2 transition-colors border-b-2 ${activeTab === AppTab.SEARCH ? 'border-brand-600 text-brand-700 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-100'}`}
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                        Resultados Web ({images.length})
                    </button>
                    <button 
                        onClick={() => setActiveTab(AppTab.DESCRIPTION)}
                        className={`flex-1 py-4 text-center font-bold text-sm md:text-base flex items-center justify-center gap-2 transition-colors border-b-2 ${activeTab === AppTab.DESCRIPTION ? 'border-brand-600 text-brand-700 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-100'}`}
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                        Descripción {descriptionLoading && <span className="animate-pulse ml-2">...</span>}
                    </button>
                </div>

                {/* Tab Content */}
                <div className="flex-1 overflow-y-auto p-6 bg-gray-50/30">
                    
                    {/* IMAGES TAB */}
                    {activeTab === AppTab.SEARCH && (
                        <div className="h-full">
                            {searchingImages ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 pb-20">
                                     {[1,2,3,4].map(i => (
                                         <div key={i} className="bg-white rounded-xl shadow-sm p-4 h-64 animate-pulse flex items-center justify-center">
                                             <div className="text-gray-300">Buscando...</div>
                                         </div>
                                     ))}
                                </div>
                            ) : images.length > 0 ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 pb-20">
                                    {images.map((img) => (
                                        <div key={img.id} className="group bg-white rounded-xl shadow-sm hover:shadow-md border border-gray-100 overflow-hidden transition-all flex flex-col">
                                            <div className="p-2 border-b border-gray-50 flex justify-between items-center text-xs text-gray-400 bg-gray-50/50">
                                                <span className="truncate max-w-[150px]">{img.label}</span>
                                                <span className="font-mono">Web</span>
                                            </div>
                                            
                                            <div className="relative aspect-square p-4 bg-white flex items-center justify-center overflow-hidden">
                                                <div className="absolute inset-0 bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:16px_16px] opacity-20"></div>
                                                <img 
                                                    src={img.url} 
                                                    alt="Web Result" 
                                                    className="relative max-w-full max-h-full object-contain drop-shadow-sm transition-transform group-hover:scale-105" 
                                                    onError={(e) => {
                                                        (e.target as HTMLImageElement).src = 'https://via.placeholder.com/400x400?text=Imagen+No+Disponible';
                                                        (e.target as HTMLImageElement).style.opacity = '0.5';
                                                    }}
                                                />
                                            </div>
                                            
                                            <div className="p-3 bg-white border-t border-gray-100 flex flex-col gap-2">
                                                <div className="flex gap-2">
                                                    <button 
                                                        onClick={() => setEditorImage(img)}
                                                        className="flex-1 py-2 px-3 bg-blue-50 text-blue-700 rounded-lg text-sm font-semibold hover:bg-blue-100 transition-colors flex items-center justify-center gap-1"
                                                    >
                                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15.172 8 15 8 11.172 15.414 5.586z" /></svg>
                                                        Editar
                                                    </button>
                                                    <button 
                                                        onClick={() => handleRemoveBackground(img)}
                                                        className="flex-1 py-2 px-3 bg-purple-50 text-purple-700 rounded-lg text-sm font-semibold hover:bg-purple-100 transition-colors flex items-center justify-center gap-1"
                                                    >
                                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                                                        IA Fondo
                                                    </button>
                                                </div>
                                                <button 
                                                    onClick={() => handleDownload(img.url, `web-image-${generateId()}.jpg`)}
                                                    className="w-full py-2 px-3 bg-gray-900 text-white rounded-lg text-sm font-semibold hover:bg-gray-800 transition-colors flex items-center justify-center gap-1"
                                                >
                                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                                                    Descargar
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="h-64 flex items-center justify-center text-gray-400">
                                    No se encontraron resultados.
                                </div>
                            )}
                        </div>
                    )}

                    {/* DESCRIPTION TAB */}
                    {activeTab === AppTab.DESCRIPTION && (
                        <div className="max-w-4xl mx-auto bg-white p-8 rounded-xl shadow-sm border border-gray-100">
                             {descriptionLoading && !description ? (
                                 <div className="animate-pulse space-y-4">
                                     <div className="h-8 bg-gray-200 rounded w-3/4"></div>
                                     <div className="h-4 bg-gray-200 rounded w-1/2"></div>
                                     <div className="h-32 bg-gray-100 rounded"></div>
                                     <div className="grid grid-cols-2 gap-4">
                                         <div className="h-40 bg-gray-100 rounded"></div>
                                         <div className="h-40 bg-gray-100 rounded"></div>
                                     </div>
                                 </div>
                             ) : description ? (
                                <>
                                 <div className="flex justify-between items-start mb-6 pb-6 border-b border-gray-100">
                                    <div>
                                        <h2 className="text-2xl font-bold text-gray-900 mb-2">{description.title}</h2>
                                        <div className="flex flex-wrap gap-2">
                                            {description.seoKeywords.map((kw, i) => (
                                                <span key={i} className="px-2 py-1 bg-gray-100 text-gray-600 text-xs rounded-full">#{kw}</span>
                                            ))}
                                        </div>
                                    </div>
                                    <button 
                                        onClick={copyToClipboard}
                                        className="px-4 py-2 bg-brand-50 text-brand-700 rounded-lg text-sm font-bold hover:bg-brand-100 transition-colors flex items-center gap-2"
                                    >
                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" /></svg>
                                        Copiar Todo
                                    </button>
                                 </div>

                                 <div className="space-y-8">
                                    <section>
                                        <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-3">Descripción Corta</h3>
                                        <div className="bg-blue-50/50 p-4 rounded-lg text-gray-800 leading-relaxed border border-blue-100">
                                            {description.shortDescription}
                                        </div>
                                    </section>

                                    <div className="grid md:grid-cols-2 gap-8">
                                        <section>
                                            <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-3">Especificaciones Técnicas</h3>
                                            <div className="bg-gray-50 rounded-lg overflow-hidden border border-gray-100">
                                                <table className="w-full text-sm text-left">
                                                    <tbody>
                                                        {description.technicalSpecs.map((spec, idx) => (
                                                            <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                                                                <td className="px-4 py-3 font-medium text-gray-600 border-b border-gray-100">{spec.name}</td>
                                                                <td className="px-4 py-3 text-gray-800 border-b border-gray-100">{spec.value}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </section>
                                        
                                        <section>
                                            <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-3">Características Destacadas</h3>
                                            <ul className="space-y-3">
                                                {description.features.map((feature, idx) => (
                                                    <li key={idx} className="flex gap-3 text-gray-700 bg-white p-3 rounded-lg border border-gray-100 shadow-sm">
                                                        <div className="shrink-0 w-6 h-6 bg-green-100 text-green-600 rounded-full flex items-center justify-center">
                                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                                                        </div>
                                                        <span className="text-sm font-medium">{feature}</span>
                                                    </li>
                                                ))}
                                            </ul>
                                        </section>
                                    </div>

                                    <section>
                                        <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-3">Descripción Detallada</h3>
                                        <p className="text-gray-600 leading-relaxed whitespace-pre-wrap text-justify">
                                            {description.longDescription}
                                        </p>
                                    </section>

                                    {description.sources && description.sources.length > 0 && (
                                        <section className="pt-6 border-t border-gray-100">
                                            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Fuentes de Información</h3>
                                            <div className="flex flex-wrap gap-2">
                                                {description.sources.map((source, i) => (
                                                    <a 
                                                        key={i} 
                                                        href={source.uri} 
                                                        target="_blank" 
                                                        rel="noopener noreferrer"
                                                        className="text-xs text-brand-600 bg-brand-50 hover:bg-brand-100 px-2 py-1 rounded border border-brand-100 truncate max-w-[200px]"
                                                    >
                                                        {source.title}
                                                    </a>
                                                ))}
                                            </div>
                                        </section>
                                    )}
                                 </div>
                                </>
                             ) : (
                                 <div className="text-center py-10 text-gray-400">No se pudo generar la descripción.</div>
                             )}
                        </div>
                    )}
                </div>
            </div>
        )}

        {/* Empty State / Welcome */}
        {!hasSearched && !globalLoading && !searchingImages && (
             <div className="flex-1 flex flex-col items-center justify-center text-center p-8 opacity-80">
                <div className="max-w-md space-y-6">
                    <div className="w-24 h-24 bg-gradient-to-br from-brand-100 to-white rounded-3xl flex items-center justify-center mx-auto shadow-xl transform -rotate-6">
                         <svg className="w-12 h-12 text-brand-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                    </div>
                    <div>
                        <h2 className="text-3xl font-bold text-gray-900 mb-2">Editor de Productos IA</h2>
                        <p className="text-gray-500">
                            Crea fichas de producto completas en segundos. 
                            Busca imágenes reales en la web, edítalas y obtén descripciones SEO.
                        </p>
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-sm text-gray-600">
                        <div className="bg-white p-3 rounded-lg border border-gray-100 shadow-sm">🌐 Imágenes Reales</div>
                        <div className="bg-white p-3 rounded-lg border border-gray-100 shadow-sm">📝 Copywriting SEO</div>
                        <div className="bg-white p-3 rounded-lg border border-gray-100 shadow-sm">🎨 Editor Integrado</div>
                        <div className="bg-white p-3 rounded-lg border border-gray-100 shadow-sm">🖼️ Fondo Blanco IA</div>
                    </div>
                </div>
             </div>
        )}
      </main>

      {/* Editor Modal */}
      {editorImage && (
        <ImageEditor 
            imageSrc={editorImage.url} 
            onClose={() => setEditorImage(null)}
            onSave={(newUrl) => {
                const newId = generateId();
                setImages(prev => prev.map(img => img.id === editorImage.id ? { ...img, url: newUrl, id: newId, label: (img.label || '') + ' (Editada)', status: 'success' } : img));
                setEditorImage(null);
            }}
        />
      )}
    </div>
  );
};

export default App;