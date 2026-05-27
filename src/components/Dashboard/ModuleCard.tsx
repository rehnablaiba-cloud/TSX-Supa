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

interface SegmentedBarProps {
  passRate:   number;
  failPct:    number;
  pendingPct: number;
}

const SegmentedBar: React.FC<SegmentedBarProps> = ({ passRate, failPct, pendingPct }) => (
  <div
    className="h-2 rounded-full overflow-hidden flex gap-px"
    style={{ background: "var(--bg-surface)" }}
  >
    {([
      { pct: passRate,   color: "var(--color-pass)"    },
      { pct: failPct,    color: "var(--color-fail)"    },
      // Fix 1: was var(--text-muted) — use semantic data colour token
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
);

// ─── IconBadge — unified icon + superscript count ─────────────────────────────
// Replaces both LockBadge and the text stat pills.
// Fix 2: merged to eliminate the text-[8px] / fontSize:"7px" conflict in the
//        old LockBadge, and the var(--bg-surface) used as foreground text colour.
interface IconBadgeProps {
  icon:   React.ReactNode;
  count:  number;
  color:  string;  // applied to both the icon foreground and badge background
  title:  string;
  small?: boolean; // true → header-area size (matches old LockBadge); false → stat-row size
}

const IconBadge: React.FC<IconBadgeProps> = ({ icon, count, color, title, small = false }) => (
  <span
    className="relative inline-flex items-center justify-center shrink-0"
    style={{ width: small ? "20px" : "28px", height: small ? "20px" : "28px" }}
    title={title}
  >
    <span style={{ color }}>{icon}</span>
    <span
      className="absolute -top-1.5 -right-1.5 rounded-full font-black
        flex items-center justify-center leading-none"
      style={{
        minWidth:  small ? "13px" : "16px",
        height:    small ? "13px" : "16px",
        fontSize:  small ? "7px"  : "8px",
        padding:   "0 2px",
        background: color,
        // Fix 3: was var(--bg-surface) — background token used as text colour
        color:      "var(--text-on-brand)",
        boxShadow:  "0 0 0 1.5px var(--bg-card)",
      }}
    >
      {count > 999 ? "999+" : count}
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
          className="card flex flex-col items-center justify-center gap-2 text-center min-h-[160px]"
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
      className="card text-left hover:border-c-brand/50 hover:shadow-xl transition-all duration-300 cursor-pointer group"
      style={cardStyle}
    >
      {/* Header */}
      <div className="flex items-start gap-3 mb-4">
        <span
          className="w-3 h-3 rounded-full mt-1.5 shrink-0"
          style={{ backgroundColor: "var(--color-brand)" }}
        />
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-t-primary group-hover:text-c-brand transition-colors truncate">
            {module.name}
          </h3>
          {module.description && (
            <p className="text-xs text-t-muted mt-0.5 truncate">{module.description}</p>
          )}
        </div>

        {/* Header badges — locks + test count, all icon-based, small variant */}
        {/* Fix 4: otherLockCount was var(--color-pend) (truncated token) → var(--color-pending) */}
        {/* Fix 5: indentation was inconsistent on the otherLockCount block   */}
        {/* Fix 6: test count was a text pill — now an IconBadge like locks   */}
        <div className="flex items-center gap-2.5 shrink-0">
          {myLockCount > 0 && (
            <IconBadge
              icon={<Lock size={11} strokeWidth={2.5} />}
              count={myLockCount}
              color="var(--color-my-lock)"
              title={`${myLockCount} locked by you`}
              small
            />
          )}
          {otherLockCount > 0 && (
            <IconBadge
              icon={<Lock size={11} strokeWidth={2.5} />}
              count={otherLockCount}
              color="var(--color-pending)"
              title={`${otherLockCount} locked by others`}
              small
            />
          )}
          <IconBadge
            icon={<FlaskConical size={11} strokeWidth={2} />}
            count={test_count}
            color="var(--color-brand)"
            title={`${test_count} ${test_count === 1 ? "Test" : "Tests"}`}
            small
          />
        </div>
      </div>

      {/* Step count stat row — icon-based with superscript, standard variant  */}
      {/* Fix 7: replaces the old mix of badge-pass/badge-fail CSS classes,    */}
      {/*        raw Tailwind pills, and inline styles — all now use IconBadge  */}
      {/* Fix 8: typo "borrder" on Total badge is gone with this replacement   */}
      {/* Fix 9: pending dot was bg-(--text-muted) — now var(--color-pending)  */}
      <div className="flex items-center gap-5 mb-4">
        <IconBadge
          icon={<Check size={13} strokeWidth={2.5} />}
          count={pass}
          color="var(--color-pass)"
          title={`${pass} passed`}
        />
        <IconBadge
          icon={<X size={13} strokeWidth={2.5} />}
          count={fail}
          color="var(--color-fail)"
          title={`${fail} failed`}
        />
        <IconBadge
          icon={<Clock size={13} strokeWidth={2} />}
          count={pending}
          color="var(--color-pending)"
          title={`${pending} pending`}
        />
        <IconBadge
          icon={<Layers size={13} strokeWidth={2} />}
          count={total}
          color="var(--color-brand)"
          title={`${total} total steps`}
        />
      </div>

      {/* Progress bar */}
      <div className="mt-1">
        <div className="flex justify-between text-xs text-t-muted mb-1">
          <span>Progress</span>
          <span className="font-semibold tabular-nums" style={{ color: passLabelColor }}>
            {total > 0 ? `${passRate}%` : "—"}
          </span>
        </div>
        <SegmentedBar passRate={passRate} failPct={failPct} pendingPct={pendingPct} />
      </div>
    </button>
  );
};

const ModuleCard: React.FC<ModuleCardProps> = (props) => (
  <CardErrorBoundary name={props.module.name}>
    <ModuleCardInner {...props} />
  </CardErrorBoundary>
);

export default ModuleCard;
