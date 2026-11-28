import React, { useRef, useState } from 'react';
import { ImagePlus, Minimize2, Maximize2, Move, X } from 'lucide-react';

interface ReferenceBoxProps {
  open: boolean;
  imageDataUrl?: string;
  onChangeImage: (dataUrl: string | undefined) => void;
  onClose: () => void;
}

export const ReferenceBox: React.FC<ReferenceBoxProps> = ({
  open,
  imageDataUrl,
  onChangeImage,
  onClose,
}) => {
  const [pos, setPos] = useState({ x: 16, y: 68 });
  const [minimized, setMinimized] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleLoadFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => onChangeImage(String(reader.result));
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="fixed z-35 bg-[#1A1C22]/95 backdrop-blur-md border border-white/15 rounded-2xl shadow-2xl overflow-hidden"
      style={{
        right: pos.x,
        top: pos.y,
        width: minimized ? 180 : 210,
      }}
      role="region"
      aria-label="Floating reference window"
    >
      {/* Draggable Title Bar */}
      <div
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: pos.x,
            origY: pos.y,
          };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current) return;
          const dx = e.clientX - dragRef.current.startX;
          const dy = e.clientY - dragRef.current.startY;
          setPos({
            x: Math.max(8, dragRef.current.origX - dx),
            y: Math.max(52, dragRef.current.origY + dy),
          });
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        className="px-2.5 py-1.5 bg-[#242730] flex items-center justify-between gap-1 cursor-grab active:cursor-grabbing studio-touch-canvas"
      >
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#F4F5F7]">
          <Move className="w-3 h-3 text-[#FF5A36]" />
          <span>Reference</span>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            aria-label={minimized ? 'Expand reference box' : 'Minimize reference box'}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[#9CA3AF] hover:text-white hover:bg-white/10"
          >
            {minimized ? <Maximize2 className="w-3 h-3" /> : <Minimize2 className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reference box"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[#9CA3AF] hover:text-white hover:bg-white/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="p-2.5 space-y-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleLoadFile(f);
              e.target.value = '';
            }}
          />
          {imageDataUrl ? (
            <div className="relative rounded-xl overflow-hidden bg-[#111215] border border-white/10">
              <img
                src={imageDataUrl}
                alt="Character reference sheet"
                className="w-full h-36 object-contain"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full py-1.5 text-[11px] font-medium text-[#C9CDD6] bg-[#1A1C22]/90 hover:text-white border-t border-white/10"
              >
                Replace Image
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full h-32 rounded-xl border border-dashed border-white/20 hover:border-[#FF5A36] bg-[#111215]/70 flex flex-col items-center justify-center gap-2 text-xs text-[#9CA3AF] hover:text-white transition-colors"
            >
              <ImagePlus className="w-5 h-5 text-[#FF5A36]" />
              <span>Load Character Sheet</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
