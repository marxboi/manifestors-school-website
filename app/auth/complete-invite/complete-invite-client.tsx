"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function CompleteInviteClient() {
  const [message, setMessage] = useState("Verifying your invitation...");
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    let active = true;

    async function complete() {
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const errorCode = hash.get("error_code");
      const errorDescription = hash.get("error_description");

      if (errorCode === "otp_expired" || errorCode === "access_denied") {
        if (active) {
          setExpired(true);
          setMessage(
            errorDescription?.replace(/\+/g, " ") ||
              "This invitation link has expired or has already been used.",
          );
        }
        return;
      }

      const requestedNext = new URLSearchParams(window.location.search).get(
        "next",
      );
      const next = requestedNext === "/portal" ? "/portal" : "/set-password";
      const supabase = createClient();
      const { data, error } = await supabase.auth.getSession();

      if (!active) return;
      if (error || !data.session?.user) {
        setExpired(true);
        setMessage(
          "We couldn't verify this invitation. It may have expired or already been used. Ask the school administrator to issue a new invitation.",
        );
        return;
      }

      window.location.replace(next);
    }

    void complete();
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="admin-login-content" aria-live="polite">
      <div className="admin-login-heading">
        <span className="admin-login-eyebrow">Manifestors School</span>
        <h1>
          {expired
            ? "Invitation link unavailable"
            : "Accepting your invitation"}
        </h1>
        <p>{message}</p>
      </div>
      {expired && (
        <p className="admin-login-error" role="alert">
          For security, invitation links can only be used once and expire.
          Contact the school administrator for a fresh invitation.
        </p>
      )}
    </section>
  );
}
