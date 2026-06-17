import React, { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "../supabase";

export interface AuthUser {
  id: string;
  email: string;
  display_name: string;
  role?: "admin" | "tester" | string;
}

interface AuthCtx {
  isLoading: boolean;
  isAuthenticated: boolean;
  user: AuthUser | null;
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>({} as AuthCtx);

// ── Profile loader ─────────────────────────────────────────────────────────────
// Returns null for any case that must terminate the session:
//   • disabled        — legacy hard-disable flag
//   • is_blocked      — admin-managed block (set via UsersPanel toggle)
//   • status=pending  — account not yet approved by admin
//   • status=rejected — account request was declined
//
// handleSession treats null as "sign out immediately".
// LoginPage independently shows a user-readable reason BEFORE this fires,
// so the UX is informative even though both paths call signOut().
const loadProfile = async (
  user_id: string,
  email: string
): Promise<AuthUser | null> => {
  const { data } = await supabase
    .from("profiles")
    .select("display_name, role, disabled, is_blocked, status")
    .eq("id", user_id)
    .single();

  // Hard gates — any of these returns null → session is terminated
  if (data?.disabled || data?.is_blocked) return null;

  // Status gate — null status means pre-migration row (treat as approved)
  const status = data?.status ?? "approved";
  if (status !== "approved") return null;

  return {
    id: user_id,
    email,
    display_name: data?.display_name ?? email,
    role: data?.role ?? "tester",
  };
};

// ── Update logged_in ───────────────────────────────────────────────────────────
// Exported so ActiveLockContext can call it during heartbeat.
// Fires the Postgres trigger that cleans stale test_locks.
export const updateLoggedIn = async (user_id: string) => {
  const { error } = await supabase
    .from("profiles")
    .update({ logged_in: new Date().toISOString() })
    .eq("id", user_id);

  if (error) {
    console.warn("[AuthContext] Failed to update logged_in:", error.message);
  } else {
    console.log("[AuthContext] logged_in updated → stale lock trigger fired");
  }
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);

  // FIX: Do NOT set a temporary user with a guessed role before the profile
  // loads. The previous code set defaultRole:"tester" immediately, causing a
  // brief window where admins were treated as testers by any component that
  // rendered during the background fetch (could hide admin UI or let
  // role-gated checks pass incorrectly).
  //
  // isLoading stays true until loadProfile resolves — the spinner covers the
  // gap so there is no visible flash.
  //
  // NOTE on is_blocked / status: loadProfile returns null for disabled,
  // is_blocked, pending, and rejected accounts. handleSession signs out on
  // null, so these users never reach the app regardless of how the session
  // was established. LoginPage shows a specific readable message for each case
  // via its own post-signIn profile check, but this is the authoritative
  // enforcement layer.
  const handleSession = async (sessionUser: {
    id: string;
    email?: string | null;
  }) => {
    const profile = await loadProfile(sessionUser.id, sessionUser.email ?? "");

    if (!profile) {
      await supabase.auth.signOut();
      setUser(null);
      return;
    }

    // Immediate update on login → fires stale lock trigger
    await updateLoggedIn(sessionUser.id);

    setUser(profile);
  };

  // ── Periodic logged_in refresh while user is active ────────────────────────
  // Runs every 5 min (was 2 min — stale-lock window remains <10 min since the
  // trigger threshold is 10 min). Skipped entirely while the tab is hidden;
  // fires immediately when the user returns to the tab so the clock resets.
  useEffect(() => {
    if (!user) return;

    const id = user.id;

    const interval = setInterval(() => {
      // Skip while the tab is backgrounded — no point pinging the DB when the
      // user isn't there. The visibilitychange handler below covers the gap.
      if (document.visibilityState === "hidden") return;
      updateLoggedIn(id);
    }, 5 * 60 * 1000); // ← 5 min (was 2 min; ~60% fewer writes)

    // Fire immediately on tab return so the logged_in timestamp stays fresh
    // even after a long background period.
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        updateLoggedIn(id);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [user?.id]);

  useEffect(() => {
    // getSession is local (reads from storage) — no network call
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        handleSession(session.user).finally(() => setIsLoading(false));
      } else {
        setIsLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        handleSession(session.user).finally(() => setIsLoading(false));
      } else {
        setUser(null);
        setIsLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const signIn = async (
    email: string,
    password: string
  ): Promise<{ error?: string }> => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) return { error: error.message };
    return {};
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
  };

  return (
    <Ctx.Provider
      value={{ isLoading, isAuthenticated: !!user, user, signIn, signOut }}
    >
      {children}
    </Ctx.Provider>
  );
};

export const useAuth = () => useContext(Ctx);