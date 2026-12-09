"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Download, Loader2 } from "lucide-react";
import CrudModule, { type Lookup } from "./crud-module";
import Tabs from "./tabs";
import { createClient } from "@/lib/supabase/client";
import { csvCell, type FieldDef } from "@/lib/validation";
import { downloadCsv, fetchAll, naira } from "@/lib/format";

const structureFields: FieldDef[] = [
  {
    name: "session_id",
    label: "Session",
    type: "select",
    required: true,
    defaultFirst: true,
    optionsFrom: "sessions",
  },
  {
    name: "term_id",
    label: "Term (empty = whole session)",
    type: "select",
    optionsFrom: "terms",
  },
  {
    name: "class_id",
    label: "Class (empty = every class)",
    type: "select",
    optionsFrom: "classes",
  },
  {
    name: "name",
    label: "Fee name",
    type: "text",
    required: true,
    max: 100,
    placeholder: "e.g. Tuition",
  },
  {
    name: "amount",
    label: "Amount (₦)",
    type: "number",
    required: true,
    min: 0,
    max: 100000000,
    step: "0.01",
  },
];

const paymentFields: FieldDef[] = [
  {
    name: "student_id",
    label: "Student",
    type: "select",
    required: true,
    optionsFrom: "students",
  },
  {
    name: "session_id",
    label: "Session",
    type: "select",
    required: true,
    defaultFirst: true,
    optionsFrom: "sessions",
  },
  {
    name: "amount",
    label: "Amount paid (₦)",
    type: "number",
    required: true,
    min: 0.01,
    max: 100000000,
    step: "0.01",
  },
  {
    name: "method",
    label: "Method",
    type: "select",
    required: true,
    defaultFirst: true,
    options: [
      ["cash", "Cash"],
      ["transfer", "Bank transfer"],
      ["pos", "POS"],
      ["online", "Online"],
      ["other", "Other"],
    ].map(([value, label]) => ({ value, label })),
  },
  {
    name: "paid_on",
    label: "Date paid",
    type: "date",
    required: true,
    noFuture: true,
    defaultToday: true,
  },
  {
    name: "reference",
    label: "Reference / teller no.",
    type: "text",
    max: 100,
  },
  { name: "note", label: "Note", type: "text", max: 300 },
];

const sessionsLookup: Lookup = {
  table: "academic_sessions",
  select: "id, name, is_current",
  label: (r) => r.name,
  order: { column: "is_current", ascending: false },
};
const classesLookup: Lookup = {
  table: "classes",
  select: "id, name",
  label: (r) => r.name,
  order: { column: "name", ascending: true },
};

function Balances({ schoolId }: { schoolId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState<
    {
      id: string;
      name: string;
      adm: string;
      className: string;
      due: number;
      paid: number;
    }[]
  >([]);
  const [sessionName, setSessionName] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [classNames, setClassNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data: session } = await supabase
        .from("academic_sessions")
        .select("id, name")
        .eq("school_id", schoolId)
        .eq("is_current", true)
        .maybeSingle();
      if (!session) {
        setError("Set a current academic session first (Academic Sessions).");
        setRows([]);
        setLoading(false);
        return;
      }
      setSessionName(session.name as string);
      const [students, structures, payments] = await Promise.all([
        fetchAll<{
          id: string;
          first_name: string;
          last_name: string;
          admission_number: string;
          class_id: string | null;
          classes: { name: string } | null;
        }>(
          (a, b) =>
            supabase
              .from("students")
              .select(
                "id, first_name, last_name, admission_number, class_id, classes(name)",
              )
              .eq("school_id", schoolId)
              .eq("status", "active")
              .order("last_name")
              .range(a, b) as never,
        ),
        fetchAll<{ class_id: string | null; amount: number }>(
          (a, b) =>
            supabase
              .from("fee_structures")
              .select("class_id, amount")
              .eq("school_id", schoolId)
              .eq("session_id", session.id)
              .range(a, b) as never,
        ),
        fetchAll<{ student_id: string; amount: number }>(
          (a, b) =>
            supabase
              .from("fee_payments")
              .select("student_id, amount")
              .eq("school_id", schoolId)
              .eq("session_id", session.id)
              .range(a, b) as never,
        ),
      ]);
      const paidBy = new Map<string, number>();
      payments.forEach((p) =>
        paidBy.set(
          p.student_id,
          (paidBy.get(p.student_id) ?? 0) + Number(p.amount),
        ),
      );
      const out = students.map((s) => ({
        id: s.id,
        name: `${s.last_name} ${s.first_name}`,
        adm: s.admission_number,
        className: s.classes?.name ?? "No class",
        due: structures
          .filter((f) => f.class_id === null || f.class_id === s.class_id)
          .reduce((t, f) => t + Number(f.amount), 0),
        paid: paidBy.get(s.id) ?? 0,
      }));
      setRows(out);
      setClassNames([...new Set(out.map((r) => r.className))].sort());
    } catch {
      setError("Could not load balances. Please try again.");
    }
    setLoading(false);
  }, [schoolId, supabase]);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = rows.filter(
    (r) => classFilter === "all" || r.className === classFilter,
  );
  const due = shown.reduce((t, r) => t + r.due, 0),
    paid = shown.reduce((t, r) => t + r.paid, 0);

  return (
    <section className="classes-module">
      <div className="classes-heading">
        <div>
          <p className="admin-kicker">FINANCE</p>
          <h1>Fee balances</h1>
          <p className="admin-subtitle">
            {sessionName
              ? `Current session: ${sessionName}. Balance = fees due for the student’s class minus payments recorded.`
              : "Outstanding fees per student."}
          </p>
        </div>
        <button
          className="export-button"
          disabled={shown.length === 0}
          onClick={() =>
            downloadCsv(
              "manifestors-fee-balances.csv",
              [
                ["Admission no.", "Student", "Class", "Due", "Paid", "Balance"],
                ...shown.map((r) => [
                  r.adm,
                  r.name,
                  r.className,
                  r.due,
                  r.paid,
                  r.due - r.paid,
                ]),
              ],
              csvCell,
            )
          }
        >
          <Download size={15} /> Export CSV
        </button>
      </div>
      {error && (
        <div className="student-error" role="alert">
          <AlertCircle size={17} />
          {error}
        </div>
      )}
      <div className="classes-summary">
        <article>
          <span>Total due</span>
          <strong>{naira(due)}</strong>
        </article>
        <article>
          <span>Collected</span>
          <strong>{naira(paid)}</strong>
        </article>
        <article>
          <span>Outstanding</span>
          <strong>{naira(Math.max(0, due - paid))}</strong>
        </article>
      </div>
      <div className="admin-panel module-filters">
        <label>
          Class
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
          >
            <option value="all">All classes</option>
            {classNames.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="admin-panel">
        <div className="student-table-wrap">
          <table className="student-table">
            <thead>
              <tr>
                <th>ADM. NO.</th>
                <th>STUDENT</th>
                <th>CLASS</th>
                <th>DUE</th>
                <th>PAID</th>
                <th>BALANCE</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="student-table-message">
                    <Loader2 className="spin" size={18} /> Loading…
                  </td>
                </tr>
              ) : shown.length === 0 ? (
                <tr>
                  <td colSpan={6} className="student-table-message">
                    No students to show.
                  </td>
                </tr>
              ) : (
                shown.map((r) => {
                  const bal = r.due - r.paid;
                  return (
                    <tr key={r.id}>
                      <td>{r.adm}</td>
                      <td>
                        <b>{r.name}</b>
                      </td>
                      <td>{r.className}</td>
                      <td>{naira(r.due)}</td>
                      <td>{naira(r.paid)}</td>
                      <td>
                        <span
                          className={
                            bal > 0 ? "balance-owing" : "balance-clear"
                          }
                        >
                          {bal > 0
                            ? naira(bal)
                            : bal < 0
                              ? `${naira(-bal)} credit`
                              : "Cleared"}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

export default function FeesModule({ schoolId }: { schoolId: string }) {
  return (
    <Tabs
      tabs={[
        {
          key: "balances",
          label: "Balances",
          content: <Balances schoolId={schoolId} />,
        },
        {
          key: "payments",
          label: "Record payments",
          content: (
            <CrudModule
              schoolId={schoolId}
              table="fee_payments"
              title="Payments"
              singular="Payment"
              kicker="FINANCE"
              addLabel="Record payment"
              subtitle="Record money received. Every change is written to the audit log."
              select="id, school_id, student_id, session_id, amount, method, reference, paid_on, note, students(first_name, last_name, admission_number), academic_sessions(name)"
              order={{ column: "paid_on", ascending: false }}
              fields={paymentFields}
              lookups={{
                students: {
                  table: "students",
                  select: "id, first_name, last_name, admission_number",
                  label: (r) =>
                    `${r.last_name} ${r.first_name} (${r.admission_number})`,
                  order: { column: "last_name", ascending: true },
                  filter: (q) => q.eq("status", "active"),
                },
                sessions: sessionsLookup,
              }}
              searchText={(r) =>
                `${r.students?.first_name} ${r.students?.last_name} ${r.students?.admission_number} ${r.reference ?? ""}`
              }
              columns={[
                { label: "Date", render: (r) => r.paid_on },
                {
                  label: "Student",
                  render: (r) => (
                    <b>
                      {r.students
                        ? `${r.students.last_name} ${r.students.first_name}`
                        : "—"}
                    </b>
                  ),
                },
                { label: "Amount", render: (r) => naira(Number(r.amount)) },
                {
                  label: "Method",
                  render: (r) => (
                    <span style={{ textTransform: "capitalize" }}>
                      {r.method}
                    </span>
                  ),
                },
                {
                  label: "Session",
                  render: (r) => r.academic_sessions?.name ?? "—",
                },
                { label: "Reference", render: (r) => r.reference || "—" },
              ]}
            />
          ),
        },
        {
          key: "structure",
          label: "Fee structure",
          content: (
            <CrudModule
              schoolId={schoolId}
              table="fee_structures"
              title="Fee structure"
              singular="Fee"
              kicker="FINANCE"
              subtitle="Define what each class owes for a session. Leave class empty for fees every student pays."
              select="id, school_id, session_id, term_id, class_id, name, amount, academic_sessions(name), terms(name), classes(name)"
              order={{ column: "created_at", ascending: false }}
              fields={structureFields}
              lookups={{
                sessions: sessionsLookup,
                classes: classesLookup,
                terms: {
                  table: "terms",
                  select: "id, name, academic_sessions(name)",
                  label: (r) =>
                    `${r.academic_sessions?.name ?? ""} ${r.name}`.trim(),
                  order: { column: "created_at", ascending: false },
                },
              }}
              columns={[
                { label: "Fee", render: (r) => <b>{r.name}</b> },
                { label: "Amount", render: (r) => naira(Number(r.amount)) },
                {
                  label: "Session",
                  render: (r) => r.academic_sessions?.name ?? "—",
                },
                {
                  label: "Term",
                  render: (r) => r.terms?.name ?? "Whole session",
                },
                {
                  label: "Class",
                  render: (r) => r.classes?.name ?? "Every class",
                },
              ]}
            />
          ),
        },
      ]}
    />
  );
}
