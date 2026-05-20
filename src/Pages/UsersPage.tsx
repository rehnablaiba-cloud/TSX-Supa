// src/pages/UsersPage.tsx
import React, { useCallback, useEffect, useState } from "react";
import {
  ShieldOff,
  ShieldCheck,
  ShieldAlert,
  Users,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";
import { supabase } from "../supabase";
import Spinner from "../components/UI/Spinner";

// ─── Types ────────────────────────────────────────────────────────────────────
interface UserRow {
  id:           string;
  display_name: string | null;
  email:        string | null;
  role:         "admin" | "tester" | string;
  is_blocked:   boolean;
}

// ─── Supabase helpers ─────────────────────────────────────────────────────────
async function fetchUsers(): Promise<UserRow[]> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, email, role, is_blocked")
    .order("role", { ascending: true })         // admins first
    .order("display_name", { ascending: true });
  if (error) throw error;
  return (data ?? []) as UserRow[];
}

async function rpcToggleUser(userId: string, blocked: boolean) {
  const { error } = await supabase.rpc("toggle_user_blocked", {
    target_user_id: userId,
    blocked,
  });
  if (error) throw error;
}

async function rpcBlockAll() {
  const { error } = await supabase.rpc("block_all_users");
  if (error) throw error;
}

async function rpcUnblockAll() {
  const { error } = await supabase.rpc("unblock_all_users");
  if (error) throw error;
}

// ─── Component ────────────────────────────────────────────────────────────────
const UsersPage: React.FC = () => {
  const [users,        setUsers]        = useState<UserRow[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState<string | null>(null);
  const [togglingId,   setTogglingId]   = useState<string | null>(null);
  const [bulkLoading,  setBulkLoading]  = useState<"block" | "unblock" | null>(null);
  const [confirmBulk,  setConfirmBulk]  = useState<"block" | "unblock" | null>(null);

  // derived
  const nonAdmins     = users.filter((u) => u.role !== "admin");
  const blockedCount  = nonAdmins.filter((u) => u.is_blocked).length;
  const allBlocked    = nonAdmins.length > 0 && blockedCount === nonAdmins.length;
  const noneBlocked   = blockedCount === 0;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setUsers(await fetchUsers());
    } catch (e: any) {
      setError(e?.message ?? "Failed to load users");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // ── Per-user toggle ─────────────────────────────────────────────────────
  const handleToggle = async (user: UserRow) => {
    if (user.role === "admin") return;
    setTogglingId(user.id);
    try {
      await rpcToggleUser(user.id, !user.is_blocked);
      setUsers((prev) =>
        prev.map((u) => u.id === user.id ? { ...u, is_blocked: !u.is_blocked } : u)
      );
    } catch (e: any) {
      setError(e?.message ?? "Toggle failed");
    } finally {
      setTogglingId(null);
    }
  };

  // ── Bulk action ─────────────────────────────────────────────────────────
  const handleBulk = async (action: "block" | "unblock") => {
    setConfirmBulk(null);
    setBulkLoading(action);
    try {
      if (action === "block") await rpcBlockAll();
      else await rpcUnblockAll();
      // optimistic local update
      setUsers((prev) =>
        prev.map((u) =>
          u.role === "admin" ? u : { ...u, is_blocked: action === "block" }
        )
      );
    } catch (e: any) {
      setError(e?.message ?? "Bulk action failed");
    } finally {
      setBulkLoading(null);
    }
  };

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto">

      {/* Page header */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-c-brand-bg flex items-center justify-center">
            <Users size={18} className="text-c-brand" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-t-primary leading-tight">Users</h1>
            <p className="text-xs text-t-muted">
              {users.length} total · {blockedCount} blocked
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Refresh */}
          <button
            onClick={load}
            disabled={loading}
            title="Refresh"
            className="p-2 rounded-lg text-t-muted hover:text-t-primary hover:bg-bg-card border border-(--border-color) transition-colors disabled:opacity-40"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          </button>

          {/* Unblock All */}
          {!noneBlocked && (
            <button
              onClick={() => setConfirmBulk("unblock")}
              disabled={!!bulkLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg
                bg-bg-card border border-(--border-color) text-pass
                hover:bg-[color-mix(in_srgb,var(--color-pass)_8%,transparent)]
                hover:border-[color-mix(in_srgb,var(--color-pass)_40%,transparent)]
                transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {bulkLoading === "unblock"
                ? <RefreshCw size={12} className="animate-spin" />
                : <ShieldCheck size={12} />}
              Unblock All
            </button>
          )}

          {/* Block All */}
          {!allBlocked && nonAdmins.length > 0 && (
            <button
              onClick={() => setConfirmBulk("block")}
              disabled={!!bulkLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg
                bg-bg-card border border-(--border-color) text-fail
                hover:bg-[color-mix(in_srgb,var(--color-fail)_8%,transparent)]
                hover:border-[color-mix(in_srgb,var(--color-fail)_40%,transparent)]
                transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {bulkLoading === "block"
                ? <RefreshCw size={12} className="animate-spin" />
                : <ShieldOff size={12} />}
              Block All
            </button>
          )}
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="mb-4 flex items-center gap-2 px-4 py-3 rounded-xl
          bg-[color-mix(in_srgb,var(--color-fail)_8%,transparent)]
          border border-[color-mix(in_srgb,var(--color-fail)_25%,transparent)]
          text-fail text-xs">
          <AlertTriangle size={14} className="shrink-0" />
          <span>{error}</span>
          <button
            onClick={() => setError(null)}
            className="ml-auto underline underline-offset-2 hover:opacity-80 transition-opacity"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Table */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Spinner />
        </div>
      ) : (
        <div className="rounded-2xl border border-(--border-color) overflow-hidden">
          {/* Desktop table */}
          <div className="hidden md:block">
            <div
              className="grid text-xs font-semibold text-t-muted uppercase tracking-wider
                border-b border-(--border-color) bg-bg-surface px-4 py-2.5"
              style={{ gridTemplateColumns: "1fr 1fr 100px 100px" }}
            >
              <span>Name</span>
              <span>Email</span>
              <span className="text-center">Role</span>
              <span className="text-center">Access</span>
            </div>

            {users.length === 0 && (
              <div className="px-4 py-12 text-center text-sm text-t-muted">
                No users found.
              </div>
            )}

            {users.map((u, i) => {
              const isAdminUser  = u.role === "admin";
              const isToggling   = togglingId === u.id;

              return (
                <div
                  key={u.id}
                  className={`grid items-center px-4 py-3 text-sm transition-colors
                    ${i !== users.length - 1 ? "border-b border-(--border-color)" : ""}
                    ${u.is_blocked ? "bg-[color-mix(in_srgb,var(--color-fail)_3%,transparent)]" : "bg-bg-surface hover:bg-bg-card"}
                  `}
                  style={{ gridTemplateColumns: "1fr 1fr 100px 100px" }}
                >
                  {/* Name */}
                  <span className={`font-medium truncate pr-4 ${u.is_blocked ? "text-t-muted line-through" : "text-t-primary"}`}>
                    {u.display_name || "—"}
                  </span>

                  {/* Email */}
                  <span className="text-t-muted text-xs truncate pr-4">
                    {u.email || "—"}
                  </span>

                  {/* Role badge */}
                  <div className="flex justify-center">
                    <span className={isAdminUser ? "badge-admin" : "badge-tester"}>
                      {u.role}
                    </span>
                  </div>

                  {/* Block toggle */}
                  <div className="flex justify-center">
                    {isAdminUser ? (
                      <span
                        title="Admin accounts cannot be blocked"
                        className="text-[10px] text-t-muted opacity-40 font-mono tracking-wider select-none"
                      >
                        —
                      </span>
                    ) : (
                      <button
                        onClick={() => handleToggle(u)}
                        disabled={isToggling || !!bulkLoading}
                        title={u.is_blocked ? "Unblock user" : "Block user"}
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold
                          transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed
                          ${u.is_blocked
                            ? "bg-[color-mix(in_srgb,var(--color-fail)_10%,transparent)] text-fail border border-[color-mix(in_srgb,var(--color-fail)_30%,transparent)] hover:bg-[color-mix(in_srgb,var(--color-fail)_18%,transparent)]"
                            : "bg-[color-mix(in_srgb,var(--color-pass)_10%,transparent)] text-pass border border-[color-mix(in_srgb,var(--color-pass)_30%,transparent)] hover:bg-[color-mix(in_srgb,var(--color-pass)_18%,transparent)]"
                          }`}
                      >
                        {isToggling ? (
                          <RefreshCw size={11} className="animate-spin" />
                        ) : u.is_blocked ? (
                          <ShieldOff size={11} />
                        ) : (
                          <ShieldCheck size={11} />
                        )}
                        {u.is_blocked ? "Blocked" : "Active"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Mobile cards */}
          <div className="md:hidden flex flex-col divide-y divide-(--border-color)">
            {users.length === 0 && (
              <div className="px-4 py-12 text-center text-sm text-t-muted">
                No users found.
              </div>
            )}
            {users.map((u) => {
              const isAdminUser = u.role === "admin";
              const isToggling  = togglingId === u.id;

              return (
                <div
                  key={u.id}
                  className={`flex items-center gap-3 px-4 py-3
                    ${u.is_blocked ? "bg-[color-mix(in_srgb,var(--color-fail)_3%,transparent)]" : "bg-bg-surface"}`}
                >
                  {/* Avatar */}
                  <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold shrink-0
                    ${isAdminUser ? "bg-c-brand text-bg-surface" : "bg-bg-card text-t-secondary"}`}>
                    {(u.display_name || u.email || "?")[0].toUpperCase()}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-medium truncate ${u.is_blocked ? "text-t-muted line-through" : "text-t-primary"}`}>
                      {u.display_name || u.email || "Unknown"}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className={isAdminUser ? "badge-admin" : "badge-tester"}>{u.role}</span>
                      {u.email && <span className="text-[10px] text-t-muted truncate">{u.email}</span>}
                    </div>
                  </div>

                  {/* Toggle */}
                  {!isAdminUser && (
                    <button
                      onClick={() => handleToggle(u)}
                      disabled={isToggling || !!bulkLoading}
                      title={u.is_blocked ? "Unblock user" : "Block user"}
                      className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold
                        transition-all disabled:opacity-50 disabled:cursor-not-allowed shrink-0
                        ${u.is_blocked
                          ? "bg-[color-mix(in_srgb,var(--color-fail)_10%,transparent)] text-fail border border-[color-mix(in_srgb,var(--color-fail)_30%,transparent)]"
                          : "bg-[color-mix(in_srgb,var(--color-pass)_10%,transparent)] text-pass border border-[color-mix(in_srgb,var(--color-pass)_30%,transparent)]"
                        }`}
                    >
                      {isToggling ? (
                        <RefreshCw size={11} className="animate-spin" />
                      ) : u.is_blocked ? (
                        <ShieldOff size={11} />
                      ) : (
                        <ShieldCheck size={11} />
                      )}
                      {u.is_blocked ? "Blocked" : "Active"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Bulk confirm modal ──────────────────────────────────────────────── */}
      {confirmBulk && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "color-mix(in srgb, var(--bg-surface) 60%, transparent)", backdropFilter: "blur(6px)" }}>
          <div className="bg-bg-card border border-(--border-color) rounded-2xl p-6 w-full max-w-sm shadow-2xl">
            <div className="flex items-center gap-3 mb-4">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center
                ${confirmBulk === "block"
                  ? "bg-[color-mix(in_srgb,var(--color-fail)_12%,transparent)]"
                  : "bg-[color-mix(in_srgb,var(--color-pass)_12%,transparent)]"}`}>
                {confirmBulk === "block"
                  ? <ShieldOff size={18} className="text-fail" />
                  : <ShieldCheck size={18} className="text-pass" />}
              </div>
              <div>
                <h2 className="font-bold text-t-primary">
                  {confirmBulk === "block" ? "Block All Users?" : "Unblock All Users?"}
                </h2>
                <p className="text-xs text-t-muted mt-0.5">This affects all non-admin accounts</p>
              </div>
            </div>

            <p className="text-sm text-t-muted mb-6">
              {confirmBulk === "block"
                ? `${nonAdmins.length - blockedCount} active tester${nonAdmins.length - blockedCount !== 1 ? "s" : ""} will be blocked and prevented from logging in.`
                : `${blockedCount} blocked tester${blockedCount !== 1 ? "s" : ""} will be restored and able to log in again.`}
            </p>

            <div className="flex gap-2">
              <button
                onClick={() => setConfirmBulk(null)}
                className="flex-1 px-4 py-2 rounded-xl text-sm font-semibold
                  bg-bg-surface border border-(--border-color) text-t-secondary
                  hover:bg-bg-card hover:text-t-primary transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => handleBulk(confirmBulk)}
                className={`flex-1 px-4 py-2 rounded-xl text-sm font-bold transition-colors
                  ${confirmBulk === "block"
                    ? "bg-[color-mix(in_srgb,var(--color-fail)_15%,transparent)] text-fail border border-[color-mix(in_srgb,var(--color-fail)_35%,transparent)] hover:bg-[color-mix(in_srgb,var(--color-fail)_25%,transparent)]"
                    : "bg-[color-mix(in_srgb,var(--color-pass)_15%,transparent)] text-pass border border-[color-mix(in_srgb,var(--color-pass)_35%,transparent)] hover:bg-[color-mix(in_srgb,var(--color-pass)_25%,transparent)]"
                  }`}
              >
                {confirmBulk === "block" ? "Block All" : "Unblock All"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UsersPage;
