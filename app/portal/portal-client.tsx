"use client";

import { useState } from "react";
import ParentView from "@/components/portal/parent-view";
import PasswordForm from "@/components/auth/password-form";
import Tabs from "@/components/admin/tabs";
// @ts-ignore CSS side-effect imports are handled by Next.js.
import "../admin/admin.css";
// @ts-ignore CSS side-effect imports are handled by Next.js.
import "../admin/modules.css";
// @ts-ignore CSS side-effect imports are handled by Next.js.
import "../admin/login/login.css";

export default function PortalClient({
  schoolId,
  schoolName,
  userEmail,
}: {
  schoolId: string;
  schoolName: string;
  userEmail: string;
}) {
  const [pwDone, setPwDone] = useState(false);

  const tabs = [
    {
      key: "children",
      label: "My children",
      content: <ParentView schoolId={schoolId} />,
    },
    {
      key: "account",
      label: "Account",
      content: (
        <div className="admin-panel guardian-form">
          <p>
            Signed in as <b>{userEmail}</b>
          </p>
          {pwDone && (
            <div className="student-notice" role="status">
              Password changed.
            </div>
          )}
          <PasswordForm
            submitLabel="Change password"
            onDone={() => setPwDone(true)}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="portal-shell">
      <header className="portal-top">
        <img src="/images/manifestors-crest.svg" alt="" />
        <span className="portal-title">
          <b>{schoolName}</b>
          <small>Parent portal</small>
        </span>
        <button
          className="export-button"
          onClick={async () => {
            await fetch("/api/auth/logout", { method: "POST" });
            window.location.assign("/portal/login");
          }}
        >
          Sign out
        </button>
      </header>
      <main className="portal-body">
        <Tabs tabs={tabs} />
      </main>
    </div>
  );
}
