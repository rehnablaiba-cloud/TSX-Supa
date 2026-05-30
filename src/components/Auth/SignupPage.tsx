// ── Route: /signup (public — no auth required)
// Add to your router alongside LoginPage:
//   <Route path="/signup" element={<SignupPage />} />
//
import React, { useLayoutEffect, useRef, useState } from "react";
import { useTheme } from "../../context/ThemeContext";
import { supabase } from "../../supabase";
import gsap from "gsap";
import Spinner from "../UI/Spinner";
import {
  TrainFront,
  Eye,
  EyeOff,
  CheckCircle2,
  Mail,
} from "lucide-react";
import type { Role } from "../../types";

const MIN_PASSWORD_LENGTH = 8;

interface SignupPageProps {
  onBack: () => void;
}

const SignupPage: React.FC<SignupPageProps> = ({ onBack }) => {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail]             = useState("");
  const [password, setPassword]       = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword]       = useState(false);
  const [showConfirm, setShowConfirm]         = useState(false);
  const [requestedRole, setRequestedRole]     = useState<Role>("tester");
  const [loading, setLoading]                 = useState(false);
  const [error, setError]                     = useState("");
  const [success, setSuccess]                 = useState(false);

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

  const validate = (): string | null => {
    if (!displayName.trim()) return "Display name is required.";
    if (!email.trim()) return "Email address is required.";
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
      // signUp creates the auth.users row and fires the handle_new_user
      // trigger which inserts a profiles row with status='pending'.
      // The user_metadata fields are used by the trigger to populate
      // display_name and requested_role on the profile.
      const { error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            display_name: displayName.trim(),
            requested_role: requestedRole,
          },
        },
      });

      if (signUpError) throw signUpError;

      setSuccess(true);
    } catch (e: any) {
      setError(e?.message ?? "Something went wrong. Please try again.");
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
          <h1 className="text-2xl font-bold text-t-primary">Request Access</h1>
          <p className="text-t-muted text-sm mt-1">
            Submit a request — an admin will review it
          </p>
        </div>

        {/* ══════════════════════════════════════════════════════════════════
            SUCCESS STATE
        ══════════════════════════════════════════════════════════════════ */}
        {success ? (
          <div className="flex flex-col items-center gap-5 py-2 text-center">
            {/* Step indicators */}
            <div className="flex items-center gap-0 w-full max-w-xs">
              <StepDot done label="Account created" />
              <div className="flex-1 h-px bg-c-brand/40 mx-1" />
              <StepDot done={false} label="Confirm email" />
              <div className="flex-1 h-px border-t border-dashed border-(--border-color) mx-1" />
              <StepDot done={false} label="Admin approval" />
            </div>

            <div
              className="w-14 h-14 rounded-full flex items-center justify-center"
              style={{
                background:
                  "color-mix(in srgb, var(--color-pass) 15%, transparent)",
                border:
                  "1px solid color-mix(in srgb, var(--color-pass) 35%, transparent)",
              }}
            >
              <Mail size={26} className="text-pass" />
            </div>

            <div>
              <p className="font-semibold text-t-primary text-lg">
                Check your email
              </p>
              <p className="text-sm text-t-muted mt-2 leading-relaxed">
                A confirmation link has been sent to{" "}
                <span className="text-t-primary font-medium">{email}</span>.
              </p>
              <p className="text-sm text-t-muted mt-2 leading-relaxed">
                After confirming your email, an admin will review your request and
                grant access. You'll be able to sign in once approved.
              </p>
            </div>

            <div
              className="w-full rounded-xl px-4 py-3 text-left text-sm"
              style={{
                background:
                  "color-mix(in srgb, var(--color-brand) 8%, transparent)",
                border:
                  "1px solid color-mix(in srgb, var(--color-brand) 20%, transparent)",
              }}
            >
              <p className="text-t-muted">
                <span className="text-c-brand font-medium">Tip:</span> Check your
                spam folder if you don't see the email within a few minutes.
              </p>
            </div>

            <button
              type="button"
              onClick={onBack}
              className="btn-ghost text-sm w-full text-center mt-1 py-2.5"
            >
              Back to Sign In
            </button>
          </div>
        ) : (
          /* ══════════════════════════════════════════════════════════════════
              FORM
          ══════════════════════════════════════════════════════════════════ */
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {/* Display Name */}
            <div>
              <label className="block text-xs text-t-muted mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                autoFocus
                autoComplete="name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Jane Smith"
                className="input"
              />
            </div>

            {/* Email */}
            <div>
              <label className="block text-xs text-t-muted mb-1.5">Email</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jane@company.com"
                className="input"
              />
            </div>

            {/* Password */}
            <div>
              <label className="block text-xs text-t-muted mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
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

            {/* Confirm Password */}
            <div>
              <label className="block text-xs text-t-muted mb-1.5">
                Confirm Password
              </label>
              <div className="relative">
                <input
                  type={showConfirm ? "text" : "password"}
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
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

            {/* Requested Role */}
            <div>
              <label className="block text-xs text-t-muted mb-1.5">
                Requested Role
              </label>
              <div className="flex gap-2">
                {(["tester", "admin"] as Role[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRequestedRole(r)}
                    className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-all ${
                      requestedRole === r
                        ? "bg-c-brand/15 text-c-brand border-c-brand/40"
                        : "bg-bg-card border-(--border-color) text-t-muted hover:border-c-brand/25"
                    }`}
                  >
                    {r === "tester" ? "🧪 Tester" : "🛡️ Admin"}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-t-muted mt-1.5">
                The admin may assign a different role upon approval.
              </p>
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
                  background:
                    "color-mix(in srgb, var(--color-fail) 10%, transparent)",
                  border:
                    "1px solid color-mix(in srgb, var(--color-fail) 30%, transparent)",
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
                <><Spinner size={18} /> Submitting…</>
              ) : (
                "Submit Request"
              )}
            </button>

            <p className="text-center text-xs text-t-muted mt-1">
              Already have an account?{" "}
              <button
                type="button"
                onClick={onBack}
                className="text-c-brand hover:underline font-medium"
              >
                Sign in
              </button>
            </p>
          </form>
        )}
      </div>
    </div>
  );
};

// ── Small helper: step indicator dot ──────────────────────────────────────────
const StepDot: React.FC<{ done: boolean; label: string }> = ({ done, label }) => (
  <div className="flex flex-col items-center gap-1">
    <div
      className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
        done
          ? "bg-pass/20 border border-pass/40 text-pass"
          : "bg-bg-card border border-(--border-color) text-t-muted"
      }`}
    >
      {done ? <CheckCircle2 size={14} /> : "○"}
    </div>
    <span className="text-[10px] text-t-muted whitespace-nowrap">{label}</span>
  </div>
);

export default SignupPage;
