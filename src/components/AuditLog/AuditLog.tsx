import React, { useState } from "react";
import { Lock, ChevronLeft, ChevronRight } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import Topbar from "../Layout/Topbar";
import Spinner from "../UI/Spinner";
import { useAuditLog, type AuditLog as AuditLogRow } from "../../lib/hooks";

// Mirror the constant in rpc.ts — used to detect whether a next page exists.
const PAGE_SIZE = 25;

// ── Helpers ───────────────────────────────────────────────────────────────────

function dotClass(ev: AuditLogRow): string {
  if (ev.event_type === "test_started") return "bg-(--color-brand)";
  if (ev.result === "pass") return "bg-pass";
  if (ev.result === "fail") return "bg-fail";
  return "bg-(--text-muted)";
}

function resultPill(result: AuditLogRow["result"]) {
  if (!result) return null;
  const styles =
    result === "pass"
      ? "bg-pass/10 text-pass"
      : result === "fail"
      ? "bg-fail/10 text-fail"
      : "bg-(--text-muted)/10 text-t-muted";
  return (
    <span className={`shrink-0 text-xs px-2 py-0.5 rounded-full font-medium ${styles}`}>
      {result}
    </span>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

const AuditLog: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [page, setPage] = useState(0);

  const { data: events = [], isLoading } = useAuditLog(page, {
    enabled: isAdmin,
  });

  // ── Access guard ──────────────────────────────────────────────────────────
  if (!isAdmin) {
    return (
      <div className="flex-1 flex flex-col">
        <Topbar title="Audit Log" subtitle="Admin only" />
        <div className="flex flex-col items-center justify-center flex-1 gap-4 p-8 text-center">
          <div className="w-14 h-14 rounded-full bg-fail/10 border border-fail/20 flex items-center justify-center">
            <Lock size={24} className="text-fail" />
          </div>
          <div>
            <p className="font-semibold text-t-primary">Access Restricted</p>
            <p className="text-sm text-t-muted mt-1">
              Only admins can view the audit log.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const hasPrev = page > 0;
  const hasNext = events.length === PAGE_SIZE;

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="flex-1 flex flex-col">
      <Topbar
        title="Audit Log"
        subtitle={`Capped at 500 entries · page ${page + 1}`}
      />

      <div className="p-6 flex flex-col gap-3 pb-24 md:pb-6">
        {isLoading ? (
          <div className="flex justify-center py-20">
            <Spinner />
          </div>
        ) : events.length === 0 ? (
          <div className="text-center text-t-muted py-20">
            No audit events yet.
          </div>
        ) : (
          <>
            {events.map((ev) => (
              <div
                key={ev.id}
                className="glass rounded-xl px-4 py-3 flex items-start gap-3"
              >
                {/* Status dot */}
                <span
                  className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${dotClass(ev)}`}
                />

                {/* Body */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-t-primary leading-snug">
                    <span className="font-medium text-t-secondary">
                      {ev.display_name}
                    </span>
                    {ev.event_type === "test_started" ? " started " : " finished "}
                    <span className="font-medium text-t-primary">
                      {ev.test_name}
                    </span>
                  </p>
                  <p className="text-xs text-t-muted mt-0.5 truncate">
                    {ev.module_name}
                    {" · "}
                    {new Date(ev.created_at).toLocaleString()}
                  </p>
                </div>

                {/* Result pill — test_finished only */}
                {ev.event_type === "test_finished" && resultPill(ev.result)}
              </div>
            ))}

            {/* Pagination */}
            {(hasPrev || hasNext) && (
              <div className="flex items-center justify-between pt-2">
                <button
                  onClick={() => setPage((p) => p - 1)}
                  disabled={!hasPrev}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm
                             text-t-secondary hover:text-t-primary hover:bg-white/5
                             disabled:opacity-30 disabled:pointer-events-none transition-colors"
                >
                  <ChevronLeft size={15} />
                  Previous
                </button>

                <span className="text-xs text-t-muted">
                  Page {page + 1}
                </span>

                <button
                  onClick={() => setPage((p) => p + 1)}
                  disabled={!hasNext}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm
                             text-t-secondary hover:text-t-primary hover:bg-white/5
                             disabled:opacity-30 disabled:pointer-events-none transition-colors"
                >
                  Next
                  <ChevronRight size={15} />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default AuditLog;