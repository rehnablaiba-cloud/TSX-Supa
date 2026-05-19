// src/components/TestExecution/components/TableStepRow.tsx
import React, { memo, useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import TesterBadge from "./TesterBadge";
import type { ExecutionStep, StepHandlerProps } from "./types";

// Column grid — must match the header in index.tsx
const GRID = "6% 28% 28% 13% 11% 14%";

interface Props extends StepHandlerProps {
  step:              ExecutionStep;
  initialRemarks:    string;
  actionImageUrls:   string[];
  expectedImageUrls: string[];
  isFocused:   boolean;
  isUpdating:  boolean;
  isReadOnly:  boolean;
  "data-index"?: number;
  style?: React.CSSProperties;
}

const TableStepRow = memo(
  React.forwardRef<HTMLDivElement, Props>(({
    step, initialRemarks, actionImageUrls, expectedImageUrls,
    isFocused, isUpdating, isReadOnly,
    onUpdate, onFocus, onRemarksChange, onImageClick,
    "data-index": dataIndex,
    style,
  }, ref) => {
    const [remarks, setRemarks] = useState(initialRemarks);
    useEffect(() => { setRemarks(initialRemarks); }, [initialRemarks]);

    const rowBg = step.status === "pass"
      ? "bg-[color-mix(in_srgb,var(--color-pass)_5%,transparent)]"
      : step.status === "fail" ? "bg-fail/5" : "";

    const focusStyle: React.CSSProperties = isFocused
      ? { outline: "2px solid var(--color-brand)", outlineOffset: "-2px" }
      : {};

    return (
      <div
        ref={ref}
        data-index={dataIndex}
        onClick={() => onFocus(step.stepId)}
        style={{ gridTemplateColumns: GRID, ...focusStyle, ...style }}
        className={`grid border-b border-(--border-color) hover:bg-bg-card transition-colors cursor-pointer ${rowBg}`}
      >
        {/* S.No */}
        <div className="px-2 py-3 text-center border-r border-(--border-color) flex items-start justify-center">
          <span className="text-xs font-mono text-t-muted">{step.serial_no}</span>
        </div>

        {/* Action */}
        <div className="px-4 py-3 border-r border-(--border-color) min-w-0">
          <p className="text-sm text-t-primary leading-snug break-words whitespace-pre-wrap">{step.action}</p>
          {!!actionImageUrls.length && (
            <div className="mt-2 flex flex-wrap gap-2">
              {actionImageUrls.map((url, i) => (
                <img key={url} src={url} alt={`Action ${i + 1}`}
                  onClick={(e) => { e.stopPropagation(); onImageClick(actionImageUrls, i, "Action"); }}
                  className="w-16 h-16 rounded-lg object-cover border border-(--border-color) cursor-zoom-in hover:opacity-90 hover:scale-105 transition-transform" />
              ))}
            </div>
          )}
        </div>

        {/* Expected Result */}
        <div className="px-4 py-3 border-r border-(--border-color) min-w-0">
          <p className="text-sm text-t-secondary leading-snug break-words whitespace-pre-wrap">{step.expected_result}</p>
          {!!expectedImageUrls.length && (
            <div className="mt-2 flex flex-wrap gap-2">
              {expectedImageUrls.map((url, i) => (
                <img key={url} src={url} alt={`Expected ${i + 1}`}
                  onClick={(e) => { e.stopPropagation(); onImageClick(expectedImageUrls, i, "Expected"); }}
                  className="w-16 h-16 rounded-lg object-cover border border-(--border-color) cursor-zoom-in hover:opacity-90 hover:scale-105 transition-transform" />
              ))}
            </div>
          )}
        </div>

        {/* Remarks */}
        <div className="px-3 py-3 border-r border-(--border-color)">
          <textarea
            value={remarks}
            onChange={(e) => {
              if (isReadOnly) return;
              setRemarks(e.target.value);
              onRemarksChange(step.stepId, e.target.value);
            }}
            onFocus={(e) => { e.stopPropagation(); onFocus(step.stepId); }}
            onKeyDown={(e) => {
              if (isReadOnly) return;
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onUpdate(step.stepId, "pass", remarks);
              }
            }}
            placeholder={isReadOnly ? "Read-only" : "Remarks… (Enter to pass)"}
            rows={2} disabled={isReadOnly}
            className="input text-sm resize-none w-full disabled:opacity-50 disabled:cursor-not-allowed"
          />
        </div>

        {/* Status */}
        <div className="px-2 py-3 text-center border-r border-(--border-color) flex flex-col items-center justify-start gap-1.5 pt-3">
          <span className={`text-xs font-bold px-2 py-0.5 rounded-full capitalize ${
            step.status === "pass"
              ? "bg-[color-mix(in_srgb,var(--color-pass)_15%,transparent)] text-[color-mix(in_srgb,var(--color-pass),white_30%)]"
              : step.status === "fail"
              ? "bg-fail/15 text-fail"
              : "bg-(--border-color) text-t-muted"
          }`}>{step.status}</span>
          <TesterBadge name={step.display_name} status={step.status} />
        </div>

        {/* Result buttons */}
        <div className="px-2 py-3 flex flex-col items-center gap-1">
          <div className="flex gap-1 w-full">
            <button
              onClick={(e) => { e.stopPropagation(); onUpdate(step.stepId, "pass", remarks); }}
              disabled={isUpdating || isReadOnly}
              className={`flex-1 h-7 rounded-md text-xs font-bold transition-colors flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed ${
                step.status === "pass"
                  ? "bg-pass text-(--bg-surface)"
                  : "bg-[color-mix(in_srgb,var(--color-pass)_10%,transparent)] hover:bg-[color-mix(in_srgb,var(--color-pass)_25%,transparent)] text-[color-mix(in_srgb,var(--color-pass),white_30%)] border border-[color-mix(in_srgb,var(--color-pass)_20%,transparent)]"
              }`}
            ><Check size={13} /></button>
            <button
              onClick={(e) => { e.stopPropagation(); onUpdate(step.stepId, "fail", remarks); }}
              disabled={isUpdating || isReadOnly}
              className={`flex-1 h-7 rounded-md text-xs font-bold transition-colors flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed ${
                step.status === "fail" ? "bg-fail text-(--bg-surface)" : "bg-fail/10 hover:bg-fail/25 text-fail border border-fail/20"
              }`}
            ><X size={13} /></button>
          </div>
          {step.status !== "pending" && (
            <button
              onClick={(e) => { e.stopPropagation(); onUpdate(step.stepId, "pending", ""); }}
              disabled={isUpdating || isReadOnly}
              className="w-full h-7 rounded-md text-xs font-semibold text-t-muted hover:text-t-primary bg-bg-card hover:bg-bg-surface border border-(--border-color) transition-colors flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
            >Undo</button>
          )}
        </div>
      </div>
    );
  })
);

TableStepRow.displayName = "TableStepRow";
export default TableStepRow;
