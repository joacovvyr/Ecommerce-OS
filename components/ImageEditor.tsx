import React, { useRef, useEffect, useState } from 'react';

interface ImageEditorProps {
  imageSrc: string;
  onClose: () => void;
  onSave: (newImageSrc: string) => void;
}

const CANVAS_SIZE = 1200;

export const ImageEditor: React.FC<ImageEditorProps> = ({ imageSrc, onClose, onSave }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [imageObj, setImageObj] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = new Image();
    // CRITICAL: Allow cross-origin images (via proxy) to be drawn on canvas without tainting it
    img.crossOrigin = "Anonymous";
    img.src = imageSrc;
    img.onload = () => {
      setImageObj(img);
      // Center initially
      const aspect = img.width / img.height;
      let drawWidth, drawHeight;
      if (aspect > 1) {
          drawWidth = CANVAS_SIZE;
          drawHeight = CANVAS_SIZE / aspect;
      } else {
          drawHeight = CANVAS_SIZE;
          drawWidth = CANVAS_SIZE * aspect;
      }
      setPosition({
          x: (CANVAS_SIZE - drawWidth) / 2,
          y: (CANVAS_SIZE - drawHeight) / 2
      });
    };
  }, [imageSrc]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imageObj) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear and fill white
    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    const width = imageObj.width * scale;
    const height = imageObj.height * scale;
    
    // Draw centered based on position and scale
    
    const aspect = imageObj.width / imageObj.height;
    let baseW, baseH;
    
    if (aspect > 1) {
        baseW = CANVAS_SIZE;
        baseH = CANVAS_SIZE / aspect;
    } else {
        baseH = CANVAS_SIZE;
        baseW = CANVAS_SIZE * aspect;
    }

    const currentW = baseW * scale;
    const currentH = baseH * scale;

    const centerX = CANVAS_SIZE / 2 + position.x;
    const centerY = CANVAS_SIZE / 2 + position.y;

    ctx.drawImage(
        imageObj, 
        centerX - currentW / 2, 
        centerY - currentH / 2, 
        currentW, 
        currentH
    );

  }, [imageObj, scale, position]);

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX, y: e.clientY });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;
    
    const displayMultiplier = CANVAS_SIZE / (canvasRef.current?.clientHeight || 1);
    
    setPosition(prev => ({ x: prev.x + dx * displayMultiplier, y: prev.y + dy * displayMultiplier }));
    setDragStart({ x: e.clientX, y: e.clientY });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleSave = () => {
    if (canvasRef.current) {
        try {
            const dataUrl = canvasRef.current.toDataURL('image/jpeg', 0.9);
            onSave(dataUrl);
        } catch (e) {
            console.error("Canvas Security Error", e);
            alert("No se pudo guardar la imagen debido a restricciones de seguridad del navegador.");
        }
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl overflow-hidden max-w-4xl w-full flex flex-col max-h-[90vh]">
        <div className="p-4 border-b border-gray-200 flex justify-between items-center bg-gray-50">
          <h3 className="text-lg font-bold text-gray-800">Editor de Producto (1200x1200px)</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-red-500 font-medium">
            Cancelar
          </button>
        </div>

        <div className="flex-1 overflow-hidden flex flex-col md:flex-row">
          {/* Canvas Area */}
          <div className="flex-1 bg-gray-100 p-4 flex items-center justify-center overflow-auto">
             <div className="relative shadow-lg border-2 border-dashed border-gray-300 bg-white" style={{ width: '400px', height: '400px' }}>
                <canvas
                    ref={canvasRef}
                    width={CANVAS_SIZE}
                    height={CANVAS_SIZE}
                    className="w-full h-full cursor-move touch-none"
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                />
             </div>
          </div>

          {/* Controls */}
          <div className="w-full md:w-72 bg-white border-l border-gray-200 p-6 flex flex-col gap-6">
            <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Zoom</label>
                <input 
                    type="range" 
                    min="0.5" 
                    max="3" 
                    step="0.1" 
                    value={scale}
                    onChange={(e) => setScale(parseFloat(e.target.value))}
                    className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-brand-600"
                />
                <div className="flex justify-between text-xs text-gray-400 mt-1">
                    <span>50%</span>
                    <span>300%</span>
                </div>
            </div>

            <div className="p-4 bg-blue-50 rounded-lg text-sm text-blue-800">
                <p>💡 Arrastra la imagen para moverla. Usa el zoom para ajustar el tamaño.</p>
            </div>

            <div className="mt-auto flex flex-col gap-3">
                <button 
                    onClick={handleSave}
                    className="w-full py-3 px-4 bg-brand-600 hover:bg-brand-700 text-white rounded-lg font-bold shadow transition-colors flex items-center justify-center gap-2"
                >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                    Guardar Edición
                </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};