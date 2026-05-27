// src/components/ModuleDashboard/TestCard.tsx
import React from "react";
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
} from "lucide-react";
import { useCountUp } from "../../hooks/useCountUp";
import type { ActiveRevision, LockRow, ModuleTestRow } from "../../lib/hooks";

// ─── Shimmer style (injected once) ───────────────────────────────────────────
const CARD_STYLE = `
@keyframes neonPulse {
  0%,100% { box-shadow: 0 0 0 1.5px rgba(var(--neon-cyan),0.45), 0 0 12px 2px rgba(var(--neon-cyan),0.18); }
  50%      { box-shadow: 0 0 0 1.5px rgba(var(--neon-cyan),0.45), 0 0 22px 6px rgba(var(--neon-cyan),0.32); }
}
@keyframes amberPulse {
  0%,100% { box-shadow: 0 0 0 1.5px rgba(var(--neon-amber),0.45), 0 0 12px 2px rgba(var(--neon-amber),0.18); }
  50%      { box-shadow: 0 0 0 1.5px rgba(var(--neon-amber),0.45), 0 0 22px 6px rgba(var(--neon-amber),0.32); }
}
@keyframes greenPulse {
  0%,100% { box-shadow: 0 0 0 1.5px rgba(var(--neon-green),0.45), 0 0 12px 2px rgba(var(--neon-green),0.18); }
  50%      { box-shadow: 0 0 0 1.5px rgba(var(--neon-green),0.45), 0 0 22px 6px rgba(var(--neon-green),0.32); }
}
`;

let styleInjected = false;
function injectStyle() {
  if (styleInjected) return;
  styleInjected = true;
  const el = document.createElement("style");
  el.textContent = CARD_STYLE;
  document.head.appendChild(el);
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
        <div className="h-full" style={{ width: `${pendingPct}%`, background: "var(--color-pend)", opacity: 0.3, transition: "width 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)" }} />
      )}
    </div>
  );
};

// ─── StatPill — inline icon + number, matches ModuleCard exactly ──────────────
interface StatPillProps {
  icon:  React.ReactNode;
  count: number;
  color: string;
  title: string;
}

const StatPill: React.FC<StatPillProps> = ({ icon, count, color, title }) => (
  <span
    className="inline-flex items-center gap-0.5 shrink-0"
    title={title}
    style={{ color }}
  >
    <span className="flex items-center leading-none">{icon}</span>
    <span className="tabular-nums font-semibold leading-none text-[11px]">
      {count > 9999 ? "9999+" : count}
    </span>
  </span>
);

// ─── ProgressBar — bar + % inline, no separate label row ─────────────────────
// Mirrors ModuleCard's SegmentedBar layout: single flex row, bar takes flex-1,
// % pinned to the right. "Progress" label dropped — the bar is self-evident.
interface ProgressBarProps {
  passRate:    number;
  failPct:     number;
  pendingPct:  number;
  displayRate: number;
  total:       number;
}

const ProgressBar: React.FC<ProgressBarProps> = ({
  passRate, failPct, pendingPct, displayRate, total,
}) => {
  const rateLabelColor =
    passRate === 100 ? "var(--color-pass)" :
    failPct  === 100 ? "var(--color-fail)" :
    "var(--text-muted)";

  return (
    <div className="flex items-center gap-1.5">
      <div className="flex-1">
        <SpringBar
          passRate={passRate}
          failPct={failPct}
          pendingPct={pendingPct}
          total={total}
        />
      </div>
      {/* % anchored inline — same position as ModuleCard's SegmentedBar */}
      <span
        className="text-[10px] font-bold tabular-nums shrink-0 w-7 text-right"
        style={{ color: rateLabelColor }}
      >
        {total > 0 ? `${displayRate}%` : "—"}
      </span>
    </div>
  );
};

// ─── Per-card error boundary ──────────────────────────────────────────────────
class CardErrorBoundary extends React.Component<
  { children: React.ReactNode; name: string },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="card flex flex-col items-center justify-center gap-2 text-center min-h-[120px]"
          style={{ borderColor: "color-mix(in srgb, var(--color-fail) 30%, transparent)" }}
        >
          <span className="text-xs font-semibold text-t-muted truncate max-w-full px-2">
            {this.props.name}
          </span>
          <span className="text-[11px] text-t-muted opacity-60">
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
  injectStyle();

  const { pass, fail, pending, total } = mt;

  const passRate   = total > 0 ? Math.round((pass / total) * 100) : 0;
  const failPct    = total > 0 ? Math.round((fail / total) * 100) : 0;
  const pendingPct = Math.max(0, 100 - passRate - failPct);

  const displayPass    = useCountUp(pass,     400);
  const displayFail    = useCountUp(fail,     400);
  const displayPending = useCountUp(pending,  400);
  const displayTotal   = useCountUp(total,    400);
  const displayRate    = useCountUp(passRate, 400);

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
          <Lock size={11} className="text-[var(--color-my-lock)]" />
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
          <Lock size={11} />
          <span>In use by {lock.locked_by_name}</span>
          <span className="opacity-50">·</span>
          <span className="opacity-70">
            {new Date(lock.locked_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
          {isAdmin && (
            <>
              <span className="opacity-65 mx-0.5">|</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onForceRelease(mt.id, lock.locked_by_name);
                }}
                className="flex items-center gap-1 text-[11px] font-bold rounded-md px-1.5 py-0.5 transition-colors text-[var(--color-fail)] bg-[color-mix(in_srgb,var(--color-fail)_10%,transparent)] border border-[color-mix(in_srgb,var(--color-fail)_30%,transparent)]"
              >
                <Unlock size={10} />
                Release
              </button>
            </>
          )}
        </div>
      )}

      {/* Header row */}
      <div className="flex items-start justify-between gap-2">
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

          <h3 className="font-semibold text-t-primary text-sm truncate">
            {mt.test?.name ?? mt.tests_name ?? "Unnamed Test"}
          </h3>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => onViewReport(mt.id)}
            disabled={isOtherLock}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors bg-bg-card hover:bg-bg-surface border border-(--border-color) text-t-secondary hover:text-t-primary disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <ChevronRight size={12} />
            Report
          </button>

          {isCompleted ? (
            <button
              onClick={() => onExecute(mt.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors bg-c-brand hover:bg-c-brand-hover text-(--bg-surface)"
            >
              <Eye size={12} />
              View
            </button>
          ) : isMyLock ? (
            <button
              onClick={() => onExecute(mt.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all text-black"
              style={{
                background: "var(--color-my-lock)",
                boxShadow:  "0 0 14px 3px rgba(var(--neon-cyan), 0.40)",
              }}
              onMouseEnter={(e) => { e.currentTarget.style.boxShadow = "0 0 20px 5px rgba(var(--neon-cyan), 0.55)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.boxShadow = "0 0 14px 3px rgba(var(--neon-cyan), 0.40)"; }}
            >
              <RotateCcw size={12} />
              Resume
            </button>
          ) : (
            <button
              onClick={() => onExecute(mt.id)}
              disabled={isOtherLock}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors bg-c-brand hover:bg-c-brand-hover text-(--bg-surface) disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <Play size={12} />
              Execute
            </button>
          )}
        </div>
      </div>

      {/* Stat row — icon beside its number, coloured */}
      <div className="flex items-center gap-3.5">
        <StatPill icon={<Check   size={12} strokeWidth={2.5} />} count={displayPass}    color="var(--color-pass)"    title={`${displayPass} passed`}       />
        <StatPill icon={<X       size={12} strokeWidth={2.5} />} count={displayFail}    color="var(--color-fail)"    title={`${displayFail} failed`}        />
        <StatPill icon={<Clock   size={12} strokeWidth={2}   />} count={displayPending} color="var(--color-pending)" title={`${displayPending} pending`}    />
        <StatPill icon={<Layers  size={12} strokeWidth={2}   />} count={displayTotal}   color="var(--color-brand)"   title={`${displayTotal} total steps`}  />
      </div>

      {/* Progress — bar + % on one row, no separate label row */}
      <ProgressBar
        passRate={passRate}
        failPct={failPct}
        pendingPct={pendingPct}
        displayRate={displayRate}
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
