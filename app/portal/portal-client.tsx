"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import AttendanceModule from "@/components/admin/attendance-module";
import ResultsModule from "@/components/admin/results-module";
import ParentView from "@/components/portal/parent-view";
import PasswordForm from "@/components/auth/password-form";
import Tabs from "@/components/admin/tabs";
import "../admin/admin.css";
import "../admin/modules.css";
import "../admin/login/login.css";

function MyClasses({ schoolId }: { schoolId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState<
    | {
        id: string;
        classes: { name: string } | null;
        subjects: { name: string } | null;
      }[]
    | null
  >(null);
  useEffect(() => {
    supabase
      .from("teacher_assignments")
      .select("id, classes(name), subjects(name)")
      .eq("school_id", schoolId)
      .then(({ data }) => setRows((data ?? []) as unknown as typeof rows));
  }, [schoolId, supabase]);
  return (
    <section className="classes-module">
      <div className="admin-panel">
        <div className="panel-heading">
          <div>
            <h2>My classes</h2>
            <p>
              You can only see students and record results for the classes and
              subjects below.
            </p>
          </div>
        </div>
        <div className="student-table-wrap">
          <table className="student-table">
            <thead>
              <tr>
                <th>CLASS</th>
                <th>SUBJECT</th>
              </tr>
            </thead>
            <tbody>
              {rows === null ? (
                <tr>
                  <td colSpan={2} className="student-table-message">
                    Loading…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={2} className="student-table-message">
                    No classes have been assigned to you yet. Please contact the
                    school office.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <b>{r.classes?.name ?? "—"}</b>
                    </td>
                    <td>
                      {r.subjects?.name ?? "All subjects (class teacher)"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

export default function PortalClient({
  schoolId,
  schoolName,
  userEmail,
  roles,
}: {
  schoolId: string;
  schoolName: string;
  userEmail: string;
  roles: string[];
}) {
  const [pwDone, setPwDone] = useState(false);
  const isTeacher = roles.includes("teacher");
  const isParent = roles.includes("parent");

  const tabs = [
    ...(isParent
      ? [
          {
            key: "children",
            label: "My children",
            content: <ParentView schoolId={schoolId} />,
          },
        ]
      : []),
    ...(isTeacher
      ? [
          {
            key: "classes",
            label: "My classes",
            content: <MyClasses schoolId={schoolId} />,
          },
          {
            key: "attendance",
            label: "Attendance",
            content: (
              <AttendanceModule schoolId={schoolId} restrictToAssigned />
            ),
          },
          {
            key: "results",
            label: "Results",
            content: <ResultsModule schoolId={schoolId} restrictToAssigned />,
          },
        ]
      : []),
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
          <small>
            {isTeacher && isParent
              ? "Teacher & parent portal"
              : isTeacher
                ? "Teacher portal"
                : "Parent portal"}
          </small>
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
