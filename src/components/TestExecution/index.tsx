// src/components/TestExecution/index.tsx
import React, { useEffect, useMemo, useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Upload, RotateCcw, AlertTriangle, FileSpreadsheet, FileText } from "lucide-react";
import type { RawStepResult } from "../../lib/hooks";
import Topbar      from "../Layout/Topbar";
import Spinner     from "../UI/Spinner";
import ExportModal from "../UI/ExportModal";
import { exportExecutionCSV, exportExecutionPDF } from "../../utils/export";
import RevisionBadge     from "./RevisionBadge";
import UndoAllModal      from "./UndoAllModal";
import ImagePreviewModal from "./ImagePreviewModal";
import LockedScreen      from "./LockedScreen";
import TableStepRow      from "./TableStepRow";
import MobileStepCard    from "./MobileStepCard";
import { useExecutionController } from "./useExecutionController";
import { EMPTY_URLS, DIVIDER_LEVELS, MOBILE_DIVIDER_LEVELS } from "./constants";
import { getDividerLevel, cleanDividerLabel } from "./utils";
import type { Props } from "./types";

const TestExecution: React.FC<Props> = ({ module_name, initialmodule_test_id, isAdmin = false, onBack }) => {
  const ctrl = useExecutionController({ module_name, currentMtId: initialmodule_test_id, isAdmin, onBack });

  const {
    filter, setFilter, search, setSearch,
    showExportModal, setShowExportModal, showUndoModal, setShowUndoModal,
    focusedStepId, imagePreview, setImagePreview,
    filtered, currentRevision, isRevisionReadOnly, currentTest,
    isGlobalLoading, loadingMessage, isLockedByOther, lockRecord,
    stepImageUrls, markStepsSeen, virtualizerRef,
    handleStepUpdate, handleRemarksChange, handleFocus,
    openImagePreview, handleUndoAll, handleForceRelease, handleFinish,
    stats, steps, updatingStepIds, isUndoingAll,
  } = ctrl;

  const { passCount, failCount, totalCount, doneCount, progressPct, passPct, failPct } = stats;

  // ── Virtualizer ─────────────────────────────────────────────────────────
  const scrollRef = useRef<HTMLDivElement>(null);
  const rowVirtualizer = useVirtualizer({
    count: filtered.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => {
      const step = filtered[index];
      if (!step) return 200;
      if (step.is_divider) return 36;
      const aL = Math.max(1, Math.ceil(step.action.length / 42));
      const eL = Math.max(1, Math.ceil(step.expected_result.length / 42));
      return Math.max(200, 76 + aL * 20 + (step.action_image_urls?.length ? 84 : 0) + eL * 20 + (step.expected_image_urls?.length ? 84 : 0) + 64);
    },
    overscan: 5,
    measureElement: (el) => el.getBoundingClientRect().height,
  });

  useEffect(() => { virtualizerRef.current = rowVirtualizer; }, [rowVirtualizer, virtualizerRef]);

  const virtualItems  = rowVirtualizer.getVirtualItems();
  const totalSize     = rowVirtualizer.getTotalSize();
  const paddingTop    = virtualItems.length > 0 ? (virtualItems[0]?.start ?? 0) : 0;
  const paddingBottom = virtualItems.length > 0 ? totalSize - (virtualItems[virtualItems.length - 1]?.end ?? totalSize) : 0;

  useEffect(() => { markStepsSeen(virtualItems); }, [virtualItems, markStepsSeen]);

  // ── Export ───────────────────────────────────────────────────────────────
  const stepsAsRaw = useMemo<RawStepResult[]>(
    () => steps.map((s) => ({
      id: s.stepResultId, status: s.status, remarks: s.remarks, display_name: s.display_name,
      step: { id: s.stepId, serial_no: s.serial_no, action: s.action, expected_result: s.expected_result,
              is_divider: s.is_divider, action_image_urls: s.action_image_urls,
              expected_image_urls: s.expected_image_urls, tests_serial_no: currentTest?.serial_no ?? "" },
    })),
    [steps, currentTest?.serial_no]
  );
  const exportStats    = useMemo(() => {
    const nd = steps.filter((s) => !s.is_divider);
    return [{ label: "Total Steps", value: nd.length }, { label: "Pass", value: nd.filter((s) => s.status === "pass").length }, { label: "Fail", value: nd.filter((s) => s.status === "fail").length }];
  }, [steps]);
  const exportTestName = currentTest ? `${currentTest.serial_no}. ${currentTest.name}` : "test";

  // ── Loading gate ─────────────────────────────────────────────────────────
  if (isGlobalLoading)
    return (
      <div className="flex flex-col items-center justify-center gap-3" style={{ height: "100dvh" }}>
        <Spinner />
        <p className="text-xs text-t-muted">{loadingMessage}</p>
      </div>
    );

  // ── Locked by another user ───────────────────────────────────────────────
  if (isLockedByOther)
    return (
      <div className="flex flex-col" style={{ height: "100dvh" }}>
        <Topbar title={currentTest?.name ?? "Test Execution"} subtitle={module_name} onBack={onBack} />
        <LockedScreen locked_by_name={lockRecord!.locked_by_name} test_name={currentTest?.name ?? "this test"} onBack={onBack} />
        {isAdmin && (
          <div className="p-4 flex justify-center">
            <button onClick={handleForceRelease} className="text-xs text-fail hover:text-[color-mix(in_srgb,var(--color-fail),white_50%)] underline underline-offset-2 transition-colors">
              Force-release lock (admin)
            </button>
          </div>
        )}
      </div>
    );

  // ── Main render ──────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col" style={{ height: "100dvh" }}>

      {/* Modals */}
      {imagePreview && (
        <ImagePreviewModal images={imagePreview.urls} initialIndex={imagePreview.idx} label={imagePreview.label} onClose={() => setImagePreview(null)} />
      )}
      {showUndoModal && (
        <UndoAllModal doneCount={doneCount} totalCount={totalCount} onConfirm={handleUndoAll} onCancel={() => setShowUndoModal(false)} />
      )}
      <ExportModal
        isOpen={showExportModal} onClose={() => setShowExportModal(false)}
        title="Export Test Results" subtitle={`${module_name} · ${currentTest?.name ?? ""}`}
        stats={exportStats}
        options={[
          { label: "CSV", icon: <FileSpreadsheet size={16} />, color: "bg-(--bg-card) border border-(--border-color) text-(--text-primary)", hoverColor: "hover:bg-(--bg-surface) hover:border-(--color-brand)", onConfirm: () => exportExecutionCSV(module_name, exportTestName, stepsAsRaw) },
          { label: "PDF", icon: <FileText        size={16} />, color: "bg-(--bg-card) border border-(--border-color) text-(--text-primary)", hoverColor: "hover:bg-(--bg-surface) hover:border-(--color-brand)", onConfirm: () => exportExecutionPDF(module_name, exportTestName, stepsAsRaw) },
        ]}
      />

      {/* Header */}
      <div className="shrink-0">
        <Topbar
          title={currentTest ? `${currentTest.serial_no}. ${currentTest.name}` : "Test Execution"}
          subtitle={module_name} onBack={onBack}
          actions={
            <>
              <button onClick={() => setShowExportModal(true)} disabled={steps.length === 0}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-bg-card hover:bg-bg-surface border border-(--border-color) text-t-primary transition disabled:opacity-40 disabled:cursor-not-allowed">
                <Upload size={13} /> Export
              </button>
              <button onClick={handleFinish} className="btn-primary text-sm">Finish Test</button>
            </>
          }
        />

        {/* Progress bar */}
        <div className="px-4 pt-3 pb-2">
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-3 text-xs text-t-muted flex-wrap">
              {currentRevision && <RevisionBadge revision={currentRevision} isReadOnly={isRevisionReadOnly} />}
              <span><span className="font-semibold text-t-primary">{doneCount}</span>/{totalCount} done</span>
              {passCount > 0 && <span className="text-[color-mix(in_srgb,var(--color-pass),white_30%)]">✓ {passCount} pass ({passPct}%)</span>}
              {failCount > 0 && <span className="text-fail">✗ {failCount} fail ({failPct}%)</span>}
            </div>
            <span className="text-xs font-semibold text-t-muted">{progressPct}%</span>
          </div>
          <div className="h-1.5 rounded-full overflow-hidden bg-(--border-color)">
            <div className="h-full flex">
              {passCount > 0 && <div className="bg-pass transition-all duration-300" style={{ width: `${passPct}%` }} />}
              {failCount > 0 && <div className="bg-fail transition-all duration-300" style={{ width: `${failPct}%` }} />}
            </div>
          </div>
        </div>

        {/* Filter + Search */}
        <div className="px-4 pb-2 flex items-center gap-2 flex-wrap">
          <div className="flex gap-1">
            {(["all", "pass", "fail", "pending"] as const).map((f) => (
              <button key={f} onClick={() => setFilter(f)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize transition-colors ${filter === f ? "bg-c-brand text-(--bg-surface)" : "bg-bg-card border border-(--border-color) text-t-muted hover:text-t-primary"}`}>
                {f}
              </button>
            ))}
          </div>
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Search steps…" className="input text-xs h-7 flex-1 min-w-[160px] max-w-xs" />
        </div>
      </div>

      {/* Scrollable content */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto overflow-x-hidden">
        {filtered.length === 0 ? (
          <div className="text-center text-t-muted py-20 text-sm">No steps match your filter.</div>
        ) : (
          <>
            {/* ── Desktop table ─────────────────────────────────────────── */}
            <table className="hidden md:table w-full text-sm border-collapse table-fixed">
              <thead className="sticky top-0 z-10">
                <tr className="bg-bg-surface border-b border-(--border-color)">
                  <th className="text-left px-2 py-2.5 text-xs font-semibold text-t-muted uppercase tracking-wider w-[6%]  border-r border-(--border-color)">S.No</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-t-muted uppercase tracking-wider w-[28%] border-r border-(--border-color)">Action</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-t-muted uppercase tracking-wider w-[28%] border-r border-(--border-color)">Expected Result</th>
                  <th className="text-left px-3 py-2.5 text-xs font-semibold text-t-muted uppercase tracking-wider w-[13%] border-r border-(--border-color)">Remarks</th>
                  <th className="text-center px-2 py-2.5 text-xs font-semibold text-t-muted uppercase tracking-wider w-[11%] border-r border-(--border-color)">Status</th>
                  <th className="text-center px-2 py-2.5 text-xs font-semibold text-t-muted uppercase tracking-wider w-[14%]">Result</th>
                </tr>
              </thead>
              <tbody>
                {paddingTop > 0 && <tr aria-hidden><td colSpan={6} style={{ height: paddingTop, padding: 0 }} /></tr>}
                {virtualItems.map((vItem) => {
                  const step = filtered[vItem.index];
                  if (!step) return null;
                  if (step.is_divider) {
                    const level = getDividerLevel(step);
                    const s     = DIVIDER_LEVELS[level] ?? DIVIDER_LEVELS[1];
                    return (
                      <tr ref={rowVirtualizer.measureElement} data-index={vItem.index} key={step.stepId}
                        className="border-b border-(--border-color)" style={s.bgStyle}>
                        <td colSpan={6} className={`py-2 ${s.indent} ${s.border}`}>
                          <div className="flex items-center gap-2">
                            <span className={`rounded-full ${s.dot} inline-block shrink-0`} style={{ width: level === 1 ? 6 : level === 2 ? 5 : 4, height: level === 1 ? 6 : level === 2 ? 5 : 4 }} />
                            <span className={`${s.size} ${s.text}`}>{cleanDividerLabel(step.action)}</span>
                          </div>
                        </td>
                      </tr>
                    );
                  }
                  return (
                    <TableStepRow ref={rowVirtualizer.measureElement} data-index={vItem.index} key={step.stepId}
                      step={step} initialRemarks={step.remarks ?? ""}
                      actionImageUrls={stepImageUrls[step.stepId]?.actionUrls   ?? EMPTY_URLS}
                      expectedImageUrls={stepImageUrls[step.stepId]?.expectedUrls ?? EMPTY_URLS}
                      isFocused={focusedStepId === step.stepId}
                      isUpdating={updatingStepIds.has(step.stepId)} isReadOnly={isRevisionReadOnly}
                      onUpdate={handleStepUpdate} onFocus={handleFocus}
                      onRemarksChange={handleRemarksChange} onImageClick={openImagePreview}
                    />
                  );
                })}
                {paddingBottom > 0 && <tr aria-hidden><td colSpan={6} style={{ height: paddingBottom, padding: 0 }} /></tr>}
              </tbody>
            </table>

            {/* ── Mobile cards ──────────────────────────────────────────── */}
            <div className="md:hidden flex flex-col">
              <div className="sticky top-0 z-10 grid grid-cols-[72px_1fr] border-b border-(--border-color)" style={{ backgroundColor: "var(--bg-surface)" }}>
                <div className="px-3 py-2 border-r border-(--border-color)"><span className="text-[10px] font-semibold text-t-muted uppercase tracking-wider">S.No</span></div>
                <div className="px-3 py-2"><span className="text-[10px] font-semibold text-t-muted uppercase tracking-wider">Step Details</span></div>
              </div>
              <div style={{ height: totalSize, position: "relative" }}>
                {virtualItems.map((vItem) => {
                  const step = filtered[vItem.index];
                  if (!step) return null;
                  if (step.is_divider) {
                    const level = getDividerLevel(step);
                    const ms    = MOBILE_DIVIDER_LEVELS[level] ?? MOBILE_DIVIDER_LEVELS[1];
                    return (
                      <div ref={rowVirtualizer.measureElement} data-index={vItem.index} key={step.stepId}
                        style={{ position: "absolute", top: 0, left: 0, width: "100%", transform: `translateY(${vItem.start}px)`, padding: "0 12px", zIndex: 1 }}>
                        <div className={`flex items-center gap-2 ${ms.py} pl-3 pr-3 rounded-r-lg ${ms.ml}`}
                          style={{ ...ms.bgStyle, ...ms.borderStyle, backgroundColor: "var(--bg-surface)" }}>
                          <span className={`rounded-full shrink-0 ${ms.dotClass}`} style={{ width: ms.dotSize, height: ms.dotSize }} />
                          <span className={`${ms.fontSize} ${ms.textClass}`}>{cleanDividerLabel(step.action)}</span>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div ref={rowVirtualizer.measureElement} data-index={vItem.index} key={step.stepId}
                      style={{ position: "absolute", top: 0, left: 0, width: "100%", transform: `translateY(${vItem.start}px)`, padding: "0 12px 8px", zIndex: 2 }}>
                      <MobileStepCard step={step} initialRemarks={step.remarks ?? ""}
                        actionImageUrls={stepImageUrls[step.stepId]?.actionUrls   ?? EMPTY_URLS}
                        expectedImageUrls={stepImageUrls[step.stepId]?.expectedUrls ?? EMPTY_URLS}
                        isFocused={focusedStepId === step.stepId}
                        isUpdating={updatingStepIds.has(step.stepId)} isReadOnly={isRevisionReadOnly}
                        onUpdate={handleStepUpdate} onFocus={handleFocus}
                        onRemarksChange={handleRemarksChange} onImageClick={openImagePreview}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Undo All — admin */}
            {isAdmin && doneCount > 0 && !isRevisionReadOnly && (
              <div className="flex items-center justify-center py-6 px-4">
                <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-dashed border-[color-mix(in_srgb,var(--color-pend)_30%,transparent)] bg-[color-mix(in_srgb,var(--color-pend)_5%,transparent)]">
                  <AlertTriangle size={14} className="text-pend shrink-0" />
                  <span className="text-xs text-t-muted">Admin action — resets all progress</span>
                  <button onClick={() => setShowUndoModal(true)} disabled={isUndoingAll}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-[color-mix(in_srgb,var(--color-pend),black_15%)] dark:text-[color-mix(in_srgb,var(--color-pend),white_30%)] bg-[color-mix(in_srgb,var(--color-pend)_10%,transparent)] hover:bg-[color-mix(in_srgb,var(--color-pend)_20%,transparent)] border border-[color-mix(in_srgb,var(--color-pend)_30%,transparent)] hover:border-[color-mix(in_srgb,var(--color-pend)_60%,transparent)] transition-colors whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed">
                    <RotateCcw size={12} /> Undo All
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default TestExecution;
