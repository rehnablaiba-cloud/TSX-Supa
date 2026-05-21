// src/components/Panels/UsersPanel.tsx
import React, { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { supabase } from "../../supabase";
import ConfirmDialog from "../UI/ConfirmDialog";
import Topbar from "../Layout/Topbar";
import { useToast } from "../../context/ToastContext";
import { AppUser, Role } from "../../types";
import { ShieldOff, ShieldCheck, RefreshCw, UserPlus } from "lucide-react";

interface ProfileRow {
  id: string;
  display_name: string;
  role: Role;
  is_blocked: boolean;
}

interface NewUserForm {
  email: string;
  password: string;
  display_name: string;
  role: Role;
}

const EMPTY_NEW_USER: NewUserForm = {
  email: "",
  password: "",
  display_name: "",
  role: "tester",
};

const EDGE_FN = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/super-handler`;

const UsersPanel: React.FC = () => {
  const { user: currentUser } = useAuth();
  const { addToast } = useToast();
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

  const loadUsers = async () => {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, display_name, role, is_blocked")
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

  useEffect(() => { loadUsers(); }, []);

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

  // ── Create new user ───────────────────────────────────────────────────────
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

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="flex-1 flex flex-col">
      <Topbar title="Users" subtitle="Fetched from profiles" />

      <div className="p-6 flex flex-col gap-4 pb-24 md:pb-6">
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

        {/* Table */}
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
      </div>

      {/* ── New User Modal ─────────────────────────────────────────────────── */}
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

      {/* ── Edit Modal ─────────────────────────────────────────────────────── */}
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

      {/* ── Delete Confirm ─────────────────────────────────────────────────── */}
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

export default UsersPanel;