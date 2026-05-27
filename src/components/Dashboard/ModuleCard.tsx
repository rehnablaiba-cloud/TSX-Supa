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

// ─── Segmented bar ────────────────────────────────────────────────────────────
interface SegmentedBarProps {
  passRate:       number;
  failPct:        number;
  pendingPct:     number;
  passLabelColor: string;
}

const SegmentedBar: React.FC<SegmentedBarProps> = ({
  passRate, failPct, pendingPct, passLabelColor,
}) => (
  <div className="flex items-center gap-1.5">
    <div
      className="flex-1 h-[3px] rounded-full overflow-hidden flex gap-px"
      style={{
        background: "color-mix(in srgb, var(--border-color) 60%, transparent)",
        boxShadow:  "inset 0 0 0 1px var(--border-color)",
      }}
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
      className="text-[10px] font-bold tabular-nums shrink-0 w-7 text-right"
      style={{ color: passLabelColor }}
    >
      {passRate > 0 ? `${passRate}%` : "—"}
    </span>
  </div>
);

// ─── StatPill — inline icon + number, no superscript ─────────────────────────
// Replaces the old IconBadge. Icon and count sit side-by-side so the eye
// reads them as a single unit without any spatial hunting.
interface StatPillProps {
  icon:    React.ReactNode;
  count:   number;
  color:   string;
  title:   string;
  small?:  boolean;           // compact variant used in the header row
}

const StatPill: React.FC<StatPillProps> = ({ icon, count, color, title, small = false }) => (
  <span
    className="inline-flex items-center gap-0.5 shrink-0"
    title={title}
    style={{ color }}
  >
    {/* Icon — inherits color from parent */}
    <span className="flex items-center leading-none">
      {icon}
    </span>
    {/* Count — same colour, no floating bubble */}
    <span
      className="tabular-nums font-semibold leading-none"
      style={{ fontSize: small ? "10px" : "11px" }}
    >
      {count > 9999 ? "9999+" : count}
    </span>
  </span>
);

// ─── Per-card error boundary ──────────────────────────────────────────────────
interface CardEBProps { children: React.ReactNode; name: string; }
interface CardEBState { hasError: boolean; }

class CardErrorBoundary extends React.Component {
  declare props: CardEBProps;
  state: CardEBState = { hasError: false };
  static getDerivedStateFromError(): CardEBState { return { hasError: true }; }
  render() {
    if (this.state.hasError)
      return (
        <div
          className="card flex flex-col items-center justify-center gap-2 text-center min-h-[120px]"
          style={{ borderColor: "color-mix(in srgb, var(--color-fail) 30%, transparent)" }}
        >
          <span className="text-xs font-semibold text-t-muted truncate max-w-full px-2">
            {(this.props as CardEBProps).name}
          </span>
          <span className="text-[11px] text-t-muted opacity-60">
            Failed to render — refresh to retry
          </span>
        </div>
      );
    return (this.props as CardEBProps).children;
  }
}

// ─── Inner card ───────────────────────────────────────────────────────────────
const ModuleCardInner: React.FC<ModuleCardProps> = ({
  module, myLockCount, otherLockCount, cardStyle, onClick,
}) => {
  const { pass, fail, pending, total, test_count } = module;

  const passRate   = total > 0 ? Math.round((pass    / total) * 100) : 0;
  const failPct    = total > 0 ? Math.round((fail    / total) * 100) : 0;
  const pendingPct = total > 0 ? Math.round((pending / total) * 100) : 0;

  const passLabelColor =
    total === 0      ? "var(--text-muted)" :
    passRate === 100 ? "var(--color-pass)" :
    failPct  === 100 ? "var(--color-fail)" :
                       "var(--text-primary)";

  return (
    <button
      onClick={onClick}
      className="card p-3 text-left hover:border-c-brand/50 hover:shadow-xl
        transition-all duration-300 cursor-pointer group"
      style={cardStyle}
    >
      {/* ── Header: name / description / lock + test count ── */}
      <div className="flex items-start gap-2 mb-2.5">
        <span
          className="w-2 h-2 rounded-full mt-1.5 shrink-0"
          style={{ backgroundColor: "var(--color-brand)" }}
        />
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-semibold text-t-primary group-hover:text-c-brand
            transition-colors truncate leading-tight">
            {module.name}
          </h3>
          {module.description && (
            <p className="text-[11px] text-t-muted mt-0.5 truncate">{module.description}</p>
          )}
        </div>

        {/* Lock + test count — compact inline pills */}
        <div className="flex items-center gap-2 shrink-0">
          {myLockCount > 0 && (
            <StatPill
              icon={<Lock size={10} strokeWidth={2.5} />}
              count={myLockCount}
              color="var(--color-my-lock)"
              title={`${myLockCount} locked by you`}
              small
            />
          )}
          {otherLockCount > 0 && (
            <StatPill
              icon={<Lock size={10} strokeWidth={2.5} />}
              count={otherLockCount}
              color="var(--color-pending)"
              title={`${otherLockCount} locked by others`}
              small
            />
          )}
          <StatPill
            icon={<FlaskConical size={10} strokeWidth={2} />}
            count={test_count}
            color="var(--color-brand)"
            title={`${test_count} ${test_count === 1 ? "Test" : "Tests"}`}
            small
          />
        </div>
      </div>

      {/* ── Step stats — icon beside its number, coloured ── */}
      {/* Each pair is one visual token: no superscript, no spatial gap to bridge */}
      <div className="flex items-center gap-3.5 mb-3">
        <StatPill
          icon={<Check size={12} strokeWidth={2.5} />}
          count={pass}
          color="var(--color-pass)"
          title={`${pass} passed`}
        />
        <StatPill
          icon={<X size={12} strokeWidth={2.5} />}
          count={fail}
          color="var(--color-fail)"
          title={`${fail} failed`}
        />
        <StatPill
          icon={<Clock size={12} strokeWidth={2} />}
          count={pending}
          color="var(--color-pending)"
          title={`${pending} pending`}
        />
        <StatPill
          icon={<Layers size={12} strokeWidth={2} />}
          count={total}
          color="var(--color-brand)"
          title={`${total} total steps`}
        />
      </div>

      {/* ── Progress bar ── */}
      <SegmentedBar
        passRate={passRate}
        failPct={failPct}
        pendingPct={pendingPct}
        passLabelColor={passLabelColor}
      />
    </button>
  );
};

const ModuleCard: React.FC<ModuleCardProps> = (props) => (
  <CardErrorBoundary name={props.module.name}>
    <ModuleCardInner {...props} />
  </CardErrorBoundary>
);

export default ModuleCard;
