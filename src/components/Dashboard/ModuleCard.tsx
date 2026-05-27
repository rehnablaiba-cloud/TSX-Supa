// src/components/Dashboard/ModuleCard.tsx
import React from "react";
import { Lock, FlaskConical, Check, X, Clock, Layers } from "lucide-react";
import type { DashboardModuleSummary } from "../../lib/hooks";

interface ModuleCardProps {
  module:         DashboardModuleSummary;
  myLockCount:    number;
  otherLockCount: number;
  cardStyle?:     React.CSSProperties;
  onClick:        () => void;
}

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

  const toDistribute = 100 - (passRate + failPct + pendingPct); // 0, 1 or 2
  floored.sort((a, b) => b.rem - a.rem);

  for (let i = 0; i < toDistribute; i++) {
    if (floored[i].key === "pass")    passRate++;
    else if (floored[i].key === "fail") failPct++;
    else                              pendingPct++;
  }

  return { passRate, failPct, pendingPct };
}

// ─── Segmented bar ────────────────────────────────────────────────────────────
interface SegmentedBarProps {
  passRate:       number;
  failPct:        number;
  pendingPct:     number;
  passLabelColor: string;
  total:          number;
  pass:           number;
  fail:           number;
  pending:        number;
}

const SegmentedBar: React.FC<SegmentedBarProps> = ({
  passRate, failPct, pendingPct, passLabelColor, total, pass, fail, pending,
}) => (
  <div className="flex items-center gap-2">
    {/* Screen-reader summary — pure colour bars are invisible to AT */}
    <span className="sr-only">
      {total === 0
        ? "No steps recorded."
        : `${pass} passed, ${fail} failed, ${pending} pending. Pass rate ${passRate}%.`}
    </span>

    {/* 6 px tall track, no inset shadow that eats the fill */}
    <div
      className="flex-1 h-1.5 rounded-full overflow-hidden flex"
      style={{ backgroundColor: "var(--border-color)" }}
    >
      {([
        { pct: passRate,   color: "var(--color-pass)"    },
        { pct: failPct,    color: "var(--color-fail)"    },
        { pct: pendingPct, color: "var(--color-pending)" },
      ]).map((seg, i) =>
        seg.pct > 0 ? (
          <div
            key={i}
            style={{
              width:      `${seg.pct}%`,
              background: seg.color,
              height:     "100%",
              transition: "width 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)",
            }}
          />
        ) : null
      )}
    </div>

    <span
      className="text-xs font-bold tabular-nums shrink-0 w-8 text-right"
      style={{ color: passLabelColor }}
    >
      {total === 0 ? "—" : `${passRate}%`}
    </span>
  </div>
);

// ─── StatPill ────────────────────────────────────────────────────────────────
interface StatPillProps {
  icon:    React.ReactNode;
  count:   number;
  color:   string;
  title:   string;
  small?:  boolean;
}

const StatPill: React.FC<StatPillProps> = ({ icon, count, color, title, small = false }) => (
  <span
    className="inline-flex items-center gap-1 shrink-0"
    title={title}
    aria-label={`${title}: ${count}`}
  >
    {/* Decorative icon hidden from AT; label is on the parent */}
    <span className="flex items-center leading-none" aria-hidden="true">
      {icon}
    </span>
    <span
      className="tabular-nums font-semibold leading-none"
      style={{ fontSize: small ? "12px" : "14px" }}
    >
      {count > 9999 ? "9999+" : count}
    </span>
  </span>
);

// ─── Per-card error boundary ──────────────────────────────────────────────────
interface CardEBProps  { children: React.ReactNode; name: string; }
interface CardEBState  { hasError: boolean; }

class CardErrorBoundary extends React.Component<CardEBProps, CardEBState> {
  state: CardEBState = { hasError: false };

  static getDerivedStateFromError(): CardEBState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    // TODO: pipe this to your monitoring service (Sentry, Datadog, etc.)
    console.error("ModuleCard render failure:", error, errorInfo);
  }

  render() {
    if (this.state.hasError)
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
    return this.props.children;
  }
}

// ─── Inner card ───────────────────────────────────────────────────────────────
const ModuleCardInner: React.FC<ModuleCardProps> = ({
  module, myLockCount, otherLockCount, cardStyle, onClick,
}) => {
  const { pass, fail, pending, total, test_count } = module;

  const { passRate, failPct, pendingPct } = distributePercentages(pass, fail, pending, total);

  const passLabelColor =
    total === 0      ? "var(--text-muted)" :
    passRate === 100 ? "var(--color-pass)" :
    failPct  === 100 ? "var(--color-fail)" :
                       "var(--text-primary)";

  return (
    <button
      type="button"
      onClick={onClick}
      className="card p-3 text-left hover:border-c-brand/50 hover:shadow-xl
        transition-[box-shadow,border-color,transform] duration-300 cursor-pointer group
        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-c-brand/50
        focus-visible:ring-offset-1"
      style={cardStyle}
    >
      {/* ── Header ──
          Flattened to spans so a <button> contains only phrasing-like content.
          Using display utilities (block/flex) keeps the layout identical. */}
      <span className="flex items-start gap-2 mb-2.5 w-full">
        <span
          className="w-2 h-2 rounded-full mt-1.5 shrink-0"
          style={{ backgroundColor: "var(--color-brand)" }}
        />
        <span className="flex-1 min-w-0 block">
          <span className="text-sm font-semibold text-t-primary group-hover:text-c-brand
            transition-colors truncate leading-tight block">
            {module.name}
          </span>
          {module.description && (
            <span className="text-xs text-t-muted mt-0.5 truncate block">
              {module.description}
            </span>
          )}
        </span>

        {/* Lock + test count — compact inline pills, can wrap if space is tight */}
        <span className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
          {myLockCount > 0 && (
            <StatPill
              icon={<Lock size={12} strokeWidth={2.5} />}
              count={myLockCount}
              color="var(--color-my-lock)"
              title={`${myLockCount} locked by you`}
              small
            />
          )}
          {otherLockCount > 0 && (
            <StatPill
              icon={<Lock size={12} strokeWidth={2.5} />}
              count={otherLockCount}
              color="var(--color-pending)"
              title={`${otherLockCount} locked by others`}
              small
            />
          )}
          <StatPill
            icon={<FlaskConical size={12} strokeWidth={2} />}
            count={test_count}
            color="var(--color-brand)"
            title={`${test_count} ${test_count === 1 ? "Test" : "Tests"}`}
            small
          />
        </span>
      </span>

      {/* ── Step stats ──
          Added flex-wrap and reduced gap so 4-digit counts don't overflow the card */}
      <span className="flex items-center gap-3 flex-wrap mb-3 block">
        <StatPill
          icon={<Check size={14} strokeWidth={2.5} />}
          count={pass}
          color="var(--color-pass)"
          title={`${pass} passed`}
        />
        <StatPill
          icon={<X size={14} strokeWidth={2.5} />}
          count={fail}
          color="var(--color-fail)"
          title={`${fail} failed`}
        />
        <StatPill
          icon={<Clock size={14} strokeWidth={2} />}
          count={pending}
          color="var(--color-pending)"
          title={`${pending} pending`}
        />
        <StatPill
          icon={<Layers size={14} strokeWidth={2} />}
          count={total}
          color="var(--color-brand)"
          title={`${total} total steps`}
        />
      </span>

      {/* ── Progress bar ── */}
      <span className="block">
        <SegmentedBar
          passRate={passRate}
          failPct={failPct}
          pendingPct={pendingPct}
          passLabelColor={passLabelColor}
          total={total}
          pass={pass}
          fail={fail}
          pending={pending}
        />
      </span>
    </button>
  );
};

const ModuleCard: React.FC<ModuleCardProps> = (props) => (
  <CardErrorBoundary name={props.module.name}>
    <ModuleCardInner {...props} />
  </CardErrorBoundary>
);

export default ModuleCard;
