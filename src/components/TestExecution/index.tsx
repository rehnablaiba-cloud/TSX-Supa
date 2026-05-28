// src/components/TestExecution/index.tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Upload, RotateCcw, AlertTriangle, FileSpreadsheet, FileText, Check, Loader2 } from "lucide-react";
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

// ─── Compact icon buttons (matches ModuleDashboard exactly) ──────────────────

const ICON_BTN_BASE =
  "relative flex items-center justify-center p-2 rounded-lg transition " +
  "bg-bg-card hover:bg-bg-surface border border-(--border-color) text-t-primary " +
  "disabled:opacity-40 disabled:cursor-not-allowed group";

const IconButton: React.FC<{
  label:     string;
  onClick:   () => void;
  disabled?: boolean;
  loading?:  boolean;
  children:  React.ReactNode;
}> = ({ label, onClick, disabled, loading, children }) => (
  <button onClick={onClick} disabled={disabled || loading} className={ICON_BTN_BASE}>
    {loading ? <Loader2 size={16} className="animate-spin" /> : children}
    <span
      className="pointer-events-none absolute top-full left-1/2 -translate-x-1/2 mt-2
        px-2 py-1 text-xs font-medium whitespace-nowrap rounded-md z-20
        bg-bg-card border border-(--border-color) text-t-primary shadow-sm
        opacity-0 group-hover:opacity-100 transition-opacity duration-150"
    >
      {label}
    </span>
  </button>
);

const PrimaryIconButton: React.FC<{
  label:     string;
  onClick:   () => void;
  disabled?: boolean;
  loading?:  boolean;
  pulse?:    boolean;
  children:  React.ReactNode;
}> = ({ label, onClick, disabled, loading, pulse, children }) => (
  <button
    onClick={onClick}
    disabled={disabled || loading}
    className="relative flex items-center justify-center p-2 rounded-lg transition
      bg-(--color-brand) hover:opacity-90 text-(--text-on-brand)
      disabled:opacity-40 disabled:cursor-not-allowed group shadow-sm overflow-hidden"
  >
    {pulse && !loading && (
      <span 
        className="absolute inset-[-2px] rounded-lg" 
        style={{
          background: "transparent",
          border: "2px solid var(--color-brand)",
          opacity: 0.6,
          animation: "btnPulse 1.5s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        }}
      />
    )}
    {loading ? <Loader2 size={16} className="animate-spin" /> : children}
    <span
      className="pointer-events-none absolute top-full left-1/2 -translate-x-1/2 mt-2
        px-2 py-1 text-xs font-medium whitespace-nowrap rounded-md z-20
        bg-bg-card border border-(--border-color) text-t-primary shadow-sm
        opacity-0 group-hover:opacity-100 transition-opacity duration-150"
    >
      {label}
    </span>
  </button>
);

// ─── Component ──────────────────────────────────────────────────────────────

const TestExecution: React.FC<Props> = ({ module_name, initialmodule_test_id, isAdmin = false, onBack }) => {
  // Inject pulse animation keyframes
  useEffect(() => {
    const style = document.createElement("style");
    style.textContent = `
      @keyframes btnPulse {
        0%, 100% { transform: scale(1); opacity: 0.5; }
        50% { transform: scale(1.2); opacity: 0.15; }
      }
    `;
    document.head.appendChild(style);
    return () => { document.head.removeChild(style); };
  }, []);

  const ctrl = useExecutionController({ module_name, currentMtId: initialmodule_test_id, isAdmin, onBack });

  const {
    filter, setFilter, search, setSearch,
    showExportModal, setShowExportModal, showUndoModal, setShowUndoModal,
    focusedStepId, imagePreview, setImagePreview,
    filtered, currentRevision, isRevisionReadOnly, currentTest,
    isGlobalLoading, loadingMessage, isLockedByOther, lockRecord,
    virtualizerRef,
    pendingScrollStepId, clearPendingScroll,
    handleStepUpdate, handleRemarksChange, handleFocus,
    openImagePreview, handleUndoAll, handleForceRelease, handleFinish,
    stats, steps, updatingStepIds, isUndoingAll,
  } = ctrl;

  const { passCount, failCount, totalCount, doneCount, progressPct, passPct, failPct } = stats;

  // ── Local loading states ─────────────────────────────────────────────────
  const [isFinishing,  setIsFinishing]  = useState(false);
  const [isExporting,  setIsExporting]  = useState(false);
  const [isReleasing,  setIsReleasing]  = useState(false);

  // ── Virtualizer ─────────────────────────────────────────────────────────
  const scrollRef = useRef<HTMLDivElement>(null);
  const rowVirtualizer = useVirtualizer({
    count: filtered.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => {
      const step = filtered[index];
      if (!step) return 60;
      if (step.is_divider) return 36;
      const aL = Math.max(1, Math.ceil(step.action.length / 42));
      const eL = Math.max(1, Math.ceil(step.expected_result.length / 42));
      return Math.max(60, 76 + aL * 20 + (step.action_image_urls?.length ? 84 : 0) + eL * 20 + (step.expected_image_urls?.length ? 84 : 0) + 64);
    },
    overscan: 8,
    scrollPaddingStart: 40,
    measureElement: (el) => el.getBoundingClientRect().height,
  });

  useEffect(() => { virtualizerRef.current = rowVirtualizer; }, [rowVirtualizer, virtualizerRef]);

  // ── Breakpoint tracking ──────────────────────────────────────────────────
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches
  );
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // ── Init scroll ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!pendingScrollStepId || isGlobalLoading) return;
    let r1: number, r2: number, t: ReturnType<typeof setTimeout>;
    r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => {
        const idx = filtered.findIndex((s) => s.stepId === pendingScrollStepId);
        if (idx !== -1) {
          rowVirtualizer.scrollToIndex(idx, { align: "center" });
          t = setTimeout(() => {
            const idx2 = filtered.findIndex((s) => s.stepId === pendingScrollStepId);
            if (idx2 !== -1) rowVirtualizer.scrollToIndex(idx2, { align: "center" });
          }, 120);
          clearPendingScroll();
        }
      });
    });
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); clearTimeout(t); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingScrollStepId, filtered, clearPendingScroll, isGlobalLoading]);

  const virtualItems = rowVirtualizer.getVirtualItems();
  const totalSize    = rowVirtualizer.getTotalSize();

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
  const exportStats = useMemo(() => {
    const nd = steps.filter((s) => !s.is_divider);
    return [{ label: "Total Steps", value: nd.length }, { label: "Pass", value: nd.filter((s) => s.status === "pass").length }, { label: "Fail", value: nd.filter((s) => s.status === "fail").length }];
  }, [steps]);
  const exportTestName = currentTest ? `${currentTest.serial_no}. ${currentTest.name}` : "test";

  // ── Render ───────────────────────────────────────────────────────────────
  if (isGlobalLoading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3" style={{ height: "100dvh" }}>
        <Spinner />
        <p className="text-xs text-t-muted">{loadingMessage}</p>
      </div>
    );
  }

  if (isLockedByOther) {
    return (
      <div className="flex flex-col" style={{ height: "100dvh" }}>
        <Topbar 
            title={currentTest?.name ?? "Test Execution"} 
            subtitle={(() => {
              if (!currentRevision) return module_name;
              const rev = currentRevision as any;
              const revStr = typeof currentRevision === "string" 
                ? currentRevision 
                : rev?.revision ?? rev?.revision_no ?? rev?.name ?? rev?.version ?? rev?.tag ?? "";
              return revStr ? `${module_name} · Rev ${revStr}` : module_name;
            })()}
            onBack={onBack} 
          />
        <LockedScreen locked_by_name={lockRecord!.locked_by_name} test_name={currentTest?.name ?? "this test"} onBack={onBack} />
        {isAdmin && (
          <div className="p-4 flex justify-center">
            <button onClick={async () => { setIsReleasing(true); try { await handleForceRelease(); } finally { setIsReleasing(false); } }} disabled={isReleasing}
              className="text-xs text-fail hover:text-[color-mix(in_srgb,var(--color-fail),white_50%)] underline underline-offset-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1">
              {isReleasing && <Loader2 size={12} className="animate-spin" />} Force-release lock (admin)
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      {/* Out-of-flow overlays */}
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
          { label: isExporting ? "Preparing…" : "CSV", icon: isExporting ? <Loader2 size={16} className="animate-spin" /> : <FileSpreadsheet size={16} />, color: "bg-(--bg-card) border border-(--border-color) text-(--text-primary)", hoverColor: "hover:bg-(--bg-surface) hover:border-(--color-brand)", onConfirm: async () => { setIsExporting(true); try { await exportExecutionCSV(module_name, exportTestName, stepsAsRaw); } finally { setIsExporting(false); setShowExportModal(false); } } },
          { label: isExporting ? "Preparing…" : "PDF", icon: isExporting ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />, color: "bg-(--bg-card) border border-(--border-color) text-(--text-primary)", hoverColor: "hover:bg-(--bg-surface) hover:border-(--color-brand)", onConfirm: async () => { setIsExporting(true); try { await exportExecutionPDF(module_name, exportTestName, stepsAsRaw); } finally { setIsExporting(false); setShowExportModal(false); } } },
        ]}
      />

      {/* Main layout */}
      <div className="flex flex-col" style={{ height: "100dvh" }}>

        {/* Header */}
        <div className="shrink-0">
          <Topbar
            title={currentTest ? `${currentTest.serial_no}. ${currentTest.name}` : "Test Execution"}
            subtitle={(() => {
              if (!currentRevision) return module_name;
              const rev = currentRevision as any;
              const revStr = typeof currentRevision === "string" 
                ? currentRevision 
                : rev?.revision ?? rev?.revision_no ?? rev?.name ?? rev?.version ?? rev?.tag ?? "";
              return revStr ? `${module_name} · Rev ${revStr}` : module_name;
            })()}
            onBack={onBack}
            actions={
              <div className="flex items-center gap-2">
                <IconButton
                  label="Export"
                  onClick={() => setShowExportModal(true)}
                  disabled={steps.length === 0}
                  loading={isExporting}
                >
                  <Upload size={16} />
                </IconButton>
                <PrimaryIconButton
                  label="Finish Test"
                  onClick={async () => { setIsFinishing(true); try { await handleFinish(); } finally { setIsFinishing(false); } }}
                  loading={isFinishing}
                  pulse={!isFinishing}
                >
                  <Check size={16} />
                </PrimaryIconButton>
              </div>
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

        {/* Scroll container */}
        <div ref={scrollRef} className={`flex-1 min-h-0 overflow-y-auto${!isDesktop ? " pb-20" : ""}`}>
          {filtered.length === 0 ? (
            <div className="text-center text-t-muted py-20 text-sm">No steps match your filter.</div>
          ) : (
            <>
              {isDesktop ? (

                /* ── Desktop grid ──────────────────────────────────────── */
                <div className="w-full text-sm">
                  <div className="sticky top-0 z-10 grid border-b border-(--border-color)"
                    style={{ backgroundColor: "var(--bg-surface)", gridTemplateColumns: "6% 28% 28% 13% 11% 14%" }}>
                    <div className="px-2 py-2.5 text-xs font-semibold text-t-muted uppercase tracking-wider border-r border-(--border-color)">S.No</div>
                    <div className="px-4 py-2.5 text-xs font-semibold text-t-muted uppercase tracking-wider border-r border-(--border-color)">Action</div>
                    <div className="px-4 py-2.5 text-xs font-semibold text-t-muted uppercase tracking-wider border-r border-(--border-color)">Expected Result</div>
                    <div className="px-3 py-2.5 text-xs font-semibold text-t-muted uppercase tracking-wider border-r border-(--border-color)">Remarks</div>
                    <div className="px-2 py-2.5 text-xs font-semibold text-t-muted uppercase tracking-wider text-center border-r border-(--border-color)">Status</div>
                    <div className="px-2 py-2.5 text-xs font-semibold text-t-muted uppercase tracking-wider text-center">Result</div>
                  </div>
                  <div style={{ height: `${totalSize}px`, position: "relative", width: "100%" }}>
                    {virtualItems.map((vItem) => {
                      const step = filtered[vItem.index];
                      if (!step) return null;
                      if (step.is_divider) {
                        const level = getDividerLevel(step);
                        const s     = DIVIDER_LEVELS[level] ?? DIVIDER_LEVELS[1];
                        return (
                          <div ref={rowVirtualizer.measureElement} data-index={vItem.index} key={step.stepId}
                            className={`border-b border-(--border-color) py-2 ${s.indent} ${s.border}`}
                            style={{ position: "absolute", top: 0, left: 0, width: "100%", transform: `translateY(${vItem.start}px)`, ...s.bgStyle }}>
                            <div className="flex items-center gap-2">
                              <span className={`rounded-full ${s.dot} inline-block shrink-0`} style={{ width: level === 1 ? 6 : level === 2 ? 5 : 4, height: level === 1 ? 6 : level === 2 ? 5 : 4 }} />
                              <span className={`${s.size} ${s.text}`}>{cleanDividerLabel(step.action)}</span>
                            </div>
                          </div>
                        );
                      }
                      return (
                        <TableStepRow ref={rowVirtualizer.measureElement} data-index={vItem.index} key={step.stepId}
                          style={{ position: "absolute", top: 0, left: 0, width: "100%", transform: `translateY(${vItem.start}px)` }}
                          step={step} initialRemarks={step.remarks ?? ""}
                          actionImageUrls={step.action_image_urls   ?? EMPTY_URLS}
                          expectedImageUrls={step.expected_image_urls ?? EMPTY_URLS}
                          isFocused={focusedStepId === step.stepId}
                          isUpdating={updatingStepIds.has(step.stepId)} isReadOnly={isRevisionReadOnly}
                          onUpdate={handleStepUpdate} onFocus={handleFocus}
                          onRemarksChange={handleRemarksChange} onImageClick={openImagePreview}
                        />
                      );
                    })}
                  </div>
                </div>

              ) : (

                /* ── Mobile cards ──────────────────────────────────────── */
                <div className="flex flex-col">
                  <div className="sticky top-0 z-10 grid grid-cols-[72px_1fr] border-b border-(--border-color)" style={{ backgroundColor: "var(--bg-surface)" }}>
                    <div className="px-3 py-2 border-r border-(--border-color)"><span className="text-[10px] font-semibold text-t-muted uppercase tracking-wider">S.No</span></div>
                    <div className="px-3 py-2"><span className="text-[10px] font-semibold text-t-muted uppercase tracking-wider">Step Details</span></div>
                  </div>
                  <div style={{ height: `${totalSize}px`, position: "relative", width: "100%" }}>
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
                            actionImageUrls={step.action_image_urls   ?? EMPTY_URLS}
                            expectedImageUrls={step.expected_image_urls ?? EMPTY_URLS}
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

              )}

              {/* Undo All — admin */}
              {isAdmin && doneCount > 0 && !isRevisionReadOnly && (
                <div className="flex items-center justify-center py-6 px-4">
                  <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-dashed border-[color-mix(in_srgb,var(--color-pend)_30%,transparent)] bg-[color-mix(in_srgb,var(--color-pend)_5%,transparent)]">
                    <AlertTriangle size={14} className="text-pend shrink-0" />
                    <span className="text-xs text-t-muted">Admin action — resets all progress</span>
                    <button onClick={() => setShowUndoModal(true)} disabled={isUndoingAll}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-[color-mix(in_srgb,var(--color-pend),black_15%)] dark:text-[color-mix(in_srgb,var(--color-pend),white_30%)] bg-[color-mix(in_srgb,var(--color-pend)_10%,transparent)] hover:bg-[color-mix(in_srgb,var(--color-pend)_20%,transparent)] border border-[color-mix(in_srgb,var(--color-pend)_30%,transparent)] hover:border-[color-mix(in_srgb,var(--color-pend)_60%,transparent)] transition-colors whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed">
                      {isUndoingAll ? <Loader2 size={12} className="animate-spin" /> : <RotateCcw size={12} />} Undo All
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default TestExecution;
