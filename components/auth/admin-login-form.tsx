"use client";

import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

export default function AdminLoginForm() {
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
      const supabase = createClient();

      const { error: loginError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (loginError) {
        setError(loginError.message);
        setLoading(false);
        return;
      }

      // Reload the application so the server can read the new session.
      window.location.assign("/admin");
    } catch (err) {
      console.error("Administrator login error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );

      setLoading(false);
    }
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
          <span className="admin-login-eyebrow">Administrator portal</span>
          <h2>Leading with excellence.</h2>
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
          <h1 id="admin-login-title">Administrator Login</h1>
          <p>Sign in to manage Manifestors School.</p>
        </div>

        <form onSubmit={handleLogin} className="admin-login-form">
          <div className="admin-login-field">
            <label htmlFor="admin-email">Email address</label>
            <input
              id="admin-email"
              type="email"
              required
              autoComplete="username"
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
        </form>

        <Link href="/" className="admin-login-home-link">
          Back to homepage
        </Link>
      </section>
    </div>
  );
}
