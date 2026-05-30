import React, { useLayoutEffect, useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { supabase } from "../../supabase";
import gsap from "gsap";
import Spinner from "../UI/Spinner";
import { TrainFront, Eye, EyeOff, ArrowLeft, Mail } from "lucide-react";

const MAX_ATTEMPTS = 5; // single source of truth — match your DB cap

type View = "login" | "forgot";

interface LoginPageProps {
  onRequestAccess: () => void;
}

const LoginPage: React.FC<LoginPageProps> = ({ onRequestAccess }) => {
  // ── Login state ─────────────────────────────────────────────────────────────
  const [view, setView]               = useState<View>("login");
  const [email, setEmail]             = useState("");
  const [password, setPassword]       = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError]             = useState("");
  const [loading, setLoading]         = useState(false);
  const [remaining, setRemaining]     = useState<number | null>(null);
  const [blockedUntil, setBlockedUntil] = useState<Date | null>(null);

  // ── Forgot-password state ───────────────────────────────────────────────────
  const [forgotEmail, setForgotEmail]   = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotSent, setForgotSent]     = useState(false);

  const cardRef = useRef<HTMLDivElement>(null);
  const { signIn } = useAuth();
  const { theme } = useTheme();

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(
        cardRef.current,
        { opacity: 0, y: 40, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.7, ease: "back.out(1.4)" }
      );
    });
    return () => ctx.revert();
  }, []);

  // Animate card on view switch
  useEffect(() => {
    if (!cardRef.current) return;
    gsap.fromTo(
      cardRef.current,
      { opacity: 0.4, x: view === "forgot" ? 20 : -20 },
      { opacity: 1, x: 0, duration: 0.35, ease: "power2.out" }
    );
    setError("");
  }, [view]);

  // Ticks every second so button + error both count down live
  useEffect(() => {
    if (!blockedUntil) return;
    const interval = setInterval(() => {
      if (new Date() >= blockedUntil) {
        setBlockedUntil(null);
        setError("");
        setRemaining(null);
      } else {
        const s = Math.ceil((blockedUntil.getTime() - Date.now()) / 1000);
        setError(`Too many attempts. Try again in ${s}s.`);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [blockedUntil]);

  const isBlocked = blockedUntil !== null && new Date() < blockedUntil;

  const getBlockedSecondsLeft = () => {
    if (!blockedUntil) return 0;
    return Math.max(0, Math.ceil((blockedUntil.getTime() - Date.now()) / 1000));
  };

  // ── Login submit ─────────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (isBlocked) {
      setError(`Too many attempts. Try again in ${getBlockedSecondsLeft()}s.`);
      return;
    }

    setLoading(true);

    try {
      // ── Step 1: rate-gate check ──────────────────────────────────────────
      const { data: gateData, error: gateError } = await supabase.rpc(
        "record_login_attempt",
        { p_email: email.toLowerCase().trim() }
      );

      if (gateError) throw gateError;

      const gate = gateData as {
        allowed: boolean;
        remaining: number;
        blocked_until: string | null;
      };

      if (!gate.allowed) {
        const until = gate.blocked_until ? new Date(gate.blocked_until) : null;
        const secsLeft = until
          ? Math.max(0, Math.ceil((until.getTime() - Date.now()) / 1000))
          : 0;
        setBlockedUntil(until);
        setRemaining(0);
        setError(`Too many attempts. Try again in ${secsLeft}s.`);
        setLoading(false);
        return;
      }

      // ── Step 2: sign in ──────────────────────────────────────────────────
      const { error: signInError } = await signIn(email, password);

      if (signInError) {
        setRemaining(gate.remaining);
        setError(
          gate.remaining === 0
            ? "Account temporarily blocked. Try again in 5 minutes."
            : gate.remaining === 1
            ? "Invalid credentials. You have 1 attempt left."
            : `Invalid email or password. ${gate.remaining} attempts remaining.`
        );
      } else {
        // ── Step 3: account status check ──────────────────────────────────
        // Fetch the profile immediately after auth succeeds and check both
        // the admin-managed block flag AND the approval status.
        // AuthContext also enforces this in handleSession, but we check here
        // too so we can show a specific, readable error message.
        const { data: { user: authUser } } = await supabase.auth.getUser();
        const userId = authUser?.id ?? "";

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("is_blocked, status")
          .eq("id", userId)
          .single();

        if (profileError) {
          // Profile fetch failed — still let them in rather than locking out
          // on a transient DB error. AuthContext will re-enforce on load.
          console.warn("Could not verify account status:", profileError.message);
        } else if (profile?.is_blocked) {
          await supabase.auth.signOut();
          setError("Your account has been blocked. Please contact an administrator.");
          setLoading(false);
          return;
        } else if (profile?.status === "pending") {
          // Credentials are correct but account awaits admin approval.
          // Sign back out — they can't access the app yet.
          await supabase.auth.signOut();
          setError(
            "Your account is pending admin approval. You'll receive access once an admin reviews your request."
          );
          setLoading(false);
          return;
        } else if (profile?.status === "rejected") {
          await supabase.auth.signOut();
          setError(
            "Your account request was not approved. Please contact an administrator for assistance."
          );
          setLoading(false);
          return;
        }

        // ── Step 4: successful login cleanup ─────────────────────────────
        setRemaining(null);
        await supabase.rpc("clear_login_attempts", {
          p_email: email.toLowerCase().trim(),
        });
      }
    } catch {
      setError("Something went wrong. Please try again.");
    }

    setLoading(false);
  };

  // ── Forgot password submit ───────────────────────────────────────────────────
  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) {
      setError("Please enter your email address.");
      return;
    }
    setForgotLoading(true);
    setError("");
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        forgotEmail.trim(),
        { redirectTo: `${window.location.origin}/reset-password` }
      );
      if (resetError) throw resetError;
      setForgotSent(true);
    } catch (e: any) {
      setError(e?.message ?? "Failed to send reset email. Please try again.");
    }
    setForgotLoading(false);
  };

  // ── Shared error box ─────────────────────────────────────────────────────────
  const ErrorBox = () => (
    <div
      className={`overflow-hidden transition-all duration-300 ease-in-out ${
        error ? "max-h-24 opacity-100" : "max-h-0 opacity-0"
      }`}
    >
      <div
        className="text-sm px-4 py-3 rounded-xl"
        style={{
          background: "color-mix(in srgb, var(--color-fail) 10%, transparent)",
          border: "1px solid color-mix(in srgb, var(--color-fail) 30%, transparent)",
          color: "var(--color-fail)",
        }}
      >
        {error}
      </div>
    </div>
  );

  return (
    <div className="grad-bg min-h-screen flex items-center justify-center p-4">
      <div
        className={`pointer-events-none fixed inset-0 shimmer transform-gpu ${
          theme === "light" ? "opacity-50" : "opacity-30"
        }`}
      />

      <div
        ref={cardRef}
        className="glass-frost rounded-3xl p-8 w-full max-w-md shadow-2xl relative overflow-hidden"
      >
        <div
          className={`absolute inset-0 shimmer pointer-events-none transform-gpu ${
            theme === "light" ? "opacity-20" : "opacity-10"
          }`}
        />

        {/* ── Header ─────────────────────────────────────────────────────── */}
        <div className="flex flex-col items-center mb-8">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3"
            style={{ backgroundColor: "var(--color-brand)" }}
          >
            <TrainFront size={28} strokeWidth={2} color="#ffffff" />
          </div>
          <h1 className="text-2xl font-bold text-t-primary">TestPro</h1>
          <p className="text-t-muted text-sm mt-1">
            {view === "login"
              ? "Test Execution Management System"
              : "Password Reset"}
          </p>
        </div>

        {/* ══════════════════════════════════════════════════════════════════
            LOGIN VIEW
        ══════════════════════════════════════════════════════════════════ */}
        {view === "login" && (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label className="block text-xs text-t-muted mb-1.5">Email</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="input"
                disabled={isBlocked}
              />
            </div>

            <div>
              <label className="block text-xs text-t-muted mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input pr-10"
                  disabled={isBlocked}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-t-muted hover:text-t-primary transition"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Forgot password link */}
            <div className="flex justify-end -mt-1">
              <button
                type="button"
                onClick={() => setView("forgot")}
                className="text-xs text-t-muted hover:text-c-brand transition-colors"
              >
                Forgot password?
              </button>
            </div>

            {remaining !== null &&
              remaining < MAX_ATTEMPTS &&
              remaining > 0 &&
              !isBlocked && (
                <p className="text-[11px] text-t-muted">
                  {remaining} attempt{remaining !== 1 ? "s" : ""} remaining
                </p>
              )}

            <ErrorBox />

            <button
              type="submit"
              disabled={loading || isBlocked}
              className="btn-primary text-(--bg-surface) flex items-center justify-center gap-2 mt-2 min-h-[48px] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <><Spinner size={18} /> Signing in…</>
              ) : isBlocked ? (
                `Blocked — ${getBlockedSecondsLeft()}s`
              ) : (
                "Sign In"
              )}
            </button>

            <p className="text-center text-xs text-t-muted mt-1">
              Don't have an account?{" "}
              <button
                type="button"
                onClick={onRequestAccess}
                className="text-c-brand hover:underline font-medium"
              >
                Request access
              </button>
            </p>
          </form>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            FORGOT PASSWORD VIEW
        ══════════════════════════════════════════════════════════════════ */}
        {view === "forgot" && (
          <div className="flex flex-col gap-4">
            {forgotSent ? (
              /* ── Success state ── */
              <div className="flex flex-col items-center gap-4 py-4 text-center">
                <div
                  className="w-12 h-12 rounded-full flex items-center justify-center"
                  style={{
                    background:
                      "color-mix(in srgb, var(--color-pass) 15%, transparent)",
                    border:
                      "1px solid color-mix(in srgb, var(--color-pass) 30%, transparent)",
                  }}
                >
                  <Mail size={22} className="text-pass" />
                </div>
                <div>
                  <p className="font-semibold text-t-primary">Check your inbox</p>
                  <p className="text-sm text-t-muted mt-1">
                    A password reset link has been sent to{" "}
                    <span className="text-t-primary font-medium">{forgotEmail}</span>.
                    <br />
                    The link expires in 1 hour.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setView("login");
                    setForgotSent(false);
                    setForgotEmail("");
                  }}
                  className="btn-ghost text-sm w-full mt-2"
                >
                  Back to Sign In
                </button>
              </div>
            ) : (
              /* ── Email form ── */
              <form onSubmit={handleForgotPassword} className="flex flex-col gap-4">
                <p className="text-sm text-t-muted">
                  Enter the email address associated with your account and we'll
                  send you a link to reset your password.
                </p>

                <div>
                  <label className="block text-xs text-t-muted mb-1.5">Email</label>
                  <input
                    type="email"
                    required
                    autoFocus
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="input"
                  />
                </div>

                <ErrorBox />

                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="btn-primary text-(--bg-surface) flex items-center justify-center gap-2 min-h-[48px] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {forgotLoading ? (
                    <><Spinner size={18} /> Sending…</>
                  ) : (
                    "Send Reset Link"
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setView("login")}
                  className="btn-ghost text-sm flex items-center justify-center gap-1.5"
                >
                  <ArrowLeft size={14} />
                  Back to Sign In
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default LoginPage;
