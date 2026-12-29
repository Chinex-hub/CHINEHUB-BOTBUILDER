import { useState } from "react";
import { Cloud, Loader2, Lock, MailCheck, Settings } from "lucide-react";
import { missingFirebaseClientVars } from "../../lib/firebaseClient";
import type { AppView } from "../../types/bot";
import { useAuth } from "./AuthContext";

type AuthMode = "login" | "register" | "reset";

interface CloudAuthViewProps {
  onNavigateApp: (view: AppView) => void;
}

export function CloudAuthView({ onNavigateApp }: CloudAuthViewProps) {
  const { firebaseConfigured, login, register, resetPassword } = useAuth();

  const [mode, setMode] = useState<AuthMode>("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function switchMode(next: AuthMode) {
    setMode(next);
    setError(null);
    setSuccess(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (mode === "register") {
      if (password.length < 6) {
        setError("Password must be at least 6 characters long.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    } else if (mode === "login" && !password) {
      setError("Please enter your password.");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(cleanEmail, password);
        setSuccess("Signed in successfully. Loading CHINEX CLOUD...");
      } else if (mode === "register") {
        await register(cleanEmail, password, displayName);
        setSuccess(
          "Account created. A verification email has been sent to your inbox — please verify your email."
        );
      } else {
        await resetPassword(cleanEmail);
        setSuccess(
          "Password reset instructions have been sent if an account exists for that email."
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-[540px] space-y-5">
      <div className="space-y-1.5">
        <div className="flex items-center gap-2.5">
          <Cloud className="w-6 h-6 text-[#4A0D6B] shrink-0" />
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Sign In to CHINEX CLOUD
          </h1>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          CHINEX CLOUD requires an authenticated account. The Indicator Builder, AI Idea Builder,
          and My Bots remain free to use without signing in.
        </p>
      </div>

      {!firebaseConfigured ? (
        <section className="bg-white border border-slate-200/90 rounded-lg p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-2.5 text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-4 py-3 text-xs leading-relaxed">
            <Settings className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">Firebase Authentication is not configured yet.</p>
              <p>
                Add the required public Firebase environment variables in your hosting settings (or
                local <code className="font-mono">.env</code>) and rebuild to enable sign-in:
              </p>
              <ul className="font-mono text-[11px] list-disc pl-4 pt-1 space-y-0.5">
                {missingFirebaseClientVars.map((v) => (
                  <li key={v}>{v}</li>
                ))}
              </ul>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateApp("builder")}
            className="inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-[#45A852] hover:bg-[#388E43] rounded-md transition-colors whitespace-nowrap"
          >
            Back to Indicator Builder
          </button>
        </section>
      ) : (
        <section className="bg-white border border-slate-200/90 rounded-lg overflow-hidden">
          {/* Mode Tabs */}
          <div className="flex items-center gap-1 p-1.5 bg-slate-50 border-b border-slate-200">
            {(
              [
                { id: "login", label: "Sign In" },
                { id: "register", label: "Create Account" },
                { id: "reset", label: "Reset Password" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchMode(tab.id)}
                className={`flex-1 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  mode === tab.id
                    ? "bg-white text-[#4A0D6B] shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
            {mode === "register" && (
              <div>
                <label
                  htmlFor="auth-display-name"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Display Name (Optional)
                </label>
                <input
                  id="auth-display-name"
                  type="text"
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name or trader alias"
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#4A0D6B]/25 focus:border-[#4A0D6B]"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#4A0D6B]/25 focus:border-[#4A0D6B]"
              />
            </div>

            {mode !== "reset" && (
              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "register" ? "Minimum 6 characters" : "Enter your password"}
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#4A0D6B]/25 focus:border-[#4A0D6B]"
                />
              </div>
            )}

            {mode === "register" && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Confirm Password
                </label>
                <input
                  id="auth-confirm-password"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#4A0D6B]/25 focus:border-[#4A0D6B]"
                />
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 text-red-800 rounded-md px-3.5 py-2.5 text-xs leading-relaxed"
              >
                {error}
              </div>
            )}

            {success && (
              <div className="flex items-start gap-2 bg-green-50 border border-green-200 text-green-900 rounded-md px-3.5 py-2.5 text-xs leading-relaxed">
                <MailCheck className="w-4 h-4 text-[#45A852] shrink-0 mt-0.5" />
                <span>{success}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#4A0D6B] hover:bg-[#380754] disabled:opacity-60 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {mode === "login"
                      ? "Signing In..."
                      : mode === "register"
                        ? "Creating Account..."
                        : "Sending Reset Link..."}
                  </span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>
                    {mode === "login"
                      ? "Sign In to CHINEX CLOUD"
                      : mode === "register"
                        ? "Create Cloud Account"
                        : "Send Reset Email"}
                  </span>
                </>
              )}
            </button>

            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              {mode === "login" ? (
                <>
                  <button
                    type="button"
                    onClick={() => switchMode("reset")}
                    className="text-[#2572B8] hover:underline font-medium"
                  >
                    Forgot password?
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode("register")}
                    className="text-[#4A0D6B] hover:underline font-medium"
                  >
                    Need an account? Register
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className="text-[#2572B8] hover:underline font-medium"
                >
                  Back to Sign In
                </button>
              )}
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
