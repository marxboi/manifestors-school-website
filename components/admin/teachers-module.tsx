"use client";

import { useState } from "react";
import { Mail } from "lucide-react";
import CrudModule from "./crud-module";
import type { FieldDef } from "@/lib/validation";

const fields: FieldDef[] = [
  {
    name: "full_name",
    label: "Full name",
    type: "text",
    required: true,
    max: 120,
    pattern: /^[\p{L}\p{M}][\p{L}\p{M}'’.\- ]*$/u,
    patternMessage: "Enter a valid name.",
  },
  {
    name: "staff_number",
    label: "Staff number",
    type: "text",
    max: 40,
    pattern: /^[A-Za-z0-9][A-Za-z0-9/_\-]*$/,
    patternMessage:
      "Staff number may only contain letters, numbers, / _ and -.",
  },
  { name: "email", label: "Email address", type: "email" },
  { name: "phone", label: "Phone", type: "tel" },
  {
    name: "status",
    label: "Status",
    type: "select",
    required: true,
    defaultFirst: true,
    options: [
      { value: "active", label: "Active" },
      { value: "inactive", label: "Inactive" },
    ],
  },
];

export default function TeachersModule({ schoolId }: { schoolId: string }) {
  const [busyId, setBusyId] = useState("");
  return (
    <CrudModule
      schoolId={schoolId}
      table="teachers"
      title="Teachers"
      singular="Teacher"
      kicker="STAFF"
      subtitle="Manage teaching staff. Invite a teacher to give them a login for attendance and results."
      select="id, school_id, user_id, staff_number, full_name, email, phone, status"
      order={{ column: "full_name", ascending: true }}
      fields={fields}
      uniqueMessage="A teacher with that staff number or email already exists."
      searchText={(r) =>
        `${r.full_name} ${r.staff_number ?? ""} ${r.email ?? ""}`
      }
      columns={[
        { label: "Name", render: (r) => <b>{r.full_name}</b> },
        { label: "Staff no.", render: (r) => r.staff_number || "—" },
        { label: "Contact", render: (r) => r.email || r.phone || "—" },
        {
          label: "Status",
          render: (r) => <span className="status-tag">{r.status}</span>,
        },
        {
          label: "Login",
          render: (r) => (r.user_id ? "Account linked" : "No login yet"),
        },
      ]}
      rowActions={(row, { reload, notify }) =>
        row.email && row.status === "active" ? (
          <button
            aria-label="Send login invitation"
            title={
              row.user_id ? "Account already linked" : "Send login invitation"
            }
            disabled={busyId === row.id || Boolean(row.user_id)}
            onClick={async () => {
              setBusyId(row.id);
              try {
                const res = await fetch("/api/admin/invite", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ kind: "teacher", teacherId: row.id }),
                });
                const body = (await res.json().catch(() => ({}))) as {
                  message?: string;
                  error?: string;
                };
                notify(
                  body.message ??
                    body.error ??
                    "Could not send the invitation.",
                  !res.ok,
                );
                if (res.ok) await reload();
              } finally {
                setBusyId("");
              }
            }}
          >
            <Mail size={15} />
          </button>
        ) : null
      }
    />
  );
}
