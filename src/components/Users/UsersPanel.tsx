// src/components/Panels/UsersPanel.tsx
import React, { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { supabase } from "../../supabase";
import ConfirmDialog from "../UI/ConfirmDialog";
import Topbar from "../Layout/Topbar";
import { useToast } from "../../context/ToastContext";
import { AppUser, Role } from "../../types";
import {
  ShieldOff,
  ShieldCheck,
  RefreshCw,
  UserPlus,
  Clock,
  Check,
  X,
  Users,
  Inbox,
} from "lucide-react";

// ── Types ──────────────────────────────────────────────────────────────────────

interface ProfileRow {
  id: string;
  display_name: string;
  role: Role;
  is_blocked: boolean;
}

interface PendingUser {
  id: string;
  display_name: string;
  email: string;
  requested_role: Role;
  requested_at: string;
}

interface NewUserForm {
  email: string;
  password: string;
  display_name: string;
  role: Role;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const EMPTY_NEW_USER: NewUserForm = {
  email: "",
  password: "",
  display_name: "",
  role: "tester",
};

const EDGE_FN = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/super-handler`;

type Tab = "users" | "pending";

// ── Component ─────────────────────────────────────────────────────────────────

const UsersPanel: React.FC = () => {
  const { user: currentUser } = useAuth();
  const { addToast } = useToast();

  // ── Users tab state ─────────────────────────────────────────────────────────
  const [users, setUsers]               = useState<Array<AppUser & { is_blocked: boolean }>>([]);
  const [search, setSearch]             = useState("");
  const [showForm, setShowForm]         = useState(false);
  const [editTarget, setEditTarget]     = useState<(AppUser & { is_blocked: boolean }) | null>(null);
  const [editRole, setEditRole]         = useState<Role>("tester");
  const [editName, setEditName]         = useState("");
  const [editBlocked, setEditBlocked]   = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<(AppUser & { is_blocked: boolean }) | null>(null);
  const [loading, setLoading]           = useState(false);
  const [togglingId, setTogglingId]     = useState<string | null>(null);
  const [bulkLoading, setBulkLoading]   = useState<"block" | "unblock" | null>(null);
  const [showNewUser, setShowNewUser]   = useState(false);
  const [newUser, setNewUser]           = useState<NewUserForm>(EMPTY_NEW_USER);
  const [newUserLoading, setNewUserLoading] = useState(false);

  // ── Pending tab state ───────────────────────────────────────────────────────
  const [activeTab, setActiveTab]           = useState<Tab>("users");
  const [pendingUsers, setPendingUsers]     = useState<PendingUser[]>([]);
  const [pendingRoles, setPendingRoles]     = useState<Record<string, Role>>({});
  const [pendingLoading, setPendingLoading] = useState(false);
  const [approvingId, setApprovingId]       = useState<string | null>(null);
  const [rejectingId, setRejectingId]       = useState<string | null>(null);

  // ── Admin guard ───────────────────────────────────────────────────────────
  if (currentUser?.role !== "admin") {
    return (
      <div className="flex-1 flex flex-col">
        <Topbar title="Users" subtitle="Admin only" />
        <div className="flex flex-col items-center justify-center flex-1 gap-4 p-8 text-center">
          <div className="w-14 h-14 rounded-full bg-fail/10 border border-fail/20
            flex items-center justify-center text-2xl">🔒</div>
          <div>
            <p className="font-semibold text-t-primary">Access Restricted</p>
            <p className="text-sm text-t-muted mt-1">Only admins can manage users.</p>
          </div>
        </div>
      </div>
    );
  }

  const nonAdmins    = users.filter((u) => u.defaultRole !== "admin");
  const blockedCount = nonAdmins.filter((u) => u.is_blocked).length;
  const allBlocked   = nonAdmins.length > 0 && blockedCount === nonAdmins.length;
  const filtered     = users.filter(u =>
    u.display_name.toLowerCase().includes(search.toLowerCase())
  );

  const getToken = async () => {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? "";
  };

  // ── Load approved users ───────────────────────────────────────────────────
  const loadUsers = async () => {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, display_name, role, is_blocked")
      .eq("status", "approved")
      .order("display_name");
    if (error) { addToast("Failed to load users: " + error.message, "error"); return; }
    setUsers(
      (data as ProfileRow[]).map(p => ({
        id:           p.id,
        display_name: p.display_name ?? "",
        email:        "",
        defaultRole:  p.role ?? "tester",
        is_blocked:   p.is_blocked ?? false,
      }))
    );
  };

  // ── Load pending requests ─────────────────────────────────────────────────
  const loadPendingUsers = async () => {
    setPendingLoading(true);
    const { data, error } = await supabase
      .from("profiles")
      .select("id, display_name, email, requested_role, requested_at")
      .eq("status", "pending")
      .order("requested_at", { ascending: true });

    if (error) {
      addToast("Failed to load pending requests: " + error.message, "error");
      setPendingLoading(false);
      return;
    }

    const rows = (data ?? []) as PendingUser[];
    setPendingUsers(rows);
    // Seed role picker with each user's requested_role
    const roleMap: Record<string, Role> = {};
    rows.forEach(u => { roleMap[u.id] = (u.requested_role as Role) ?? "tester"; });
    setPendingRoles(roleMap);
    setPendingLoading(false);
  };

  useEffect(() => {
    loadUsers();
    loadPendingUsers();
  }, []);

  // ── Per-user inline toggle ────────────────────────────────────────────────
  const handleToggle = async (user: AppUser & { is_blocked: boolean }) => {
    if (user.defaultRole === "admin") return;
    setTogglingId(user.id);
    try {
      const { error } = await supabase.rpc("toggle_user_blocked", {
        target_user_id: user.id,
        blocked: !user.is_blocked,
      });
      if (error) throw error;
      setUsers(prev => prev.map(u => u.id === user.id ? { ...u, is_blocked: !u.is_blocked } : u));
      addToast(user.is_blocked ? "User unblocked" : "User blocked", "success");
    } catch (e: any) {
      addToast(e?.message ?? "Toggle failed", "error");
    } finally {
      setTogglingId(null);
    }
  };

  // ── Bulk toggle ───────────────────────────────────────────────────────────
  const handleBulk = async (action: "block" | "unblock") => {
    setBulkLoading(action);
    try {
      const { error } = await supabase.rpc(
        action === "block" ? "block_all_users" : "unblock_all_users"
      );
      if (error) throw error;
      setUsers(prev =>
        prev.map(u => u.defaultRole === "admin" ? u : { ...u, is_blocked: action === "block" })
      );
      addToast(action === "block" ? "All testers blocked" : "All testers unblocked", "success");
    } catch (e: any) {
      addToast(e?.message ?? "Bulk action failed", "error");
    } finally {
      setBulkLoading(null);
    }
  };

  // ── Create new user (admin-created, auto-approved) ────────────────────────
  const handleCreateUser = async () => {
    const { email, password, display_name, role } = newUser;
    if (!email.trim() || !password.trim() || !display_name.trim()) {
      addToast("All fields are required", "error");
      return;
    }
    setNewUserLoading(true);
    try {
      const token = await getToken();
      const res = await fetch(EDGE_FN, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify({ action: "create", payload: { email, password, display_name, role } }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      addToast("User created", "success");
      setShowNewUser(false);
      setNewUser(EMPTY_NEW_USER);
      await loadUsers();
    } catch (e: any) {
      addToast(e?.message ?? "Failed to create user", "error");
    } finally {
      setNewUserLoading(false);
    }
  };

  // ── Approve pending request ───────────────────────────────────────────────
  const handleApprove = async (userId: string) => {
    setApprovingId(userId);
    try {
      const token = await getToken();
      const res = await fetch(EDGE_FN, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify({
          action: "approve",
          payload: {
            id:       userId,
            role:     pendingRoles[userId] ?? "tester",
            admin_id: currentUser?.id,
          },
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      addToast("Account approved", "success");
      // Remove from pending list, refresh active users
      setPendingUsers(prev => prev.filter(u => u.id !== userId));
      await loadUsers();
    } catch (e: any) {
      addToast(e?.message ?? "Approval failed", "error");
    } finally {
      setApprovingId(null);
    }
  };

  // ── Reject pending request ────────────────────────────────────────────────
  const handleReject = async (userId: string) => {
    setRejectingId(userId);
    try {
      const token = await getToken();
      const res = await fetch(EDGE_FN, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify({
          action: "reject",
          payload: { id: userId },
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      addToast("Request rejected", "success");
      setPendingUsers(prev => prev.filter(u => u.id !== userId));
    } catch (e: any) {
      addToast(e?.message ?? "Rejection failed", "error");
    } finally {
      setRejectingId(null);
    }
  };

  // ── Edit modal ────────────────────────────────────────────────────────────
  const openEdit = async (u: AppUser & { is_blocked: boolean }) => {
    setLoading(true);
    const { data, error } = await supabase
      .from("profiles")
      .select("display_name, role, is_blocked")
      .eq("id", u.id)
      .single();
    if (error || !data) {
      addToast("Could not load latest user data", "error");
      setLoading(false);
      return;
    }
    setEditTarget(u);
    setEditName(data.display_name ?? u.display_name);
    setEditRole((data.role ?? u.defaultRole) as Role);
    setEditBlocked(data.is_blocked ?? false);
    setLoading(false);
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!editTarget) return;
    setLoading(true);
    try {
      const isAdmin = editRole === "admin";
      const { error } = await supabase
        .from("profiles")
        .update({ display_name: editName, role: editRole, is_blocked: isAdmin ? false : editBlocked })
        .eq("id", editTarget.id);
      if (error) throw new Error(error.message);
      addToast("User updated", "success");
      await loadUsers();
    } catch (e: any) {
      addToast(e.message || "Error saving user", "error");
    }
    setLoading(false);
    setShowForm(false);
    setEditTarget(null);
  };

  // ── Delete ────────────────────────────────────────────────────────────────
  const handleDelete = async () => {
    if (!deleteTarget) return;
    const token = await getToken();
    const res = await fetch(EDGE_FN, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
      body: JSON.stringify({ action: "delete", payload: { id: deleteTarget.id } }),
    });
    const data = await res.json();
    if (data.error) {
      addToast("Delete failed: " + data.error, "error");
    } else {
      addToast("User deleted", "success");
      await loadUsers();
    }
    setDeleteTarget(null);
  };

  // ── Format date ───────────────────────────────────────────────────────────
  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString(undefined, {
        day: "numeric", month: "short", year: "numeric",
      });
    } catch {
      return "—";
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="flex-1 flex flex-col">
      <Topbar title="Users" subtitle="Manage accounts & access requests" />

      <div className="p-6 flex flex-col gap-4 pb-24 md:pb-6">

        {/* ── Tab bar ──────────────────────────────────────────────────────── */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-bg-card border border-(--border-color) w-fit">
          <TabButton
            active={activeTab === "users"}
            onClick={() => setActiveTab("users")}
            icon={<Users size={13} />}
            label="Active Users"
            count={users.length}
          />
          <TabButton
            active={activeTab === "pending"}
            onClick={() => setActiveTab("pending")}
            icon={<Inbox size={13} />}
            label="Pending Requests"
            count={pendingUsers.length}
            badgeAlert={pendingUsers.length > 0}
          />
        </div>

        {/* ════════════════════════════════════════════════════════════════════
            ACTIVE USERS TAB
        ════════════════════════════════════════════════════════════════════ */}
        {activeTab === "users" && (
          <>
            {/* Search + controls */}
            <div className="flex items-center justify-between flex-wrap gap-3">
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search users…"
                className="input max-w-sm"
              />
              <div className="flex items-center gap-2">
                {nonAdmins.length > 0 && (
                  <button
                    onClick={() => handleBulk(allBlocked ? "unblock" : "block")}
                    disabled={!!bulkLoading}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg
                      border transition-colors disabled:opacity-40 disabled:cursor-not-allowed
                      ${allBlocked
                        ? "bg-bg-card border-(--border-color) text-pass hover:bg-[color-mix(in_srgb,var(--color-pass)_8%,transparent)] hover:border-[color-mix(in_srgb,var(--color-pass)_40%,transparent)]"
                        : "bg-bg-card border-(--border-color) text-fail hover:bg-[color-mix(in_srgb,var(--color-fail)_8%,transparent)] hover:border-[color-mix(in_srgb,var(--color-fail)_40%,transparent)]"
                      }`}
                  >
                    {bulkLoading === (allBlocked ? "unblock" : "block")
                      ? <RefreshCw size={12} className="animate-spin" />
                      : allBlocked ? <ShieldCheck size={12} /> : <ShieldOff size={12} />}
                    {allBlocked ? "Unblock All" : "Block All"}
                  </button>
                )}
                <button
                  onClick={() => { setNewUser(EMPTY_NEW_USER); setShowNewUser(true); }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg btn-primary"
                >
                  <UserPlus size={12} />
                  New User
                </button>
              </div>
            </div>

            {/* Users table */}
            <div className="card overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-t-muted border-b border-(--border-color)">
                    <th className="pb-3 pr-4 font-medium">User</th>
                    <th className="pb-3 pr-4 font-medium">Role</th>
                    <th className="pb-3 pr-4 font-medium">Access</th>
                    <th className="pb-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(u => {
                    const isAdminUser = u.defaultRole === "admin";
                    const isToggling  = togglingId === u.id;
                    const isSelf      = u.id === currentUser?.id;

                    return (
                      <tr key={u.id} className="border-b border-(--border-color) hover:bg-bg-card transition-colors">
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-c-brand flex items-center justify-center text-sm font-bold text-(--bg-surface)">
                              {(u.display_name || "?")[0].toUpperCase()}
                            </div>
                            <div className="flex items-center gap-2">
                              <p className={`font-medium truncate ${u.is_blocked ? "text-t-muted line-through" : "text-t-primary"}`}>
                                {u.display_name || <span className="text-t-muted italic">Unnamed</span>}
                              </p>
                              {isSelf && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold
                                  bg-c-brand/10 text-c-brand border border-c-brand/20 leading-none">
                                  you
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          <span className={isAdminUser ? "badge-admin" : "badge-tester"}>
                            {u.defaultRole}
                          </span>
                        </td>
                        <td className="py-3 pr-4">
                          {isAdminUser ? (
                            <span className="text-[10px] text-t-muted opacity-40 font-mono tracking-wider select-none">—</span>
                          ) : (
                            <button
                              onClick={() => handleToggle(u)}
                              disabled={isToggling || !!bulkLoading}
                              title={u.is_blocked ? "Unblock user" : "Block user"}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold
                                transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed
                                ${u.is_blocked
                                  ? "bg-[color-mix(in_srgb,var(--color-fail)_10%,transparent)] text-fail border border-[color-mix(in_srgb,var(--color-fail)_30%,transparent)] hover:bg-[color-mix(in_srgb,var(--color-fail)_18%,transparent)]"
                                  : "bg-[color-mix(in_srgb,var(--color-pass)_10%,transparent)] text-pass border border-[color-mix(in_srgb,var(--color-pass)_30%,transparent)] hover:bg-[color-mix(in_srgb,var(--color-pass)_18%,transparent)]"
                                }`}
                            >
                              {isToggling
                                ? <RefreshCw size={10} className="animate-spin" />
                                : u.is_blocked ? <ShieldOff size={10} /> : <ShieldCheck size={10} />}
                              {u.is_blocked ? "Blocked" : "Active"}
                            </button>
                          )}
                        </td>
                        <td className="py-3">
                          <div className="flex gap-2">
                            {!isSelf && (
                              <button onClick={() => openEdit(u)} disabled={loading}
                                className="text-xs btn-ghost py-1 px-3">Edit</button>
                            )}
                            <button
                              disabled={isSelf}
                              onClick={() => setDeleteTarget(u)}
                              className="text-xs px-3 py-1 rounded-lg bg-fail/10 text-fail hover:bg-fail/20 disabled:opacity-30 transition-colors">
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-t-muted">No users found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* ════════════════════════════════════════════════════════════════════
            PENDING REQUESTS TAB
        ════════════════════════════════════════════════════════════════════ */}
        {activeTab === "pending" && (
          <div className="card overflow-x-auto">
            {pendingLoading ? (
              <div className="py-10 flex items-center justify-center gap-2 text-t-muted text-sm">
                <RefreshCw size={14} className="animate-spin" />
                Loading requests…
              </div>
            ) : pendingUsers.length === 0 ? (
              <div className="py-14 flex flex-col items-center gap-3 text-center">
                <div className="w-12 h-12 rounded-full bg-bg-card border border-(--border-color)
                  flex items-center justify-center">
                  <Inbox size={20} className="text-t-muted" />
                </div>
                <div>
                  <p className="font-medium text-t-primary">No pending requests</p>
                  <p className="text-sm text-t-muted mt-1">
                    New account requests will appear here.
                  </p>
                </div>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-t-muted border-b border-(--border-color)">
                    <th className="pb-3 pr-4 font-medium">Applicant</th>
                    <th className="pb-3 pr-4 font-medium">Requested</th>
                    <th className="pb-3 pr-4 font-medium">Assign Role</th>
                    <th className="pb-3 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingUsers.map(u => {
                    const isApproving = approvingId === u.id;
                    const isRejecting = rejectingId === u.id;
                    const isBusy      = isApproving || isRejecting;

                    return (
                      <tr key={u.id} className="border-b border-(--border-color) hover:bg-bg-card transition-colors">
                        {/* Applicant */}
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-c-brand/20 border border-c-brand/30
                              flex items-center justify-center text-sm font-bold text-c-brand">
                              {(u.display_name || "?")[0].toUpperCase()}
                            </div>
                            <div>
                              <p className="font-medium text-t-primary">
                                {u.display_name || <span className="italic text-t-muted">Unnamed</span>}
                              </p>
                              <p className="text-[11px] text-t-muted">{u.email || "—"}</p>
                            </div>
                          </div>
                        </td>

                        {/* Requested date */}
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-1.5 text-t-muted text-xs">
                            <Clock size={11} />
                            {formatDate(u.requested_at)}
                          </div>
                          <span className={`mt-1 inline-block text-[10px] px-1.5 py-0.5 rounded font-medium
                            ${u.requested_role === "admin"
                              ? "bg-c-brand/10 text-c-brand border border-c-brand/20"
                              : "bg-bg-card border border-(--border-color) text-t-muted"
                            }`}>
                            wants {u.requested_role}
                          </span>
                        </td>

                        {/* Assign role — admin can override before approving */}
                        <td className="py-3 pr-4">
                          <select
                            value={pendingRoles[u.id] ?? "tester"}
                            onChange={e =>
                              setPendingRoles(prev => ({
                                ...prev,
                                [u.id]: e.target.value as Role,
                              }))
                            }
                            disabled={isBusy}
                            className="input py-1 text-xs max-w-[110px] disabled:opacity-50"
                          >
                            <option value="tester">Tester</option>
                            <option value="admin">Admin</option>
                          </select>
                        </td>

                        {/* Actions */}
                        <td className="py-3">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleApprove(u.id)}
                              disabled={isBusy}
                              title="Approve request"
                              className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold
                                bg-[color-mix(in_srgb,var(--color-pass)_12%,transparent)]
                                text-pass border border-[color-mix(in_srgb,var(--color-pass)_30%,transparent)]
                                hover:bg-[color-mix(in_srgb,var(--color-pass)_20%,transparent)]
                                disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                            >
                              {isApproving
                                ? <RefreshCw size={11} className="animate-spin" />
                                : <Check size={11} />}
                              Approve
                            </button>

                            <button
                              onClick={() => handleReject(u.id)}
                              disabled={isBusy}
                              title="Reject request"
                              className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold
                                bg-[color-mix(in_srgb,var(--color-fail)_10%,transparent)]
                                text-fail border border-[color-mix(in_srgb,var(--color-fail)_25%,transparent)]
                                hover:bg-[color-mix(in_srgb,var(--color-fail)_18%,transparent)]
                                disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                            >
                              {isRejecting
                                ? <RefreshCw size={11} className="animate-spin" />
                                : <X size={11} />}
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* ── New User Modal ───────────────────────────────────────────────────── */}
      {showNewUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[color-mix(in_srgb,var(--text-primary)_60%,transparent)] backdrop-blur-xs p-4">
          <div className="glass rounded-2xl p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold text-t-primary mb-5">New User</h3>
            <div className="flex flex-col gap-4">
              <div>
                <label className="block text-xs text-t-muted mb-1.5">Display Name</label>
                <input value={newUser.display_name}
                  onChange={e => setNewUser(p => ({ ...p, display_name: e.target.value }))}
                  placeholder="Jane Smith" className="input" />
              </div>
              <div>
                <label className="block text-xs text-t-muted mb-1.5">Email</label>
                <input type="email" value={newUser.email}
                  onChange={e => setNewUser(p => ({ ...p, email: e.target.value }))}
                  placeholder="jane@testpro.com" className="input" />
              </div>
              <div>
                <label className="block text-xs text-t-muted mb-1.5">Password</label>
                <input type="password" value={newUser.password}
                  onChange={e => setNewUser(p => ({ ...p, password: e.target.value }))}
                  placeholder="Temporary password" className="input" />
              </div>
              <div>
                <label className="block text-xs text-t-muted mb-1.5">Role</label>
                <select value={newUser.role}
                  onChange={e => setNewUser(p => ({ ...p, role: e.target.value as Role }))}
                  className="input">
                  <option value="tester">Tester</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>
            <div className="flex gap-3 justify-end mt-6">
              <button onClick={() => { setShowNewUser(false); setNewUser(EMPTY_NEW_USER); }}
                className="btn-ghost text-sm">Cancel</button>
              <button onClick={handleCreateUser} disabled={newUserLoading} className="btn-primary text-sm">
                {newUserLoading ? "Creating…" : "Create"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Edit Modal ──────────────────────────────────────────────────────── */}
      {showForm && editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[color-mix(in_srgb,var(--text-primary)_60%,transparent)] backdrop-blur-xs p-4">
          <div className="glass rounded-2xl p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold text-t-primary mb-5">Edit User</h3>
            <div className="flex flex-col gap-4">
              <div>
                <label className="block text-xs text-t-muted mb-1.5">Display Name</label>
                <input value={editName} onChange={e => setEditName(e.target.value)} className="input" />
              </div>
              <div>
                <label className="block text-xs text-t-muted mb-1.5">Role</label>
                <select value={editRole} onChange={e => setEditRole(e.target.value as Role)} className="input">
                  <option value="tester">Tester</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              {editRole !== "admin" && (
                <div className="flex items-center gap-3">
                  <input type="checkbox" id="edit-disabled" checked={editBlocked}
                    onChange={e => setEditBlocked(e.target.checked)}
                    className="w-4 h-4 accent-fail" />
                  <label htmlFor="edit-disabled" className="text-sm text-t-primary select-none">
                    Disable this account
                  </label>
                </div>
              )}
            </div>
            <div className="flex gap-3 justify-end mt-6">
              <button onClick={() => setShowForm(false)} className="btn-ghost text-sm">Cancel</button>
              <button onClick={handleSave} disabled={loading} className="btn-primary text-sm">
                {loading ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete Confirm ──────────────────────────────────────────────────── */}
      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete User"
        message={`Delete "${deleteTarget?.display_name}"? This cannot be undone.`}
        confirmText="Delete"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

// ── TabButton helper ───────────────────────────────────────────────────────────
interface TabButtonProps {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  count?: number;
  badgeAlert?: boolean;
}

const TabButton: React.FC<TabButtonProps> = ({
  active, onClick, icon, label, count, badgeAlert,
}) => (
  <button
    onClick={onClick}
    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all
      ${active
        ? "bg-c-brand/15 text-c-brand border border-c-brand/30"
        : "text-t-muted hover:text-t-primary hover:bg-bg-surface transition-colors"
      }`}
  >
    {icon}
    {label}
    {count !== undefined && count > 0 && (
      <span
        className={`inline-flex items-center justify-center min-w-[18px] h-[18px] rounded-full text-[10px] font-bold px-1
          ${badgeAlert && !active
            ? "bg-fail/20 text-fail border border-fail/30"
            : active
            ? "bg-c-brand/20 text-c-brand"
            : "bg-bg-surface text-t-muted border border-(--border-color)"
          }`}
      >
        {count}
      </span>
    )}
  </button>
);

export default UsersPanel;
