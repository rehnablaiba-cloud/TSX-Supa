// src/components/TestExecution/components/UndoAllModal.tsx
import React, { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface Props {
  doneCount:  number;
  totalCount: number;
  onConfirm:  () => void;
  onCancel:   () => void;
}

const UndoAllModal: React.FC<Props> = ({ doneCount, totalCount, onConfirm, onCancel }) => {
  useEffect(() => {
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = original; };
  }, []);

  return (
    <div
      role="dialog" aria-modal="true" aria-label="Reset all steps confirmation"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "color-mix(in srgb, var(--bg-base) 55%, transparent)", backdropFilter: "blur(var(--glass-blur))" }}
      onClick={onCancel}
    >
      <div
        className="relative w-full max-w-sm rounded-2xl border shadow-2xl p-6 flex flex-col gap-4"
        style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-color)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-14 h-14 rounded-full bg-[color-mix(in_srgb,var(--color-pend)_10%,transparent)] border-2 border-[color-mix(in_srgb,var(--color-pend)_30%,transparent)] flex items-center justify-center">
            <AlertTriangle size={26} className="text-pend" />
          </div>
          <div>
            <h2 className="text-base font-bold text-t-primary">Reset All Steps?</h2>
            <p className="text-sm text-t-muted mt-1">
              This will mark all{" "}
              <span className="font-semibold text-t-primary">{doneCount}</span>{" "}
              completed step{doneCount !== 1 ? "s" : ""} (out of{" "}
              <span className="font-semibold text-t-primary">{totalCount}</span>)
              back to <span className="font-semibold text-pend">pending</span>.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-[color-mix(in_srgb,var(--color-pend)_8%,transparent)] border border-[color-mix(in_srgb,var(--color-pend)_25%,transparent)] text-xs text-[color-mix(in_srgb,var(--color-pend),black_15%)] dark:text-[color-mix(in_srgb,var(--color-pend),white_30%)]">
          <AlertTriangle size={13} className="shrink-0 mt-0.5" />
          <span>All remarks and results will be cleared. <strong>This cannot be undone.</strong></span>
        </div>
        <div className="flex gap-2 pt-1">
          <button onClick={onCancel}
            className="flex-1 px-4 py-2.5 rounded-xl border text-sm font-semibold text-t-secondary hover:text-t-primary hover:border-(--color-brand) border-(--border-color) bg-bg-card transition-colors">
            Cancel
          </button>
          <button onClick={onConfirm}
            className="flex-1 px-4 py-2.5 rounded-xl text-sm font-bold text-(--bg-surface) bg-(--color-warn) hover:bg-[color-mix(in_srgb,var(--color-warn),black_10%)] active:bg-[color-mix(in_srgb,var(--color-warn),black_20%)] transition-colors flex items-center justify-center gap-1.5">
            <RotateCcw size={14} /> Yes, Reset All
          </button>
        </div>
      </div>
    </div>
  );
};

export default UndoAllModal;
