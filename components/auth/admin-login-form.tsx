"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

export default function AdminLoginForm({
  audience = "admin",
}: {
  audience?: "admin" | "portal";
}) {
  const isPortal = audience === "portal";
  const [mode, setMode] = useState<"signin" | "forgot">("signin");
  const [info, setInfo] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (loading) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password, audience }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setError(body?.error ?? "Could not sign in. Please try again.");
        setPassword("");
        setLoading(false);
        return;
      }

      // Reload so the server reads the new session cookie.
      window.location.assign(isPortal ? "/portal" : "/admin");
    } catch {
      setError(
        "Could not reach the server. Check your connection and try again.",
      );
      setLoading(false);
    }
  }

  async function handleForgot(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    setInfo("");
    try {
      const response = await fetch("/api/auth/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      if (response.status === 429)
        setError("Too many requests. Please try again later.");
      else setInfo("If that email has an account, a reset link is on its way.");
    } catch {
      setError(
        "Could not reach the server. Check your connection and try again.",
      );
    }
    setLoading(false);
  }

  return (
    <div className="admin-login-frame">
      <aside className="admin-login-brand-panel">
        <div className="admin-login-brand">
          <img
            src="/images/manifestors-crest.svg"
            alt="Manifestors School crest"
          />
          <span>
            <b>MANIFESTORS</b>
            <small>SCHOOL</small>
          </span>
        </div>

        <div className="admin-login-brand-message">
          <span className="admin-login-eyebrow">
            {isPortal ? "Parent & teacher portal" : "Administrator portal"}
          </span>
          <h2>
            {isPortal
              ? "Together for every learner."
              : "Leading with excellence."}
          </h2>
          <p>
            A dedicated workspace for the people who help our learners thrive.
          </p>
        </div>

        <span className="admin-login-motto">TOTAL EXCELLENCE</span>
      </aside>

      <section
        className="admin-login-content"
        aria-labelledby="admin-login-title"
      >
        <div className="admin-login-heading">
          <span className="admin-login-eyebrow">Secure access</span>
          <h1 id="admin-login-title">
            {mode === "forgot"
              ? "Reset password"
              : isPortal
                ? "Parent & Teacher Login"
                : "Administrator Login"}
          </h1>
          <p>
            {mode === "forgot"
              ? "Enter your email and we will send a reset link."
              : isPortal
                ? "Sign in to view your school records. Portal accounts are created by the school administrator by invitation."
                : "Sign in to manage Manifestors School."}
          </p>
        </div>

        {mode === "forgot" ? (
          <form onSubmit={handleForgot} className="admin-login-form">
            <div className="admin-login-field">
              <label htmlFor="forgot-email">Email address</label>
              <input
                id="forgot-email"
                type="email"
                required
                maxLength={254}
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email address"
              />
            </div>
            {info && <p role="status">{info}</p>}
            {error && (
              <p className="admin-login-error" role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="admin-login-submit"
            >
              {loading ? "Sending..." : "Send reset link"}
            </button>
            <button
              type="button"
              className="admin-login-home-link"
              onClick={() => {
                setMode("signin");
                setError("");
                setInfo("");
              }}
            >
              Back to sign in
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="admin-login-form">
            <div className="admin-login-field">
              <label htmlFor="admin-email">Email address</label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="username"
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email address"
              />
            </div>

            <div className="admin-login-field">
              <label htmlFor="admin-password">Password</label>

              <div className="admin-password-field">
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {error && (
              <p className="admin-login-error" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="admin-login-submit"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
            <button
              type="button"
              className="admin-login-home-link"
              onClick={() => {
                setMode("forgot");
                setError("");
              }}
            >
              Forgot password?
            </button>
          </form>
        )}

        <Link href="/" className="admin-login-home-link">
          Back to homepage
        </Link>
      </section>
    </div>
  );
}
