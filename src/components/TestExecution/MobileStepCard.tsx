// src/components/TestExecution/components/MobileStepCard.tsx
import React, { memo, useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import TesterBadge from "./TesterBadge";
import type { ExecutionStep, StepHandlerProps } from "./types";

interface Props extends StepHandlerProps {
  step:              ExecutionStep;
  initialRemarks:    string;
  actionImageUrls:   string[];
  expectedImageUrls: string[];
  isFocused:   boolean;
  isUpdating:  boolean;
  isReadOnly:  boolean;
  "data-index"?: number;
}

const MobileStepCard = memo(
  React.forwardRef<HTMLDivElement, Props>(({
    step, initialRemarks, actionImageUrls, expectedImageUrls,
    isFocused, isUpdating, isReadOnly,
    onUpdate, onFocus, onRemarksChange, onImageClick,
    "data-index": dataIndex,
  }, ref) => {
    const [remarks,           setRemarks]           = useState(initialRemarks);
    const [showRemarksDialog, setShowRemarksDialog] = useState(false);
    const [draftRemarks,      setDraftRemarks]      = useState(initialRemarks);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => { setRemarks(initialRemarks); }, [initialRemarks]);

    const openDialog = (e: React.MouseEvent) => {
      if (isReadOnly) return;
      e.stopPropagation();
      setDraftRemarks(remarks);
      setShowRemarksDialog(true);
      requestAnimationFrame(() => textareaRef.current?.focus());
    };
    const saveRemarks    = () => { setRemarks(draftRemarks); onRemarksChange(step.stepId, draftRemarks); setShowRemarksDialog(false); };
    const discardRemarks = () => { setDraftRemarks(remarks); setShowRemarksDialog(false); };

    useEffect(() => {
      if (!showRemarksDialog) return;
      const original = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => { document.body.style.overflow = original; };
    }, [showRemarksDialog]);

    // Accent is ALWAYS based on status so pass/fail color shows immediately
    // and remains visible even when the card is focused.
    const accentColor =
      step.status === "pass" ? "var(--color-pass)"
      : step.status === "fail" ? "var(--color-fail)"
      : "var(--border-color)";

    return (
      <div ref={ref} data-index={dataIndex}>
        {showRemarksDialog && (
          <div
            role="dialog" aria-modal="true" aria-label={`Remarks for step ${step.serial_no}`}
            className="fixed inset-0 flex items-end justify-center"
            style={{ zIndex: 200, backgroundColor: "color-mix(in srgb, var(--bg-base) 55%, transparent)", backdropFilter: "blur(var(--glass-blur))" }}
            onClick={discardRemarks}
          >
            <div
              className="w-full max-w-lg rounded-t-2xl border border-(--border-color) shadow-2xl p-4 flex flex-col gap-3"
              style={{ backgroundColor: "var(--bg-surface)" }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-t-muted uppercase tracking-wider">Remarks — Step #{step.serial_no}</span>
                <button onClick={discardRemarks} aria-label="Discard"
                  className="w-7 h-7 rounded-full bg-(--border-color) flex items-center justify-center text-t-muted hover:text-t-primary transition-colors">
                  <X size={13} />
                </button>
              </div>
              <textarea ref={textareaRef} value={draftRemarks}
                onChange={(e) => setDraftRemarks(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); saveRemarks(); }
                  if (e.key === "Escape") discardRemarks();
                }}
                placeholder="Enter remarks… (Enter to save)"
                rows={4} className="input text-sm resize-none w-full"
              />
              <div className="flex gap-2">
                <button onClick={discardRemarks} className="flex-1 px-4 py-2.5 rounded-xl border border-(--border-color) text-sm font-semibold text-t-secondary hover:text-t-primary transition-colors">Discard</button>
                <button onClick={saveRemarks}    className="flex-1 px-4 py-2.5 rounded-xl text-sm font-bold text-(--bg-surface) bg-c-brand hover:bg-c-brand/90 transition-colors">Save</button>
              </div>
            </div>
          </div>
        )}

        <div
          onClick={() => onFocus(step.stepId)}
          className={`rounded-xl overflow-hidden border border-(--border-color) w-full cursor-pointer transition-shadow shadow-sm ${isFocused ? "ring-2 ring-[color-mix(in_srgb,var(--color-brand),white_30%)]" : ""}`}
          style={{ backgroundColor: "var(--bg-surface)", borderLeftWidth: 3, borderLeftColor: accentColor, isolation: "isolate" }}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-(--border-color)" style={{ backgroundColor: "var(--bg-card)" }}>
            <span className="text-xs font-mono text-t-muted tracking-wide">#{step.serial_no}</span>
            <div className="flex items-center gap-2 min-w-0">
              {isFocused && !isReadOnly && (
                <span className="flex items-center gap-1.5 text-[10px] font-medium shrink-0">
                  <kbd className="px-1 py-0.5 rounded-sm bg-[color-mix(in_srgb,var(--color-pass)_10%,transparent)] text-[color-mix(in_srgb,var(--color-pass),white_30%)] border border-[color-mix(in_srgb,var(--color-pass)_20%,transparent)] font-mono text-[9px]">P</kbd>
                  <span className="text-[color-mix(in_srgb,var(--color-pass),white_30%)]">pass</span>
                  <span className="text-t-muted opacity-40">·</span>
                  <kbd className="px-1 py-0.5 rounded-sm bg-fail/10 text-fail border border-fail/20 font-mono text-[9px]">F</kbd>
                  <span className="text-fail">fail</span>
                </span>
              )}
              <span className={`shrink-0 text-xs font-bold px-2 py-0.5 rounded-full capitalize ${
                step.status === "pass" ? "bg-[color-mix(in_srgb,var(--color-pass)_15%,transparent)] text-[color-mix(in_srgb,var(--color-pass),white_30%)]"
                : step.status === "fail" ? "bg-fail/15 text-fail"
                : "bg-(--border-color) text-t-muted"
              }`}>{step.status}</span>
              <TesterBadge name={step.display_name} status={step.status} />
            </div>
          </div>

          {/* Action */}
          <div className="grid grid-cols-[72px_1fr] border-b border-(--border-color)">
            <div className="px-3 py-2.5 border-r border-(--border-color) flex items-start" style={{ backgroundColor: "var(--bg-card)" }}>
              <span className="text-[10px] font-semibold text-t-muted uppercase tracking-wider mt-0.5">Action</span>
            </div>
            <div className="px-3 py-2.5 min-w-0" style={{ backgroundColor: "var(--bg-surface)" }}>
              <p className="text-sm leading-snug break-words text-t-primary whitespace-pre-wrap">{step.action}</p>
              {!!actionImageUrls.length && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {actionImageUrls.map((url, i) => (
                    <img key={url} src={url} alt={`Action ${i + 1}`}
                      onClick={(e) => { e.stopPropagation(); onImageClick(actionImageUrls, i, "Action"); }}
                      className="w-[72px] h-[72px] rounded-lg object-cover border border-(--border-color) cursor-zoom-in hover:opacity-90 hover:scale-105 transition-transform" />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Expected */}
          <div className="grid grid-cols-[72px_1fr] border-b border-(--border-color)">
            <div className="px-3 py-2.5 border-r border-(--border-color) flex items-start" style={{ backgroundColor: "var(--bg-card)" }}>
              <span className="text-[10px] font-semibold text-t-muted uppercase tracking-wider mt-0.5">Expected Result</span>
            </div>
            <div className="px-3 py-2.5 min-w-0" style={{ backgroundColor: "var(--bg-surface)" }}>
              <p className="text-sm leading-snug break-words text-t-secondary whitespace-pre-wrap">{step.expected_result}</p>
              {!!expectedImageUrls.length && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {expectedImageUrls.map((url, i) => (
                    <img key={url} src={url} alt={`Expected ${i + 1}`}
                      onClick={(e) => { e.stopPropagation(); onImageClick(expectedImageUrls, i, "Expected"); }}
                      className="w-[72px] h-[72px] rounded-lg object-cover border border-(--border-color) cursor-zoom-in hover:opacity-90 hover:scale-105 transition-transform" />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-2 px-3 py-2" style={{ backgroundColor: "var(--bg-card)" }}>
            <button onClick={openDialog} disabled={isUpdating || isReadOnly}
              className={`flex-1 min-w-0 flex items-center gap-1.5 px-3 h-8 rounded-full border text-xs font-medium transition-colors truncate disabled:opacity-40 disabled:cursor-not-allowed ${
                remarks
                  ? "border-c-brand/40 bg-c-brand/8 text-t-primary hover:bg-c-brand/15"
                  : "border-(--border-color) text-t-muted hover:border-c-brand/40 hover:text-t-primary"
              }`}>
              <span className="truncate">{isReadOnly && !remarks ? "No remarks" : remarks || "Add remarks…"}</span>
              {remarks && <span className="shrink-0 w-1.5 h-1.5 rounded-full bg-c-brand" />}
            </button>
            {step.status !== "pending" && (
              <button onClick={(e) => { e.stopPropagation(); onUpdate(step.stepId, "pending", ""); }}
                disabled={isUpdating || isReadOnly}
                className="shrink-0 px-2.5 h-8 rounded-md text-xs font-semibold text-t-muted hover:text-t-primary border border-(--border-color) transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ backgroundColor: "var(--bg-surface)" }}>
                Undo
              </button>
            )}
            <button onClick={(e) => { e.stopPropagation(); onUpdate(step.stepId, "pass", remarks); }}
              disabled={isUpdating || isReadOnly}
              className={`shrink-0 w-8 h-8 rounded-md flex items-center justify-center text-xs font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                step.status === "pass"
                  ? "bg-pass text-(--bg-surface)"
                  : "bg-[color-mix(in_srgb,var(--color-pass)_10%,transparent)] hover:bg-[color-mix(in_srgb,var(--color-pass)_25%,transparent)] text-[color-mix(in_srgb,var(--color-pass),white_30%)] border border-[color-mix(in_srgb,var(--color-pass)_20%,transparent)]"
              }`}><Check size={14} /></button>
            <button onClick={(e) => { e.stopPropagation(); onUpdate(step.stepId, "fail", remarks); }}
              disabled={isUpdating || isReadOnly}
              className={`shrink-0 w-8 h-8 rounded-md flex items-center justify-center text-xs font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                step.status === "fail" ? "bg-fail text-(--bg-surface)" : "bg-fail/10 hover:bg-fail/25 text-fail border border-fail/20"
              }`}><X size={14} /></button>
          </div>
        </div>
      </div>
    );
  })
);

MobileStepCard.displayName = "MobileStepCard";
export default MobileStepCard;
