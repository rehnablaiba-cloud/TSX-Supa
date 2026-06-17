// src/components/ModuleDashboard/ModuleDashboard.tsx
import React, {
  useEffect,
  useState,
  useMemo,
  useCallback,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../supabase";
import Spinner from "../UI/Spinner";
import Topbar from "../Layout/Topbar";
import ExportModal from "../UI/ExportModal";
import TestCard from "./TestCard";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import {
  FileSpreadsheet,
  FileText,
  RefreshCw,
  Upload,
  Check,
  X,
  Clock,
  Layers,
  Percent,
  Loader2,
} from "lucide-react";
import {
  exportModuleDashboardCSV,
  exportModuleDashboardPDF,
} from "../../utils/export";
import { getChartTheme } from "../../utils/chartTheme";
import {
  RBarChart,
  RAreaChart,
  RLineChart,
  RPieChart,
  RRadarChart,
} from "./charts";
import type { ChartRow } from "./charts";
import {
  useModuleData,
  useModuleLocks,
  useModuleStepDetails,
  useForceReleaseLock,
} from "../../lib/hooks";
import { QK } from "../../lib/queryClient";

// ─── Animation wrappers ───────────────────────────────────────────────────────

const FadeWrapper: React.FC<{
  animKey: string | number;
  children: React.ReactNode;
}> = ({ animKey, children }) => (
  <div
    key={animKey}
    style={{ animation: "fadeSlideIn 0.28s cubic-bezier(0.22,1,0.36,1) both" }}
  >
    {children}
  </div>
);

const StaggerRow: React.FC<{ index: number; children: React.ReactNode }> = ({
  index,
  children,
}) => (
  <div
    style={{
      animation:      "fadeSlideInRow 0.25s cubic-bezier(0.22,1,0.36,1) both",
      animationDelay: `${index * 45}ms`,
    }}
  >
    {children}
  </div>
);

// ─── IconButton — matches Dashboard exactly ───────────────────────────────────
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

// ─── Chart type ───────────────────────────────────────────────────────────────

type ChartType = "bar" | "area" | "line" | "pie" | "radar";
const CHART_TYPES: { type: ChartType; label: string }[] = [
  { type: "bar",   label: "Bar"   },
  { type: "area",  label: "Area"  },
  { type: "line",  label: "Line"  },
  { type: "pie",   label: "Pie"   },
  { type: "radar", label: "Radar" },
];

// ─── Props ────────────────────────────────────────────────────────────────────

interface Props {
  module_name:  string;
  onBack:       () => void;
  onExecute:    (module_test_id: string, is_visible: boolean) => void;
  onViewReport: (module_test_id: string) => void;
}

// ─── ModuleDashboard ──────────────────────────────────────────────────────────

const ModuleDashboard: React.FC<Props> = ({
  module_name,
  onBack,
  onExecute,
  onViewReport,
}) => {
  const { user }    = useAuth();
  const { theme }   = useTheme();
  const queryClient = useQueryClient();
  const isAdmin     = user?.role === "admin";

  const [chartType,    setChartType]    = useState<ChartType>("bar");
  const [showExport,   setShowExport]   = useState(false);
  const [releaseError, setReleaseError] = useState<string | null>(null);
  const [exporting,    setExporting]    = useState(false);
  const [isRefreshing, setIsRefreshing]  = useState(false);

  const ct = useMemo(() => getChartTheme(theme), [theme]);

  // ── Query 1: module tests + counts + revisions ────────────────────────────
  const moduleDataQuery = useModuleData(module_name);

  const moduleTestIds = useMemo(
    () => (moduleDataQuery.data?.module_tests ?? []).map((mt) => mt.id),
    [moduleDataQuery.data]
  );

  // ── Query 2: locks ────────────────────────────────────────────────────────
  const locksQuery = useModuleLocks(moduleTestIds, module_name, {
    enabled: moduleTestIds.length > 0,
  });

  // ── Query 3: step details — disabled until export modal triggers refetch ──
  const stepDetailsQuery = useModuleStepDetails(module_name, { enabled: false });

  // ── Mutation: force release lock ──────────────────────────────────────────
  const forceReleaseMutation = useForceReleaseLock(module_name, {
    onError: (err: any) => {
      setReleaseError(`Failed to release lock: ${err?.message ?? "Unknown error"}`);
      setTimeout(() => setReleaseError(null), 5000);
    },
  });

  // ── Realtime: test_locks, broadcast from database, scoped to this module ──
  // Replaces the old postgres_changes subscription (which invalidated on ANY
  // test_locks change anywhere in the system) with the per-module topic the
  // DB trigger broadcasts to: "test_locks:<module_name>". See
  // notify_lock_change() in the SQL migration.
  useEffect(() => {
    if (moduleTestIds.length === 0) return;

    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;

    (async () => {
      await supabase.realtime.setAuth(); // required for private-channel Realtime Authorization
      if (cancelled) return;

      const invalidate = () =>
        queryClient.invalidateQueries({ queryKey: QK.moduleLocks(module_name) });

      channel = supabase
        .channel(`test_locks:${module_name}`, { config: { private: true } })
        .on("broadcast", { event: "INSERT" }, invalidate)
        .on("broadcast", { event: "UPDATE" }, invalidate)
        .on("broadcast", { event: "DELETE" }, invalidate)
        .subscribe();
    })();

    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, [module_name, moduleTestIds.length, queryClient]);

  // ── Derived data ──────────────────────────────────────────────────────────
  const module_tests = moduleDataQuery.data?.module_tests ?? [];
  const revisions    = moduleDataQuery.data?.revisions    ?? {};
  const locks        = locksQuery.data ?? moduleDataQuery.data?.locks ?? {};

  const chartData = useMemo<ChartRow[]>(
    () => module_tests.map((mt) => ({
      name:    mt.test?.name ?? mt.tests_name ?? "Unnamed Test",
      pass:    mt.pass,
      fail:    mt.fail,
      pending: mt.pending,
    })),
    [module_tests]
  );

  const globalStats = useMemo(() => {
    const pass    = module_tests.reduce((a, mt) => a + mt.pass,    0);
    const fail    = module_tests.reduce((a, mt) => a + mt.fail,    0);
    const pending = module_tests.reduce((a, mt) => a + mt.pending, 0);
    const total   = pass + fail + pending;
    return { pass, fail, pending, total, passRate: total > 0 ? Math.round((pass / total) * 100) : 0 };
  }, [module_tests]);

  const exportStats = useMemo(() => [
    { label: "Total Steps", value: globalStats.total },
    { label: "Pass",        value: globalStats.pass  },
    { label: "Fail",        value: globalStats.fail  },
  ], [globalStats]);

  // ── Force release handler ─────────────────────────────────────────────────
  const handleForceRelease = useCallback(
    (module_test_id: string, lockedByName: string) => {
      if (!confirm(`Force-release the lock held by ${lockedByName}?`)) return;
      forceReleaseMutation.mutate({ module_test_id });
    },
    [forceReleaseMutation]
  );

  // ── Export ────────────────────────────────────────────────────────────────
  const handleExport = useCallback(
    async (format: "csv" | "pdf") => {
      const data = moduleDataQuery.data;
      if (!data) return;

      setExporting(true);
      try {
        const result      = await stepDetailsQuery.refetch();
        const stepDetails = result.data;

        if (format === "csv") exportModuleDashboardCSV(module_name, data, stepDetails);
        else                  exportModuleDashboardPDF(module_name, data, stepDetails);
      } catch (e: any) {
        setReleaseError(`Export failed: ${e?.message}`);
        setTimeout(() => setReleaseError(null), 5000);
      } finally {
        setExporting(false);
        setShowExport(false);
      }
    },
    [module_name, moduleDataQuery.data, stepDetailsQuery]
  );

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try { await moduleDataQuery.refetch(); } finally { setIsRefreshing(false); }
  }, [moduleDataQuery]);

  // ── Loading / error guards ────────────────────────────────────────────────
  if (moduleDataQuery.isLoading)
    return (
      <div className="flex-1 flex flex-col">
        <Topbar title={module_name} onBack={onBack} />
        <div className="flex items-center justify-center flex-1"><Spinner /></div>
      </div>
    );

  if (moduleDataQuery.isError)
    return (
      <div className="flex-1 flex flex-col">
        <Topbar title={module_name} onBack={onBack} />
        <div className="p-6">
          <div
            className="rounded-xl p-4 text-sm"
            style={{
              background: "color-mix(in srgb, var(--color-fail) 10%, transparent)",
              border:     "1px solid color-mix(in srgb, var(--color-fail) 30%, transparent)",
              color:      "var(--color-fail)",
            }}
          >
            Failed to load module:{" "}
            {moduleDataQuery.error instanceof Error
              ? moduleDataQuery.error.message
              : "Unknown error"}
          </div>
        </div>
      </div>
    );

  const isRefreshingQuery = moduleDataQuery.isFetching && !moduleDataQuery.isLoading;

  // ── Main render ───────────────────────────────────────────────────────────
  return (
    <div className="flex-1 flex flex-col">
      <ExportModal
        isOpen={showExport}
        onClose={() => setShowExport(false)}
        title="Export Module Results"
        subtitle={module_name}
        stats={exportStats}
        options={[
          {
            label:      exporting ? "Preparing…" : "CSV",
            icon:       exporting ? <Loader2 size={16} className="animate-spin" /> : <FileSpreadsheet size={16} />,
            color:      "bg-bg-card border border-(--border-color) text-t-primary",
            hoverColor: "hover:bg-bg-surface hover:border-(--color-brand)",
            onConfirm:  () => handleExport("csv"),
          },
          {
            label:      exporting ? "Preparing…" : "PDF",
            icon:       exporting ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />,
            color:      "bg-bg-card border border-(--border-color) text-t-primary",
            hoverColor: "hover:bg-bg-surface hover:border-(--color-brand)",
            onConfirm:  () => handleExport("pdf"),
          },
        ]}
      />

      <Topbar
        title={module_name}
        subtitle={`${module_tests.length} test${module_tests.length !== 1 ? "s" : ""} · ${globalStats.total} steps`}
        onBack={onBack}
        actions={
          <div className="flex items-center gap-2">
            <IconButton
              label="Refresh"
              onClick={handleRefresh}
              disabled={moduleDataQuery.isFetching}
              loading={isRefreshing}
            >
              <RefreshCw size={16} className={isRefreshingQuery ? "animate-spin" : ""} />
            </IconButton>
            {isAdmin && (
              <IconButton
                label="Export"
                onClick={() => setShowExport(true)}
                disabled={module_tests.length === 0}
              >
                <Upload size={16} />
              </IconButton>
            )}
          </div>
        }
      />

      {releaseError && (
        <div className="px-6 pt-4">
          <div
            className="rounded-xl p-3 text-sm flex items-center gap-2"
            style={{
              background: "color-mix(in srgb, var(--color-fail) 10%, transparent)",
              border:     "1px solid color-mix(in srgb, var(--color-fail) 30%, transparent)",
              color:      "var(--color-fail)",
            }}
          >
            <span className="font-semibold">Error:</span> {releaseError}
          </div>
        </div>
      )}

      <div className="p-6 flex flex-col gap-6 pb-24 md:pb-6">

        {/* ── Progress Summary ── */}
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold text-t-muted uppercase tracking-wide">
            Progress Summary
          </p>
          <div className="flex items-center gap-4 flex-wrap">
            <span
              className="inline-flex items-center gap-0.5 shrink-0"
              title={`${globalStats.pass} passed`}
              style={{ color: "var(--color-pass)" }}
            >
              <Check size={14} strokeWidth={2.5} />
              <span className="tabular-nums font-semibold text-[13px]">{globalStats.pass}</span>
            </span>

            <span
              className="inline-flex items-center gap-0.5 shrink-0"
              title={`${globalStats.fail} failed`}
              style={{ color: "var(--color-fail)" }}
            >
              <X size={14} strokeWidth={2.5} />
              <span className="tabular-nums font-semibold text-[13px]">{globalStats.fail}</span>
            </span>

            <span
              className="inline-flex items-center gap-0.5 shrink-0"
              title={`${globalStats.pending} pending`}
              style={{ color: "var(--color-pending)" }}
            >
              <Clock size={14} strokeWidth={2} />
              <span className="tabular-nums font-semibold text-[13px]">{globalStats.pending}</span>
            </span>

            <span
              className="inline-flex items-center gap-0.5 shrink-0"
              title={`${globalStats.total} total steps`}
              style={{ color: "var(--color-brand)" }}
            >
              <Layers size={14} strokeWidth={2} />
              <span className="tabular-nums font-semibold text-[13px]">{globalStats.total}</span>
            </span>

            {/* Divider — separates raw counts from derived ratio */}
            <span className="w-px h-4 bg-(--border-color) shrink-0" />

            <span
              className="inline-flex items-center gap-0.5 shrink-0"
              title={`${globalStats.passRate}% pass rate`}
              style={{
                color: globalStats.passRate === 100 ? "var(--color-pass)"
                     : globalStats.passRate === 0   ? "var(--color-fail)"
                     :                                "var(--color-brand)",
              }}
            >
              <Percent size={14} strokeWidth={2.5} />
              <span className="tabular-nums font-semibold text-[13px]">{globalStats.passRate}</span>
            </span>
          </div>
        </div>

        {/* ── Chart ── */}
        {module_tests.length > 0 && (
          <div className="card flex flex-col gap-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <p className="text-sm font-semibold text-t-primary">Step Results by Test</p>
              <div className="flex items-center gap-1 bg-bg-surface rounded-lg p-1 border border-(--border-color)">
                {CHART_TYPES.map(({ type, label }) => (
                  <button
                    key={type}
                    onClick={() => setChartType(type)}
                    className="px-3 py-1 text-xs font-semibold rounded-md transition-all"
                    style={
                      chartType === type
                        ? { background: "var(--color-brand)", color: "var(--text-on-brand)" }
                        : { color: "var(--text-muted)" }
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <FadeWrapper animKey={chartType}>
              {chartType === "bar"   && <RBarChart   key="bar-chart"   data={chartData} ct={ct} />}
              {chartType === "area"  && <RAreaChart  key="area-chart"  data={chartData} ct={ct} />}
              {chartType === "line"  && <RLineChart  key="line-chart"  data={chartData} ct={ct} />}
              {chartType === "pie"   && <RPieChart   key="pie-chart"   data={chartData} ct={ct} />}
              {chartType === "radar" && <RRadarChart key="radar-chart" data={chartData} ct={ct} />}
            </FadeWrapper>
          </div>
        )}

        {/* ── Test cards ── */}
        <div className="flex flex-col gap-3">
          {module_tests.length === 0 && (
            <div className="text-center text-t-muted py-12">
              No tests assigned to this module yet.
            </div>
          )}
          {module_tests.map((mt, idx) => {
            const lock        = locks[mt.id];
            const isMyLock    = !!lock && lock.user_id === user?.id;
            const isOtherLock = !!lock && !isMyLock;
            const isCompleted = !mt.is_visible;
            const activeRev   = mt.test?.serial_no ? revisions[mt.test.serial_no] ?? null : null;
            return (
              <StaggerRow key={mt.id} index={idx}>
                <TestCard
                  mt={mt}
                  lock={lock}
                  isMyLock={isMyLock}
                  isOtherLock={isOtherLock}
                  isCompleted={isCompleted}
                  activeRev={activeRev}
                  isAdmin={isAdmin}
                  onExecute={(id) => onExecute(id, mt.is_visible)}
                  onViewReport={onViewReport}
                  onForceRelease={handleForceRelease}
                />
              </StaggerRow>
            );
          })}
        </div>

      </div>
    </div>
  );
};

export default ModuleDashboard;