"use client";

import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { validateNewPassword } from "@/lib/validation";

export default function PasswordForm({
  submitLabel = "Save password",
  onDone,
}: {
  submitLabel?: string;
  onDone: () => void;
}) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const problem = validateNewPassword(password, confirm);
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    const { error: updateError } = await createClient().auth.updateUser({
      password,
    });
    setBusy(false);
    if (updateError) {
      setError(
        "Could not update the password. Choose a different, stronger password.",
      );
      return;
    }
    setPassword("");
    setConfirm("");
    onDone();
  }

  return (
    <form onSubmit={submit} className="admin-login-form">
      <div className="admin-login-field">
        <label htmlFor="new-password">New password</label>
        <input
          id="new-password"
          type="password"
          required
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <div className="admin-login-field">
        <label htmlFor="confirm-password">Confirm password</label>
        <input
          id="confirm-password"
          type="password"
          required
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </div>
      <small>
        At least 12 characters with upper-case, lower-case and a number.
      </small>
      {error && (
        <p className="admin-login-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="admin-login-submit">
        {busy ? "Saving..." : submitLabel}
      </button>
    </form>
  );
}
