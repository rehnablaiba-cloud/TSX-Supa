// src/components/TestExecution/hooks/useExecutionController.ts
//
// Owns: lock lifecycle, data hydration, optimistic update queue,
//       flush timer + rollback, heartbeat, realtime subscription,
//       keyboard shortcuts, undo-all, finish-test.
//
// Image URLs are now embedded in R2 step data at migration time —
// no runtime list-batch calls, no lazy seenStepIds tracking needed.
//
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth }       from "../../context/AuthContext";
import { useToast }      from "../../context/ToastContext";
import { useActiveLock } from "../../context/ActiveLockContext";
import { supabase }      from "../../supabase";
import {
  useTestExecutionContext,
  useTestExecutionStepResults,
  useModuleLocks,
  useAcquireLock,
  useReleaseLock,
  useForceReleaseLock,
  useHeartbeatLock,
  useBulkUpdateStepResults,
  useResetAllStepResults,
  invalidateModuleLocks,
  insertTestFinished,
} from "../../lib/hooks";
import type { LockRow } from "../../lib/hooks";
import { computeDisplaySerials } from "./utils";
import { FLUSH_BATCH_SIZE, FLUSH_DELAY_MS } from "./constants";
import type { ExecutionStep, Filter, ImagePreviewState, ModuleTestItem, PendingWrite } from "./types";

interface Options {
  module_name:  string;
  currentMtId:  string;
  isAdmin:      boolean;
  onBack:       () => void;
}

export function useExecutionController({ module_name, currentMtId, isAdmin, onBack }: Options) {
  const { user }                           = useAuth();
  const { addToast }                       = useToast();
  const { setActiveLock, clearActiveLock } = useActiveLock();

  const userRef = useRef(user);
  useEffect(() => { if (user) userRef.current = user; }, [user]);

  // ── UI state ──────────────────────────────────────────────────────────────
  const [filter,          setFilter]          = useState<Filter>("all");
  const [search,          setSearch]          = useState("");
  const [showExportModal, setShowExportModal] = useState(false);
  const [showUndoModal,   setShowUndoModal]   = useState(false);
  const [focusedStepId,   setFocusedStepId]   = useState<string | null>(null);
  const [imagePreview,    setImagePreview]    = useState<ImagePreviewState | null>(null);

  // ── Data state ────────────────────────────────────────────────────────────
  const [moduleTests,     setModuleTests]     = useState<ModuleTestItem[]>([]);
  const [steps,           setSteps]           = useState<ExecutionStep[]>([]);
  const [currentRevision, setCurrentRevision] = useState<any>(null);
  const [isVisible,       setIsVisible]       = useState(true);

  // ── Loading gates ─────────────────────────────────────────────────────────
  const [dataInitialized,      setDataInitialized]      = useState(false);
  const [lockAcquireAttempted, setLockAcquireAttempted] = useState(false);

  // ── Mutation state ────────────────────────────────────────────────────────
  const [updatingStepIds, setUpdatingStepIds] = useState<Set<string>>(new Set()); // eslint-disable-line
  const [isUndoingAll,    setIsUndoingAll]    = useState(false);

  // ── Write queue refs ──────────────────────────────────────────────────────
  const pendingFlushRef  = useRef<Map<string, PendingWrite>>(new Map());
  const rollbackStateRef = useRef<Map<string, { status: ExecutionStep["status"]; remarks: string }>>(new Map());
  const flushTimerRef    = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stepsRef         = useRef<ExecutionStep[]>([]);
  const remarksMap       = useRef<Record<string, string>>({});
  stepsRef.current       = steps;

  // Tracks writes that have been moved out of pendingFlushRef and sent to the
  // server but not yet confirmed. flushPending clears pendingFlushRef BEFORE
  // awaiting the server, so there is a window where a background refetch can
  // arrive with stale server data. withOptimistic checks both maps so neither
  // window (queued or in-flight) causes a spurious focus/scroll reset.
  const inFlightRef = useRef<Map<string, PendingWrite>>(new Map());

  // ── Guards ────────────────────────────────────────────────────────────────
  const lastAppliedStepResultsRef      = useRef<any>(null);
  const lockAcquireAttemptedForRef     = useRef<string | null>(null);
  const lockSkippedRef                 = useRef(false); // true = view-only, lock intentionally skipped
  const isLockedRef                    = useRef(false);
  const isReadOnlyRef                  = useRef(false);

  // ── Scroll refs ───────────────────────────────────────────────────────────
  const filteredRef          = useRef<ExecutionStep[]>([]);
  const pendingInitScrollRef = useRef<string | null>(null);
  const initScrollFiredRef   = useRef(false);
  const virtualizerRef       = useRef<{ scrollToIndex: (idx: number, opts?: any) => void } | null>(null);
  const [pendingScrollStepId, setPendingScrollStepId] = useState<string | null>(null);

  const scrollToStep = useCallback((stepId: string) => {
    const tryScroll = () => {
      const idx = filteredRef.current.findIndex((s) => s.stepId === stepId);
      if (idx === -1) return;
      virtualizerRef.current?.scrollToIndex(idx, { align: "center" });
    };
    requestAnimationFrame(() => { tryScroll(); setTimeout(tryScroll, 120); });
  }, []);

  const clearPendingScroll = useCallback(() => setPendingScrollStepId(null), []);

  // ── Mutations ─────────────────────────────────────────────────────────────
  const acquireLockMutation  = useAcquireLock();
  const releaseLockMutation  = useReleaseLock(module_name);
  const forceReleaseMutation = useForceReleaseLock(module_name);
  const heartbeatMutation    = useHeartbeatLock();
  const bulkUpdateMutation   = useBulkUpdateStepResults(module_name);
  const resetStepsMutation   = useResetAllStepResults(currentMtId);

  const heartbeatMutateRef    = useRef(heartbeatMutation.mutate);
  const releaseLockMutateRef  = useRef(releaseLockMutation.mutate);
  const bulkUpdateMutateAsync = useRef(bulkUpdateMutation.mutateAsync);
  useEffect(() => { bulkUpdateMutateAsync.current  = bulkUpdateMutation.mutateAsync; },  [bulkUpdateMutation.mutateAsync]);
  useEffect(() => { heartbeatMutateRef.current     = heartbeatMutation.mutate; },        [heartbeatMutation.mutate]);
  useEffect(() => { releaseLockMutateRef.current   = releaseLockMutation.mutate; },      [releaseLockMutation.mutate]);

  // ── Lock query ────────────────────────────────────────────────────────────
  const lockQuery                  = useModuleLocks([currentMtId], module_name);
  const lockRecord: LockRow | null = lockQuery.data?.[currentMtId] ?? null;
  const isLockedByOther            = !!(lockRecord && lockRecord.user_id !== user?.id);
  useEffect(() => { isLockedRef.current = isLockedByOther; }, [isLockedByOther]);

  // ── Reset per-test state on test change ───────────────────────────────────
  useEffect(() => {
    const pendingCount = pendingFlushRef.current.size;
    if (pendingCount > 0) {
      if (flushTimerRef.current) { clearTimeout(flushTimerRef.current); flushTimerRef.current = null; }
      const batch = [...pendingFlushRef.current.values()];
      pendingFlushRef.current.clear();
      rollbackStateRef.current.clear();
      inFlightRef.current.clear();
      bulkUpdateMutateAsync.current(batch);
    }
    lastAppliedStepResultsRef.current     = null;
    lockAcquireAttemptedForRef.current    = null;
    lockSkippedRef.current               = false;
    pendingInitScrollRef.current          = null;
    initScrollFiredRef.current            = false;
    setDataInitialized(false);
    setLockAcquireAttempted(false);
    setFocusedStepId(null);
    setSteps([]);
    remarksMap.current = {};
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentMtId]);

  // ── TanStack queries ──────────────────────────────────────────────────────
  // execContextQuery runs in parallel with the lock check — enabled as soon as
  // lockQuery resolves and no other user holds the lock. The lock-acquire effect
  // below reads is_visible directly from this cached data, so no separate
  // Supabase call is needed.
  const execContextQuery = useTestExecutionContext(currentMtId, module_name, {
    enabled: !lockQuery.isLoading && !isLockedByOther,
  });
  const contextData = execContextQuery.data;
  const revisionId  = contextData?.current_revision?.id ?? null;

  // ── Acquire lock once lock-check AND context both resolve ─────────────────
  useEffect(() => {
    if (lockQuery.isLoading) return;
    if (lockAcquireAttemptedForRef.current === currentMtId) return;

    // Fast-path: another user already holds the lock — no need to read context.
    if (isLockedByOther) {
      lockAcquireAttemptedForRef.current = currentMtId;
      setLockAcquireAttempted(true);
      return;
    }

    // Wait for execContextQuery to resolve — is_visible lives there; no extra
    // Supabase round-trip needed.
    if (execContextQuery.isLoading || !execContextQuery.data) return;

    lockAcquireAttemptedForRef.current = currentMtId;
    const u = userRef.current;
    if (!u) return;

    // Never acquire a lock for a completed (view-only) test.
    if (execContextQuery.data.is_visible === false) {
      lockSkippedRef.current = true;
      setLockAcquireAttempted(true);
      return;
    }

    acquireLockMutation.mutate(
      { module_test_id: currentMtId, user_id: u.id, display_name: u.display_name ?? u.email ?? "User" },
      {
        onSuccess: (result: { success: boolean; holder?: string }) => {
          if (result.success) setActiveLock(currentMtId, u.id);
          else addToast(`Locked by ${result.holder ?? "another user"}. View only.`, "warning");
        },
        onSettled: () => setLockAcquireAttempted(true),
      }
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lockQuery.isLoading, isLockedByOther, execContextQuery.isLoading, execContextQuery.data, currentMtId]);

  const execStepResultsQuery = useTestExecutionStepResults(revisionId, module_name, {
    enabled: lockAcquireAttempted && !isLockedByOther && !!revisionId,
  });
  const stepResultsData = execStepResultsQuery.data;

  // ── Build local steps from query data ─────────────────────────────────────
  // Runs on every new stepResultsData reference — covers initial load AND
  // background refetches.
  //
  // Image URLs (action_image_urls / expected_image_urls) are embedded in the
  // R2 step JSON at migration time — no runtime list-batch calls needed.
  //
  // On background refetch, optimistic writes are re-applied from two sources:
  //   1. pendingFlushRef — queued locally, not yet sent to server
  //   2. inFlightRef     — sent to server but not yet confirmed; flushPending
  //                        clears pendingFlushRef BEFORE awaiting, so there is
  //                        a window where only inFlightRef holds the write
  useEffect(() => {
    if (!contextData || !stepResultsData) return;
    if (lastAppliedStepResultsRef.current === stepResultsData) return;
    const isFirstInit = !dataInitialized;
    lastAppliedStepResultsRef.current = stepResultsData;

    const ordered        = stepResultsData.filter((sr: any) => sr.step !== null);
    const displaySerials = computeDisplaySerials(ordered.map((sr: any) => ({ is_divider: sr.step!.is_divider })));

    const merged: ExecutionStep[] = ordered.map((sr: any, idx: number) => ({
      stepId:              sr.step!.id,
      stepResultId:        sr.id,
      module_test_id:      currentMtId,
      serial_no:           displaySerials[idx],
      originalSerialNo:    sr.step!.serial_no,
      action:              sr.step!.action,
      expected_result:     sr.step!.expected_result,
      // URLs are baked into R2 at migration time — read directly, no runtime LIST needed
      action_image_urls:   sr.step!.action_image_urls   || [],
      expected_image_urls: sr.step!.expected_image_urls || [],
      is_divider:          sr.step!.is_divider,
      status:              sr.status,
      remarks:             sr.remarks,
      display_name:        sr.display_name ?? "",
    }));

    const withOptimistic = isFirstInit
      ? merged
      : merged.map((s) => {
          const write = pendingFlushRef.current.get(s.stepId) ?? inFlightRef.current.get(s.stepId);
          if (!write) return s;
          return { ...s, status: write.status as ExecutionStep["status"], remarks: write.remarks };
        });

    setSteps(withOptimistic);

    if (!isFirstInit) return;

    setModuleTests(contextData.module_tests as unknown as ModuleTestItem[]);
    setCurrentRevision(contextData.current_revision);

    const isVisibleNow = contextData.is_visible ?? true;
    setIsVisible(isVisibleNow);
    isReadOnlyRef.current = !isVisibleNow;  // set before early return so ref is always correct
    setDataInitialized(true);

    if (!isVisibleNow) {
      if (!lockSkippedRef.current) {  // only release if we actually acquired a lock
        const u = userRef.current;
        if (u) releaseLockMutateRef.current({ module_test_id: currentMtId, user_id: u.id });
        clearActiveLock();
      }
      return;
    }

    if (isVisibleNow) {
      const firstPending = merged.find((s) => !s.is_divider && s.status === "pending");
      const target       = firstPending ?? merged.find((s) => !s.is_divider);
      if (target) {
        setFocusedStepId(target.stepId);
        pendingInitScrollRef.current = target.stepId;
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextData, stepResultsData, currentMtId]);

  // ── Init scroll (fires once after dataInitialized flips) ─────────────────
  useEffect(() => {
    if (!dataInitialized || initScrollFiredRef.current) return;
    const target = pendingInitScrollRef.current;
    if (!target) return;
    initScrollFiredRef.current   = true;
    pendingInitScrollRef.current = null;
    setPendingScrollStepId(target);
  }, [dataInitialized]);

  // ── Flush pending writes ──────────────────────────────────────────────────
  const flushPending = useCallback(async () => {
    if (pendingFlushRef.current.size === 0) return;
    if (flushTimerRef.current) { clearTimeout(flushTimerRef.current); flushTimerRef.current = null; }
    const batch = [...pendingFlushRef.current.values()];

    batch.forEach((w) => inFlightRef.current.set(w.test_steps_id, w));
    pendingFlushRef.current.clear();

    try {
      await bulkUpdateMutateAsync.current(batch);
      batch.forEach((w) => {
        inFlightRef.current.delete(w.test_steps_id);
        rollbackStateRef.current.delete(w.test_steps_id);
      });
    } catch {
      batch.forEach((w) => inFlightRef.current.delete(w.test_steps_id));
      setSteps((prev) =>
        prev.map((s) => {
          const snap = rollbackStateRef.current.get(s.stepId);
          if (!snap) return s;
          rollbackStateRef.current.delete(s.stepId);
          return { ...s, status: snap.status, remarks: snap.remarks };
        })
      );
      addToast(`${batch.length} step result(s) failed to save. Please re-submit.`, "error");
    }
  }, [addToast]);

  useEffect(() => {
    return () => {
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
      const batch = [...pendingFlushRef.current.values()];
      if (!batch.length) return;
      pendingFlushRef.current.clear();
      rollbackStateRef.current.clear();
      inFlightRef.current.clear();
      bulkUpdateMutateAsync.current(batch);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Heartbeat ─────────────────────────────────────────────────────────────
  const heartbeatIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (heartbeatIntervalRef.current) { clearInterval(heartbeatIntervalRef.current); heartbeatIntervalRef.current = null; }
    if (isLockedByOther || !lockAcquireAttempted || lockSkippedRef.current) return;
    heartbeatIntervalRef.current = setInterval(() => {
      const u = userRef.current;
      if (u) heartbeatMutateRef.current({ module_test_id: currentMtId, user_id: u.id });
    }, 90_000);
    return () => { if (heartbeatIntervalRef.current) { clearInterval(heartbeatIntervalRef.current); heartbeatIntervalRef.current = null; } };
  }, [currentMtId, isLockedByOther, lockAcquireAttempted]);

  // ── Realtime lock invalidation ────────────────────────────────────────────
  useEffect(() => {
    const uid     = user?.id ?? "anon";
    const channel = supabase
      .channel(`lock:${currentMtId}:${uid}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "test_locks", filter: `module_test_id=eq.${currentMtId}` }, () => invalidateModuleLocks(module_name))
      .on("postgres_changes", { event: "DELETE",  schema: "public", table: "test_locks", filter: `module_test_id=eq.${currentMtId}` }, () => invalidateModuleLocks(module_name))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [module_name, currentMtId, user?.id]);

  // ── Filtered steps ────────────────────────────────────────────────────────
  const filtered = useMemo(
    () => steps.filter((s) => {
      if (s.is_divider) return true;
      if (filter !== "all" && s.status !== filter) return false;
      if (search && !`${s.action} ${s.expected_result} ${s.remarks}`.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    }),
    [steps, filter, search]
  );
  filteredRef.current = filtered;

  // ── Image preview ─────────────────────────────────────────────────────────
  const openImagePreview = useCallback((urls: string[], idx: number, label: string) => {
    if (urls.length) setImagePreview({ urls, idx, label });
  }, []);

  // ── Step update (optimistic) ──────────────────────────────────────────────
  const handleStepUpdate = useCallback(
    (stepId: string, status: "pass" | "fail" | "pending", remarks: string) => {
      if (isLockedRef.current || isReadOnlyRef.current) return;
      const currentSteps = stepsRef.current;
      const idx          = currentSteps.findIndex((s) => s.stepId === stepId);
      const u            = userRef.current;
      const display_name = u?.display_name ?? u?.email ?? "User";

      setSteps((prev) => prev.map((s) => (s.stepId === stepId ? { ...s, status, remarks, display_name } : s)));

      if (status !== "pending") {
        const nextPending = currentSteps.slice(idx + 1).find((s) => !s.is_divider && s.status === "pending");
        if (nextPending) { setFocusedStepId(nextPending.stepId); scrollToStep(nextPending.stepId); }
        else setFocusedStepId(null);
      } else {
        setFocusedStepId(stepId);
        scrollToStep(stepId);
      }

      if (!pendingFlushRef.current.has(stepId)) {
        const original = currentSteps[idx];
        if (original) rollbackStateRef.current.set(stepId, { status: original.status, remarks: original.remarks });
      }
      pendingFlushRef.current.set(stepId, { test_steps_id: stepId, module_name, status, remarks, display_name });

      if (pendingFlushRef.current.size >= FLUSH_BATCH_SIZE) {
        flushPending();
      } else {
        if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
        flushTimerRef.current = setTimeout(() => { flushTimerRef.current = null; flushPending(); }, FLUSH_DELAY_MS);
      }
    },
    [module_name, flushPending, scrollToStep]
  );

  const handleRemarksChange = useCallback((stepId: string, val: string) => { remarksMap.current[stepId] = val; }, []);
  const handleFocus         = useCallback((stepId: string) => { setFocusedStepId(stepId); }, []);

  // ── Keyboard shortcuts ────────────────────────────────────────────────────
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement)?.tagName;
      if (tag === "TEXTAREA" || tag === "INPUT" || tag === "BUTTON") return;
      if (!focusedStepId || isLockedRef.current || isReadOnlyRef.current) return;
      const focused = stepsRef.current.find((s) => s.stepId === focusedStepId);
      if (!focused || focused.is_divider) return;
      if (e.key === "p" || e.key === "P" || e.key === "Enter") {
        e.preventDefault();
        handleStepUpdate(focusedStepId, "pass", remarksMap.current[focusedStepId] ?? focused.remarks ?? "");
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        handleStepUpdate(focusedStepId, "fail", remarksMap.current[focusedStepId] ?? focused.remarks ?? "");
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [focusedStepId, handleStepUpdate]);

  // ── Reset all steps ───────────────────────────────────────────────────────
  const handleUndoAll = useCallback(() => {
    if (isUndoingAll) return;
    setIsUndoingAll(true);
    setShowUndoModal(false);
    const currentSteps  = stepsRef.current;
    const u             = userRef.current;
    const display_name  = u?.display_name ?? u?.email ?? "User";
    const stepResultIds = currentSteps.filter((s) => !s.is_divider && s.stepResultId).map((s) => s.stepResultId);
    setSteps((prev) => prev.map((s) => s.is_divider ? s : { ...s, status: "pending", remarks: "", display_name }));
    remarksMap.current = {};
    if (flushTimerRef.current) { clearTimeout(flushTimerRef.current); flushTimerRef.current = null; }
    pendingFlushRef.current.clear();
    rollbackStateRef.current.clear();
    inFlightRef.current.clear();
    const first = currentSteps.find((s) => !s.is_divider);
    if (first) { setFocusedStepId(first.stepId); scrollToStep(first.stepId); }
    resetStepsMutation.mutate(
      { module_name, stepResultIds, display_name },
      {
        onSuccess: () => addToast("All steps reset to pending.", "info"),
        onError: () => {
          setSteps((prev) => prev.map((s) => {
            if (s.is_divider) return s;
            const orig = currentSteps.find((os) => os.stepId === s.stepId);
            return orig ? { ...s, status: orig.status, remarks: orig.remarks } : s;
          }));
          addToast("Failed to reset steps. Please try again.", "error");
        },
        onSettled: () => setIsUndoingAll(false),
      }
    );
  }, [module_name, addToast, isUndoingAll, resetStepsMutation, scrollToStep]);

  // ── Force release (admin) ─────────────────────────────────────────────────
  const handleForceRelease = useCallback(() => {
    if (!isAdmin) return;
    forceReleaseMutation.mutate(
      { module_test_id: currentMtId },
      {
        onSuccess: () => addToast("Lock force-released", "success"),
        onError: (e: any) => addToast(e?.message ?? "Failed to force-release lock", "error"),
      }
    );
  }, [isAdmin, currentMtId, forceReleaseMutation, addToast]);

  // ── Finish test ───────────────────────────────────────────────────────────
  const currentMt   = moduleTests.find((mt) => mt.id === currentMtId);
  const currentTest = currentMt?.test ?? null;

  const handleFinish = useCallback(async () => {
    const u = userRef.current;
    await flushPending();
    if (u && isVisible && !lockSkippedRef.current) {
      releaseLockMutation.mutate({ module_test_id: currentMtId, user_id: u.id });
      clearActiveLock();
      insertTestFinished(module_name, currentTest?.name ?? "Unknown", u.display_name ?? u.email ?? "User", "pending");
    }
    addToast(`Test "${currentTest?.name}" completed!`, "success");
    onBack();
  }, [isVisible, currentMtId, releaseLockMutation, clearActiveLock, currentTest?.name, module_name, addToast, onBack, flushPending]);

  // ── Derived stats ─────────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const nd    = steps.filter((s) => !s.is_divider);
    const pass  = nd.filter((s) => s.status === "pass").length;
    const fail  = nd.filter((s) => s.status === "fail").length;
    const total = nd.length;
    const done  = pass + fail;
    return {
      passCount: pass, failCount: fail, totalCount: total, doneCount: done,
      progressPct: total > 0 ? Math.round((done / total) * 100) : 0,
      passPct:     total > 0 ? Math.round((pass / total) * 100) : 0,
      failPct:     total > 0 ? Math.round((fail / total) * 100) : 0,
    };
  }, [steps]);

  // ── Loading gate ──────────────────────────────────────────────────────────
  const isRevisionReadOnly = !isVisible;

  const isGlobalLoading =
    lockQuery.isLoading ||
    (!isLockedByOther && (!lockAcquireAttempted || execContextQuery.isLoading || execStepResultsQuery.isLoading || !dataInitialized));

  const loadingMessage = lockQuery.isLoading ? "Checking lock status…"
    : !lockAcquireAttempted ? "Acquiring lock…"
    : execContextQuery.isLoading ? "Loading test structure…"
    : "Loading results…";

  return {
    user, filter, setFilter, search, setSearch,
    showExportModal, setShowExportModal,
    showUndoModal,   setShowUndoModal,
    focusedStepId, imagePreview, setImagePreview,
    steps, filtered, filteredRef,
    currentRevision, isVisible, isRevisionReadOnly,
    moduleTests, currentMt, currentTest,
    isGlobalLoading, loadingMessage,
    isLockedByOther, lockRecord,
    virtualizerRef,
    pendingScrollStepId,
    clearPendingScroll,
    handleStepUpdate, handleRemarksChange, handleFocus,
    openImagePreview, handleUndoAll, handleForceRelease, handleFinish,
    flushPending,
    stats, updatingStepIds, isUndoingAll,
  };
}