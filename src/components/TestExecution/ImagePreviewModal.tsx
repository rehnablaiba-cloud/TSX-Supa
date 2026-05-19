// src/components/TestExecution/components/ImagePreviewModal.tsx
import React, { useEffect, useState } from "react";
import { X, ChevronLeft, ChevronRight } from "lucide-react";

interface Props {
  images:       string[];
  initialIndex: number;
  label:        string;
  onClose:      () => void;
}

const ImagePreviewModal: React.FC<Props> = ({ images, initialIndex, label, onClose }) => {
  const [idx, setIdx] = useState(initialIndex);
  const total         = images.length;

  useEffect(() => {
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape")     onClose();
      if (e.key === "ArrowRight") setIdx((i) => (i + 1) % total);
      if (e.key === "ArrowLeft")  setIdx((i) => (i - 1 + total) % total);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = original;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose, total]);

  return (
    <div
      role="dialog" aria-modal="true" aria-label={`${label} image preview`}
      className="fixed inset-0 flex items-center justify-center p-4"
      style={{ zIndex: 100, background: "color-mix(in srgb, var(--bg-base) 92%, transparent)", backdropFilter: "blur(var(--glass-blur))" }}
      onClick={onClose}
    >
      <button onClick={onClose} aria-label="Close image preview"
        className="absolute top-4 right-4 w-9 h-9 rounded-full bg-t-primary/10 hover:bg-t-primary/20 border border-t-primary/20 flex items-center justify-center text-t-primary transition-colors z-10">
        <X size={16} />
      </button>
      <div className="absolute top-4 left-4 flex items-center gap-2 z-10">
        <span className="text-xs font-semibold text-t-muted uppercase tracking-wider">{label}</span>
        {total > 1 && <span className="text-xs text-t-muted/60">{idx + 1} / {total}</span>}
      </div>
      {total > 1 && (
        <button onClick={(e) => { e.stopPropagation(); setIdx((i) => (i - 1 + total) % total); }}
          aria-label="Previous image"
          className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-t-primary/10 hover:bg-t-primary/20 border border-t-primary/20 flex items-center justify-center text-t-primary transition-colors z-10">
          <ChevronLeft size={20} />
        </button>
      )}
      <div className="relative max-w-4xl max-h-[80vh] flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
        <img src={images[idx]} alt={`${label} ${idx + 1}`}
          className="max-w-full max-h-[80vh] rounded-xl object-contain shadow-2xl border border-t-primary/10" />
      </div>
      {total > 1 && (
        <button onClick={(e) => { e.stopPropagation(); setIdx((i) => (i + 1) % total); }}
          aria-label="Next image"
          className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-t-primary/10 hover:bg-t-primary/20 border border-t-primary/20 flex items-center justify-center text-t-primary transition-colors z-10">
          <ChevronRight size={20} />
        </button>
      )}
      {total > 1 && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 z-10" onClick={(e) => e.stopPropagation()}>
          {images.map((url, i) => (
            <button key={i} onClick={() => setIdx(i)} aria-label={`View image ${i + 1}`}
              className={`w-10 h-10 rounded-lg overflow-hidden border-2 transition-all ${i === idx ? "border-t-primary scale-110" : "border-t-primary/25 opacity-55 hover:opacity-90"}`}>
              <img src={url} alt="" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default ImagePreviewModal;
