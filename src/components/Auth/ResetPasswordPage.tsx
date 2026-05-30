// ── Route: /reset-password (public — no auth required)
// Add to your router:
//   <Route path="/reset-password" element={<ResetPasswordPage />} />
//
// This page handles the landing from Supabase's password-reset email link.
// Supabase auto-processes the URL token and fires onAuthStateChange with
// event = 'PASSWORD_RECOVERY', which this page listens for.
//
import React, { useLayoutEffect, useEffect, useRef, useState } from "react";
import { useTheme } from "../../context/ThemeContext";
import { supabase } from "../../supabase";
import gsap from "gsap";
import Spinner from "../UI/Spinner";
import { TrainFront, Eye, EyeOff, CheckCircle2, AlertCircle } from "lucide-react";

const MIN_PASSWORD_LENGTH = 8;

interface ResetPasswordPageProps {
  onDone: () => void;
}

const ResetPasswordPage: React.FC<ResetPasswordPageProps> = ({ onDone }) => {
  const [password, setPassword]       = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword]       = useState(false);
  const [showConfirm, setShowConfirm]         = useState(false);
  const [loading, setLoading]                 = useState(false);
  const [error, setError]                     = useState("");
  const [success, setSuccess]                 = useState(false);

  // readyToReset = Supabase has confirmed we're in a valid recovery session
  const [readyToReset, setReadyToReset] = useState(false);
  const [sessionChecked, setSessionChecked] = useState(false);

  const cardRef = useRef<HTMLDivElement>(null);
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

  // ── Detect the PASSWORD_RECOVERY session ────────────────────────────────────
  // Supabase exchanges the URL code → session and fires onAuthStateChange.
  // We also check getSession() in case the component mounts after the event.
  useEffect(() => {
    // Check if already in a recovery session (component mounted after event fired)
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setReadyToReset(true);
      setSessionChecked(true);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (event === "PASSWORD_RECOVERY" && session) {
          setReadyToReset(true);
          setSessionChecked(true);
        }
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  // Sign out the recovery session if user abandons the reset
  const handleBack = async () => {
    await supabase.auth.signOut();
    onDone();
  };

  const validate = (): string | null => {
    if (password.length < MIN_PASSWORD_LENGTH)
      return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
    if (password !== confirmPassword) return "Passwords do not match.";
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);

    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });

      if (updateError) throw updateError;

      setSuccess(true);

      // Sign out after reset — user must log in fresh with the new password.
      // Short delay so the success message is briefly visible.
      setTimeout(async () => {
        await supabase.auth.signOut();
      }, 2000);
    } catch (e: any) {
      setError(e?.message ?? "Failed to update password. Please try again.");
    }

    setLoading(false);
  };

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

        {/* Header */}
        <div className="flex flex-col items-center mb-8">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3"
            style={{ backgroundColor: "var(--color-brand)" }}
          >
            <TrainFront size={28} strokeWidth={2} color="#ffffff" />
          </div>
          <h1 className="text-2xl font-bold text-t-primary">New Password</h1>
          <p className="text-t-muted text-sm mt-1">Set a new password for your account</p>
        </div>

        {/* ══════════════════════════════════════════════════════════════════
            SUCCESS STATE
        ══════════════════════════════════════════════════════════════════ */}
        {success ? (
          <div className="flex flex-col items-center gap-5 py-2 text-center">
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center"
              style={{
                background: "color-mix(in srgb, var(--color-pass) 15%, transparent)",
                border: "1px solid color-mix(in srgb, var(--color-pass) 35%, transparent)",
              }}
            >
              <CheckCircle2 size={26} className="text-pass" />
            </div>
            <div>
              <p className="font-semibold text-t-primary text-lg">Password updated</p>
              <p className="text-sm text-t-muted mt-2">
                Your password has been changed successfully.
                <br />
                Redirecting you to sign in…
              </p>
            </div>
            <button
              type="button"
              onClick={onDone}
              className="btn-primary text-(--bg-surface) w-full text-center py-2.5 text-sm mt-2"
            >
              Go to Sign In
            </button>
          </div>
        ) : !sessionChecked ? (
          /* ── Waiting for session to be established ── */
          <div className="flex flex-col items-center gap-3 py-6 text-t-muted">
            <Spinner size={24} />
            <p className="text-sm">Verifying reset link…</p>
          </div>
        ) : !readyToReset ? (
          /* ── Invalid / expired link ── */
          <div className="flex flex-col items-center gap-5 py-2 text-center">
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center"
              style={{
                background: "color-mix(in srgb, var(--color-fail) 12%, transparent)",
                border: "1px solid color-mix(in srgb, var(--color-fail) 30%, transparent)",
              }}
            >
              <AlertCircle size={26} className="text-fail" />
            </div>
            <div>
              <p className="font-semibold text-t-primary">Link expired or invalid</p>
              <p className="text-sm text-t-muted mt-2">
                This password reset link has expired or is no longer valid.
                <br />
                Please request a new one.
              </p>
            </div>
            <button
              type="button"
              onClick={onDone}
              className="btn-primary text-(--bg-surface) w-full text-center py-2.5 text-sm mt-2"
            >
              Back to Sign In
            </button>
          </div>
        ) : (
          /* ══════════════════════════════════════════════════════════════════
              RESET FORM
          ══════════════════════════════════════════════════════════════════ */
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label className="block text-xs text-t-muted mb-1.5">
                New Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  autoFocus
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 8 characters"
                  className="input pr-10"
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

            <div>
              <label className="block text-xs text-t-muted mb-1.5">
                Confirm New Password
              </label>
              <div className="relative">
                <input
                  type={showConfirm ? "text" : "password"}
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className={`input pr-10 ${
                    confirmPassword && confirmPassword !== password
                      ? "border-fail/50 focus:border-fail"
                      : ""
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-t-muted hover:text-t-primary transition"
                  tabIndex={-1}
                >
                  {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {confirmPassword && confirmPassword !== password && (
                <p className="text-[11px] text-fail mt-1">
                  Passwords don't match
                </p>
              )}
            </div>

            {/* Error box */}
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

            <button
              type="submit"
              disabled={loading}
              className="btn-primary text-(--bg-surface) flex items-center justify-center gap-2 mt-2 min-h-[48px] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <><Spinner size={18} /> Updating…</>
              ) : (
                "Set New Password"
              )}
            </button>

            <button
              type="button"
              onClick={handleBack}
              className="btn-ghost text-sm w-full text-center py-2.5"
            >
              Back to Sign In
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default ResetPasswordPage;
