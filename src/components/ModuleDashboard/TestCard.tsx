// src/components/ModuleDashboard/TestCard.tsx
import React, { useState } from "react";
import {
  Lock,
  Unlock,
  Play,
  Eye,
  ChevronRight,
  RotateCcw,
  Check,
  X,
  Clock,
  Layers,
  Loader2,
} from "lucide-react";
import { useCountUp } from "../../hooks/useCountUp";
import type { ActiveRevision, LockRow, ModuleTestRow } from "../../lib/hooks";

// ─── Rounding helper: guarantees pass+fail+pending = 100 ─────────────────────
function distributePercentages(pass: number, fail: number, pending: number, total: number) {
  if (total === 0) return { passRate: 0, failPct: 0, pendingPct: 0 };

  const raw = [
    { key: "pass"    as const, val: (pass    / total) * 100 },
    { key: "fail"    as const, val: (fail    / total) * 100 },
    { key: "pending" as const, val: (pending / total) * 100 },
  ];

  const floored = raw.map((r) => ({ ...r, floor: Math.floor(r.val), rem: r.val - Math.floor(r.val) }));
  let passRate   = floored[0].floor;
  let failPct    = floored[1].floor;
  let pendingPct = floored[2].floor;

  const toDistribute = 100 - (passRate + failPct + pendingPct);
  floored.sort((a, b) => b.rem - a.rem);

  for (let i = 0; i < toDistribute; i++) {
    if (floored[i].key === "pass")    passRate++;
    else if (floored[i].key === "fail") failPct++;
    else                              pendingPct++;
  }

  return { passRate, failPct, pendingPct };
}

// ─── SpringBar ────────────────────────────────────────────────────────────────
interface BarProps {
  passRate:   number;
  failPct:    number;
  pendingPct: number;
  total:      number;
}

const SpringBar: React.FC<BarProps> = ({ passRate, failPct, pendingPct, total }) => {
  if (total === 0) {
    return (
      <div
        className="h-1.5 w-full rounded-full"
        style={{ background: "var(--bg-surface)" }}
      />
    );
  }
  return (
    <div
      className="h-1.5 w-full rounded-full overflow-hidden flex"
      style={{ background: "var(--bg-surface)" }}
    >
      {passRate > 0 && (
        <div className="h-full" style={{ width: `${passRate}%`, background: "var(--color-pass)", transition: "width 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)" }} />
      )}
      {failPct > 0 && (
        <div className="h-full" style={{ width: `${failPct}%`, background: "var(--color-fail)", transition: "width 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)" }} />
      )}
      {pendingPct > 0 && (
        <div className="h-full" style={{ width: `${pendingPct}%`, background: "var(--color-pending)", transition: "width 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)" }} />
      )}
    </div>
  );
};

// ─── StatPill ────────────────────────────────────────────────────────────────
interface StatPillProps {
  icon:  React.ReactNode;
  count: number;
  color: string;
  title: string;
}

const StatPill: React.FC<StatPillProps> = ({ icon, count, color, title }) => (
  <span
    className="inline-flex items-center gap-1 shrink-0"
    title={title}
    aria-label={`${title}: ${count}`}
  >
    <span className="flex items-center leading-none" aria-hidden="true">
      {icon}
    </span>
    <span className="tabular-nums font-semibold leading-none text-xs" style={{ color }}>
      {count > 9999 ? "9999+" : count}
    </span>
  </span>
);

// ─── Per-card error boundary ──────────────────────────────────────────────────
class CardErrorBoundary extends React.Component<
  { children: React.ReactNode; name: string },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("TestCard render failure:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="card flex flex-col items-center justify-center gap-2 text-center min-h-[120px]"
          style={{ borderColor: "color-mix(in srgb, var(--color-fail) 30%, transparent)" }}
        >
          <span className="text-sm font-semibold text-t-muted truncate max-w-full px-2">
            {this.props.name}
          </span>
          <span className="text-xs text-t-muted opacity-60">
            Failed to render — refresh to retry
          </span>
        </div>
      );
    }
    return this.props.children;
  }
}

// ─── TestCardInner ────────────────────────────────────────────────────────────
interface TestCardProps {
  mt:             ModuleTestRow;
  lock?:          LockRow;
  isMyLock:       boolean;
  isOtherLock:    boolean;
  isCompleted:    boolean;
  activeRev:      ActiveRevision | null;
  isAdmin:        boolean;
  onExecute:      (id: string) => void;
  onViewReport:   (id: string) => void;
  onForceRelease: (id: string, name: string) => void;
}

const TestCardInner: React.FC<TestCardProps> = ({
  mt, lock, isMyLock, isOtherLock, isCompleted,
  activeRev, isAdmin,
  onExecute, onViewReport, onForceRelease,
}) => {
  const { pass, fail, pending, total } = mt;
  const [isExecuting, setIsExecuting] = useState(false);
  const [isViewing, setIsViewing] = useState(false);
  const [isReleasing, setIsReleasing] = useState(false);

  const { passRate, failPct, pendingPct } = distributePercentages(pass, fail, pending, total);

  const displayPass    = useCountUp(pass,     400);
  const displayFail    = useCountUp(fail,     400);
  const displayPending = useCountUp(pending,  400);
  const displayTotal   = useCountUp(total,    400);
  const displayRate    = useCountUp(passRate, 400);

  const passLabelColor =
    total === 0      ? "var(--text-muted)" :
    passRate === 100 ? "var(--color-pass)" :
    failPct  === 100 ? "var(--color-fail)" :
                       "var(--text-muted)";

  const cardStyle: React.CSSProperties = isMyLock
    ? {
        border:     "1.5px solid rgba(var(--neon-cyan), 0.55)",
        background: "linear-gradient(135deg, rgba(var(--neon-cyan), 0.07) 0%, transparent 60%)",
        animation:  "neonPulse 2.6s ease-in-out infinite",
      }
    : isOtherLock
    ? {
        border:     "1.5px solid rgba(var(--neon-amber), 0.55)",
        background: "linear-gradient(135deg, rgba(var(--neon-amber), 0.07) 0%, transparent 60%)",
        animation:  "amberPulse 2.6s ease-in-out infinite",
      }
    : isCompleted
    ? {
        border:     "1.5px solid rgba(var(--neon-green), 0.55)",
        background: "linear-gradient(135deg, rgba(var(--neon-green), 0.07) 0%, transparent 60%)",
        animation:  "greenPulse 2.6s ease-in-out infinite",
      }
    : {};

  return (
    <div
      className="card flex flex-col gap-3 relative transition-all duration-200"
      style={cardStyle}
    >
      {/* My-lock banner */}
      {isMyLock && lock && (
        <div className="flex items-center gap-1.5 self-start px-2.5 py-1 rounded-lg w-fit text-xs font-semibold text-[var(--color-my-lock)] border border-[color-mix(in_srgb,var(--color-my-lock)_40%,transparent)] bg-[color-mix(in_srgb,var(--color-my-lock)_10%,transparent)]">
          <Lock size={11} color="var(--color-my-lock)" />
          <span>Locked by me</span>
          <span className="opacity-50">·</span>
          <span className="opacity-70">
            {new Date(lock.locked_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
        </div>
      )}

      {/* Other-lock banner */}
      {isOtherLock && lock && (
        <div className="flex items-center gap-1.5 self-start px-2.5 py-1 rounded-lg w-fit text-xs font-semibold text-[var(--color-other-lock)] border border-[color-mix(in_srgb,var(--color-other-lock)_40%,transparent)] bg-[color-mix(in_srgb,var(--color-other-lock)_10%,transparent)]">
          <Lock size={11} color="var(--color-pending)" />
          <span>In use by {lock.locked_by_name}</span>
          <span className="opacity-50">·</span>
          <span className="opacity-70">
            {new Date(lock.locked_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
          {isAdmin && (
            <>
              <span className="opacity-65 mx-0.5">|</span>
              <button
                type="button"
                onClick={async (e) => {
                  e.stopPropagation();
                  if (isReleasing) return;
                  setIsReleasing(true);
                  try { await onForceRelease(mt.id, lock.locked_by_name); } finally { setIsReleasing(false); }
                }}
                disabled={isReleasing}
                className="flex items-center gap-1 text-[11px] font-bold rounded-md px-1.5 py-0.5 transition-colors text-[var(--color-fail)] bg-[color-mix(in_srgb,var(--color-fail)_10%,transparent)] border border-[color-mix(in_srgb,var(--color-fail)_30%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-fail)]/50 focus-visible:ring-offset-1 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isReleasing ? <Loader2 size={10} className="animate-spin" /> : <Unlock size={10} color="var(--color-fail)" />}
                {isReleasing ? "Releasing…" : "Release"}
              </button>
            </>
          )}
        </div>
      )}

      {/* ── Header row: meta + buttons ── */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <span
            className="font-mono text-xs font-bold shrink-0"
            style={{ color: isMyLock ? "var(--color-my-lock)" : "var(--color-brand)" }}
          >
            {mt.test?.serial_no}
          </span>

          {activeRev && (
            <span
              className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0"
              style={{
                color:      "var(--color-warn)",
                background: "color-mix(in srgb, var(--color-warn) 10%, transparent)",
                border:     "1px solid color-mix(in srgb, var(--color-warn) 35%, transparent)",
              }}
            >
              {activeRev.revision}
            </span>
          )}

          {isCompleted && (
            <span
              className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0"
              style={{
                color:      "var(--color-pass)",
                background: "color-mix(in srgb, var(--color-pass) 10%, transparent)",
                border:     "1px solid color-mix(in srgb, var(--color-pass) 35%, transparent)",
              }}
            >
              completed
            </span>
          )}
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={async () => {
              if (isViewing) return;
              setIsViewing(true);
              try { await onViewReport(mt.id); } finally { setIsViewing(false); }
            }}
            disabled={isOtherLock || isViewing}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors bg-bg-card hover:bg-bg-surface border border-(--border-color) text-t-secondary hover:text-t-primary disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-c-brand/50 focus-visible:ring-offset-1"
          >
            {isViewing ? <Loader2 size={12} className="animate-spin" /> : <ChevronRight size={12} color="var(--text-secondary)" />}
            {isViewing ? "Loading…" : "Report"}
          </button>

          {isCompleted ? (
            <button
              type="button"
              onClick={async () => {
                if (isExecuting) return;
                setIsExecuting(true);
                try { await onExecute(mt.id); } finally { setIsExecuting(false); }
              }}
              disabled={isExecuting}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors bg-c-brand hover:bg-c-brand-hover text-(--bg-surface) disabled:opacity-40 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-c-brand/50 focus-visible:ring-offset-1"
            >
              {isExecuting ? <Loader2 size={12} className="animate-spin" /> : <Eye size={12} color="var(--bg-surface)" />}
              {isExecuting ? "Loading…" : "View"}
            </button>
          ) : isMyLock ? (
            <button
              type="button"
              onClick={async () => {
                if (isExecuting) return;
                setIsExecuting(true);
                try { await onExecute(mt.id); } finally { setIsExecuting(false); }
              }}
              disabled={isExecuting}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all text-black disabled:opacity-40 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-my-lock)]/50 focus-visible:ring-offset-1"
              style={{
                background: "var(--color-my-lock)",
                boxShadow:  "0 0 14px 3px rgba(var(--neon-cyan), 0.40)",
              }}
              onMouseEnter={(e) => { e.currentTarget.style.boxShadow = "0 0 20px 5px rgba(var(--neon-cyan), 0.55)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.boxShadow = "0 0 14px 3px rgba(var(--neon-cyan), 0.40)"; }}
            >
              {isExecuting ? <Loader2 size={12} className="animate-spin text-black" /> : <RotateCcw size={12} color="#000000" />}
              {isExecuting ? "Loading…" : "Resume"}
            </button>
          ) : (
            <button
              type="button"
              onClick={async () => {
                if (isExecuting) return;
                setIsExecuting(true);
                try { await onExecute(mt.id); } finally { setIsExecuting(false); }
              }}
              disabled={isOtherLock || isExecuting}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors bg-c-brand hover:bg-c-brand-hover text-(--bg-surface) disabled:opacity-30 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-c-brand/50 focus-visible:ring-offset-1"
            >
              {isExecuting ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} color="var(--bg-surface)" />}
              {isExecuting ? "Loading…" : "Execute"}
            </button>
          )}
        </div>
      </div>

      {/* ── Test name: dedicated full-width line, never truncated by siblings ── */}
      <h3 className="font-semibold text-t-primary text-sm truncate leading-tight">
        {mt.test?.name ?? mt.tests_name ?? "Unnamed Test"}
      </h3>

      {/* Stat row + percentage inline, right-aligned */}
      <div className="flex items-center gap-3 flex-wrap justify-between">
        <span className="flex items-center gap-3 flex-wrap">
          <StatPill icon={<Check   size={14} strokeWidth={2.5} color="var(--color-pass)"    />} count={displayPass}    color="var(--color-pass)"    title={`${displayPass} passed`}       />
          <StatPill icon={<X       size={14} strokeWidth={2.5} color="var(--color-fail)"    />} count={displayFail}    color="var(--color-fail)"    title={`${displayFail} failed`}        />
          <StatPill icon={<Clock   size={14} strokeWidth={2}   color="var(--color-pending)" />} count={displayPending} color="var(--color-pending)" title={`${displayPending} pending`}    />
          <StatPill icon={<Layers  size={14} strokeWidth={2}   color="var(--color-brand)"   />} count={displayTotal}   color="var(--color-brand)"   title={`${displayTotal} total steps`}  />
        </span>

        <span
          className="text-xs font-bold tabular-nums shrink-0 w-8 text-right"
          style={{ color: passLabelColor }}
          aria-label={`Pass rate ${displayRate}%`}
        >
          {total > 0 ? `${displayRate}%` : "—"}
        </span>
      </div>

      {/* Full-width progress bar */}
      <SpringBar
        passRate={passRate}
        failPct={failPct}
        pendingPct={pendingPct}
        total={total}
      />
    </div>
  );
};

const TestCard: React.FC<TestCardProps> = (props) => (
  <CardErrorBoundary name={props.mt.test?.name ?? props.mt.tests_name ?? "Test"}>
    <TestCardInner {...props} />
  </CardErrorBoundary>
);

export default TestCard;
