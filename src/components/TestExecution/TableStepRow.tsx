// src/components/TestExecution/components/TableStepRow.tsx
import React, { memo, useEffect, useState } from "react";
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

const TableStepRow = memo(
  React.forwardRef<HTMLTableRowElement, Props>(({
    step, initialRemarks, actionImageUrls, expectedImageUrls,
    isFocused, isUpdating, isReadOnly,
    onUpdate, onFocus, onRemarksChange, onImageClick,
    "data-index": dataIndex,
  }, ref) => {
    const [remarks, setRemarks] = useState(initialRemarks);
    useEffect(() => { setRemarks(initialRemarks); }, [initialRemarks]);

    const rowBg      = step.status === "pass" ? "bg-[color-mix(in_srgb,var(--color-pass)_5%,transparent)]" : step.status === "fail" ? "bg-fail/5" : "";
    const focusStyle = isFocused ? { outline: "2px solid var(--color-brand)", outlineOffset: "-2px" } : {};

    return (
      <tr
        ref={ref} data-index={dataIndex}
        onClick={() => onFocus(step.stepId)} style={focusStyle}
        className={`border-b border-(--border-color) hover:bg-bg-card transition-colors cursor-pointer ${rowBg}`}
      >
        <td className="px-2 py-3 text-center border-r border-(--border-color)">
          <span className="text-xs font-mono text-t-muted">{step.serial_no}</span>
        </td>
        <td className="px-4 py-3 border-r border-(--border-color) align-top">
          <p className="text-sm text-t-primary leading-snug wrap-break-word whitespace-pre-wrap">{step.action}</p>
          {!!actionImageUrls.length && (
            <div className="mt-2 flex flex-wrap gap-2">
              {actionImageUrls.map((url, i) => (
                <img key={url} src={url} alt={`Action ${i + 1}`}
                  onClick={(e) => { e.stopPropagation(); onImageClick(actionImageUrls, i, "Action"); }}
                  className="w-16 h-16 rounded-lg object-cover border border-(--border-color) cursor-zoom-in hover:opacity-90 hover:scale-105 transition-transform" />
              ))}
            </div>
          )}
        </td>
        <td className="px-4 py-3 border-r border-(--border-color) align-top">
          <p className="text-sm text-t-secondary leading-snug wrap-break-word whitespace-pre-wrap">{step.expected_result}</p>
          {!!expectedImageUrls.length && (
            <div className="mt-2 flex flex-wrap gap-2">
              {expectedImageUrls.map((url, i) => (
                <img key={url} src={url} alt={`Expected ${i + 1}`}
                  onClick={(e) => { e.stopPropagation(); onImageClick(expectedImageUrls, i, "Expected"); }}
                  className="w-16 h-16 rounded-lg object-cover border border-(--border-color) cursor-zoom-in hover:opacity-90 hover:scale-105 transition-transform" />
              ))}
            </div>
          )}
        </td>
        <td className="px-3 py-3 border-r border-(--border-color)">
          <textarea
            value={remarks}
            onChange={(e) => {
              if (isReadOnly) return;
              setRemarks(e.target.value);
              onRemarksChange(step.stepId, e.target.value);
            }}
            onFocus={() => onFocus(step.stepId)}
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
        </td>
        <td className="px-2 py-3 text-center border-r border-(--border-color)">
          <div className="flex flex-col items-center gap-1.5">
            <span className={`text-xs font-bold px-2 py-0.5 rounded-full capitalize ${
              step.status === "pass"
                ? "bg-[color-mix(in_srgb,var(--color-pass)_15%,transparent)] text-[color-mix(in_srgb,var(--color-pass),white_30%)]"
                : step.status === "fail"
                ? "bg-fail/15 text-fail"
                : "bg-(--border-color) text-t-muted"
            }`}>{step.status}</span>
            <TesterBadge name={step.display_name} status={step.status} />
          </div>
        </td>
        <td className="px-2 py-3">
          <div className="flex flex-col items-center gap-1">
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
        </td>
      </tr>
    );
  })
);

TableStepRow.displayName = "TableStepRow";
export default TableStepRow;
