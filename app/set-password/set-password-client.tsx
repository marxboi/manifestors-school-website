"use client";

import PasswordForm from "@/components/auth/password-form";

export default function SetPasswordClient() {
  return (
    <div className="admin-login-frame">
      <section
        className="admin-login-content"
        aria-labelledby="set-password-title"
      >
        <div className="admin-login-heading">
          <span className="admin-login-eyebrow">Secure access</span>
          <h1 id="set-password-title">Create your password</h1>
          <p>
            Choose a password to finish setting up your Manifestors School
            account.
          </p>
        </div>
        <PasswordForm
          submitLabel="Save and continue"
          onDone={() => window.location.assign("/portal")}
        />
      </section>
    </div>
  );
}
