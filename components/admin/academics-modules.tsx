"use client";

import { CheckCircle2 } from "lucide-react";
import CrudModule from "./crud-module";
import { createClient } from "@/lib/supabase/client";
import type { FieldDef } from "@/lib/validation";
import { ACADEMIC_TERM_NAMES } from "@/lib/academic-terms";

export function SubjectsModule({ schoolId }: { schoolId: string }) {
  const fields: FieldDef[] = [
    {
      name: "name",
      label: "Subject name",
      type: "text",
      required: true,
      max: 80,
      placeholder: "e.g. Mathematics",
    },
    {
      name: "code",
      label: "Code",
      type: "text",
      max: 20,
      placeholder: "e.g. MTH",
    },
  ];
  return (
    <CrudModule
      schoolId={schoolId}
      table="subjects"
      title="Subjects"
      singular="Subject"
      kicker="ACADEMICS"
      select="id, school_id, name, code"
      order={{ column: "name", ascending: true }}
      fields={fields}
      uniqueMessage="That subject already exists."
      columns={[
        { label: "Subject", render: (r) => <b>{r.name}</b> },
        { label: "Code", render: (r) => r.code || "—" },
      ]}
    />
  );
}

export function AssignmentsModule({ schoolId }: { schoolId: string }) {
  const fields: FieldDef[] = [
    {
      name: "teacher_id",
      label: "Teacher",
      type: "select",
      required: true,
      optionsFrom: "teachers",
    },
    {
      name: "class_id",
      label: "Class",
      type: "select",
      required: true,
      optionsFrom: "classes",
    },
    {
      name: "subject_id",
      label: "Subject (leave empty for class teacher)",
      type: "select",
      optionsFrom: "subjects",
    },
  ];
  return (
    <CrudModule
      schoolId={schoolId}
      table="teacher_assignments"
      title="Teacher assignments"
      singular="Assignment"
      kicker="STAFF"
      subtitle="A teacher can only see students, mark attendance and enter results for the classes and subjects assigned here. A blank subject makes them the class teacher (all subjects)."
      select="id, school_id, teacher_id, class_id, subject_id, teachers(full_name), classes(name), subjects(name)"
      order={{ column: "created_at", ascending: false }}
      fields={fields}
      canEdit={false}
      uniqueMessage="That assignment already exists."
      lookups={{
        teachers: {
          table: "teachers",
          select: "id, full_name",
          label: (r) => r.full_name,
          order: { column: "full_name", ascending: true },
          filter: (q) => q.eq("status", "active"),
        },
        classes: {
          table: "classes",
          select: "id, name, section",
          label: (r) => r.name,
          order: { column: "name", ascending: true },
        },
        subjects: {
          table: "subjects",
          select: "id, name",
          label: (r) => r.name,
          order: { column: "name", ascending: true },
        },
      }}
      searchText={(r) =>
        `${r.teachers?.full_name} ${r.classes?.name} ${r.subjects?.name ?? ""}`
      }
      columns={[
        {
          label: "Teacher",
          render: (r) => <b>{r.teachers?.full_name ?? "—"}</b>,
        },
        { label: "Class", render: (r) => r.classes?.name ?? "—" },
        {
          label: "Subject",
          render: (r) => r.subjects?.name ?? "All subjects (class teacher)",
        },
      ]}
    />
  );
}

export function SessionsModule({ schoolId }: { schoolId: string }) {
  const fields: FieldDef[] = [
    {
      name: "name",
      label: "Session name",
      type: "text",
      required: true,
      max: 40,
      placeholder: "e.g. 2026/2027",
      pattern: /^[A-Za-z0-9/ \-]+$/,
    },
    { name: "starts_on", label: "Starts on", type: "date" },
    { name: "ends_on", label: "Ends on", type: "date" },
  ];
  return (
    <CrudModule
      schoolId={schoolId}
      table="academic_sessions"
      title="Academic sessions"
      singular="Session"
      kicker="ACADEMICS"
      select="id, school_id, name, starts_on, ends_on, is_current"
      order={{ column: "starts_on", ascending: false }}
      fields={fields}
      uniqueMessage="That session already exists."
      columns={[
        { label: "Session", render: (r) => <b>{r.name}</b> },
        {
          label: "Dates",
          render: (r) =>
            r.starts_on ? `${r.starts_on} → ${r.ends_on ?? "…"}` : "—",
        },
        {
          label: "Current",
          render: (r) =>
            r.is_current ? <span className="status-tag">Current</span> : "—",
        },
      ]}
      rowActions={(row, { reload, notify }) => (
        <button
          aria-label="Set as current session"
          title="Set as current session"
          disabled={row.is_current}
          onClick={async () => {
            const { error } = await createClient().rpc("set_current_session", {
              target: row.id,
            });
            notify(
              error
                ? "Could not change the current session."
                : "Current session updated.",
              Boolean(error),
            );
            if (!error) await reload();
          }}
        >
          <CheckCircle2 size={15} />
        </button>
      )}
    />
  );
}

export function TermsModule({ schoolId }: { schoolId: string }) {
  const fields: FieldDef[] = [
    {
      name: "session_id",
      label: "Session",
      type: "select",
      required: true,
      defaultFirst: true,
      optionsFrom: "sessions",
    },
    {
      name: "name",
      label: "Term",
      type: "select",
      required: true,
      defaultFirst: true,
      options: ACADEMIC_TERM_NAMES.map((t) => ({
        value: t,
        label: t,
      })),
    },
    { name: "starts_on", label: "Starts on", type: "date" },
    { name: "ends_on", label: "Ends on", type: "date" },
  ];
  return (
    <CrudModule
      schoolId={schoolId}
      table="terms"
      title="Terms"
      singular="Term"
      kicker="ACADEMICS"
      subtitle="Each session includes First, Second and Third Terms. Set their dates and choose the current term here."
      select="id, school_id, session_id, name, starts_on, ends_on, is_current, academic_sessions(name)"
      order={{ column: "created_at", ascending: false }}
      fields={fields}
      showAdd={false}
      canDelete={false}
      uniqueMessage="That term already exists for the session."
      lookups={{
        sessions: {
          table: "academic_sessions",
          select: "id, name",
          label: (r) => r.name,
          order: { column: "starts_on", ascending: false },
        },
      }}
      columns={[
        { label: "Session", render: (r) => r.academic_sessions?.name ?? "—" },
        { label: "Term", render: (r) => <b>{r.name}</b> },
        {
          label: "Dates",
          render: (r) =>
            r.starts_on ? `${r.starts_on} → ${r.ends_on ?? "…"}` : "—",
        },
        {
          label: "Current",
          render: (r) =>
            r.is_current ? <span className="status-tag">Current</span> : "—",
        },
      ]}
      rowActions={(row, { reload, notify }) => (
        <button
          aria-label="Set as current term"
          title="Set as current term"
          disabled={row.is_current}
          onClick={async () => {
            const { error } = await createClient().rpc("set_current_term", {
              target: row.id,
            });
            notify(
              error
                ? "Could not change the current term."
                : "Current term updated.",
              Boolean(error),
            );
            if (!error) await reload();
          }}
        >
          <CheckCircle2 size={15} />
        </button>
      )}
    />
  );
}
