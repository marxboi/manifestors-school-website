"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
} from "lucide-react";

import CrudModule, { type Lookup } from "./crud-module";
import Tabs from "./tabs";

import { createClient } from "@/lib/supabase/client";
import { csvCell, type FieldDef } from "@/lib/validation";
import { downloadCsv, fetchAll, naira } from "@/lib/format";
import { appliesToCurrentTerm } from "@/lib/academic-terms";
import ManualPaymentForm from "./manual-payment-form";
import ReceiptDownloadButton from "@/components/portal/receipt-download-button";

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
    dependsOn: "session_id",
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

type BalanceRow = {
  id: string;
  name: string;
  adm: string;
  className: string;
  due: number;
  paid: number;
  feeCount: number;
};

function Balances({ schoolId }: { schoolId: string }) {
  const supabase = useMemo(() => createClient(), []);

  const [rows, setRows] = useState<BalanceRow[]>([]);
  const [sessionName, setSessionName] = useState("");
  const [termName, setTermName] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [classNames, setClassNames] = useState<string[]>([]);
  const [unallocatedCount, setUnallocatedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const { data: session, error: sessionError } = await supabase
        .from("academic_sessions")
        .select("id, name")
        .eq("school_id", schoolId)
        .eq("is_current", true)
        .maybeSingle();

      if (sessionError) throw sessionError;

      if (!session) {
        setError("Set a current academic session first (Academic Sessions).");
        setRows([]);
        setLoading(false);
        return;
      }

      setSessionName(session.name);

      const { data: currentTerm, error: termError } = await supabase
        .from("terms")
        .select("id, name")
        .eq("school_id", schoolId)
        .eq("session_id", session.id)
        .eq("is_current", true)
        .maybeSingle();

      if (termError) throw termError;

      setTermName(currentTerm?.name ?? "");

      const [students, structures, payments, unallocated] = await Promise.all([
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

        fetchAll<{
          id: string;
          class_id: string | null;
          term_id: string | null;
          amount: number;
        }>(
          (a, b) =>
            supabase
              .from("fee_structures")
              .select("id, class_id, term_id, amount")
              .eq("school_id", schoolId)
              .eq("session_id", session.id)
              .range(a, b) as never,
        ),

        fetchAll<{
          student_id: string;
          structure_id: string | null;
          amount: number;
        }>(
          (a, b) =>
            supabase
              .from("fee_payments")
              .select("student_id, structure_id, amount")
              .eq("school_id", schoolId)
              .eq("session_id", session.id)
              .range(a, b) as never,
        ),

        fetchAll<{ id: string }>(
          (a, b) =>
            supabase
              .from("fee_payments")
              .select("id")
              .eq("school_id", schoolId)
              .eq("session_id", session.id)
              .is("structure_id", null)
              .range(a, b) as never,
        ),
      ]);

      const currentTermId = currentTerm?.id ?? null;
      const relevantStructures = structures.filter((fee) =>
        appliesToCurrentTerm(fee.term_id, currentTermId),
      );

      const relevantStructureIds = new Set(
        relevantStructures.map((fee) => fee.id),
      );

      // Only allocated payments belonging to relevant fee structures
      // reduce the corresponding outstanding balance.
      const paidBy = new Map<string, number>();

      payments.forEach((payment) => {
        if (
          !payment.structure_id ||
          !relevantStructureIds.has(payment.structure_id)
        ) {
          return;
        }

        const key = `${payment.student_id}:${payment.structure_id}`;

        paidBy.set(key, (paidBy.get(key) ?? 0) + Number(payment.amount));
      });

      const output = students.map((student) => {
        const applicableFees = relevantStructures.filter(
          (fee) => fee.class_id === null || fee.class_id === student.class_id,
        );

        const due = applicableFees.reduce(
          (total, fee) => total + Number(fee.amount),
          0,
        );

        const paid = applicableFees.reduce(
          (total, fee) => total + (paidBy.get(`${student.id}:${fee.id}`) ?? 0),
          0,
        );

        return {
          id: student.id,
          name: `${student.last_name} ${student.first_name}`,
          adm: student.admission_number,
          className: student.classes?.name ?? "No class",
          due,
          paid,
          feeCount: applicableFees.length,
        };
      });

      setRows(output);
      setClassNames([...new Set(output.map((row) => row.className))].sort());
      setUnallocatedCount(unallocated.length);
    } catch (err) {
      console.error("Fee balance loading failed:", err);
      setError("Could not load balances. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [schoolId, supabase]);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = rows.filter(
    (row) => classFilter === "all" || row.className === classFilter,
  );

  const due = shown.reduce((total, row) => total + row.due, 0);
  const paid = shown.reduce((total, row) => total + row.paid, 0);

  return (
    <section className="classes-module">
      <div className="classes-heading">
        <div>
          <p className="admin-kicker">FINANCE</p>
          <h1>Fee balances</h1>
          <p className="admin-subtitle">
            {sessionName
              ? termName
                ? `Current session: ${sessionName} · ${termName}. Only whole-session and current-term fees are counted.`
                : `Current session: ${sessionName}. No current term is set, so fees across all terms are included.`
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
                ...shown.map((row) => [
                  row.adm,
                  row.name,
                  row.className,
                  row.due,
                  row.paid,
                  row.due - row.paid,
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

      {unallocatedCount > 0 && (
        <div className="student-error" role="alert">
          <AlertCircle size={17} />
          {unallocatedCount} payment record(s) are not assigned to a fee
          structure. They are excluded from these balance calculations until
          reconciled.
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
            onChange={(event) => setClassFilter(event.target.value)}
          >
            <option value="all">All classes</option>
            {classNames.map((className) => (
              <option key={className}>{className}</option>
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
                shown.map((row) => {
                  const balance = row.due - row.paid;
                  const balanceLabel =
                    balance > 0
                      ? naira(balance)
                      : balance < 0
                        ? `${naira(-balance)} credit`
                        : row.feeCount === 0
                          ? "No fees assigned"
                          : row.due === 0
                            ? "No balance due"
                            : "Cleared";

                  return (
                    <tr key={row.id}>
                      <td>{row.adm}</td>
                      <td>
                        <b>{row.name}</b>
                      </td>
                      <td>{row.className}</td>
                      <td>{naira(row.due)}</td>
                      <td>{naira(row.paid)}</td>
                      <td>
                        <span
                          className={
                            balance > 0
                              ? "balance-owing"
                              : balance < 0 || row.due > 0
                                ? "balance-clear"
                                : ""
                          }
                        >
                          {balanceLabel}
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

/* -------------------------------------------------------------------------- */
/* Payment reconciliation                                                     */
/* -------------------------------------------------------------------------- */

type ReconciliationPayment = {
  id: string;
  school_id: string;
  student_id: string;
  session_id: string;
  structure_id: string | null;
  amount: number;
  method: string;
  reference: string | null;
  note: string | null;
  paid_on: string;
  created_at: string;
};

type ReconciliationStudent = {
  id: string;
  first_name: string;
  last_name: string;
  admission_number: string;
  class_id: string | null;
};

type ReconciliationSession = {
  id: string;
  name: string;
};

type ReconciliationStructure = {
  id: string;
  school_id: string;
  session_id: string;
  term_id: string | null;
  class_id: string | null;
  name: string;
  amount: number;
};

type ReconciliationData = {
  payments: ReconciliationPayment[];
  students: ReconciliationStudent[];
  sessions: ReconciliationSession[];
  feeStructures: ReconciliationStructure[];
};

function PaymentReconciliation({ schoolId }: { schoolId: string }) {
  const [data, setData] = useState<ReconciliationData>({
    payments: [],
    students: [],
    sessions: [],
    feeStructures: [],
  });

  const [selections, setSelections] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [allocating, setAllocating] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/fees/reconciliation", {
        method: "GET",
        cache: "no-store",
        headers: {
          Accept: "application/json",
        },
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error ?? "Could not load reconciliation data.");
      }

      setData({
        payments: result.payments ?? [],
        students: result.students ?? [],
        sessions: result.sessions ?? [],
        feeStructures: result.feeStructures ?? [],
      });

      setSelections({});
      setReasons({});
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load reconciliation data.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, schoolId]);

  const studentsById = useMemo(
    () => new Map(data.students.map((student) => [student.id, student])),
    [data.students],
  );

  const sessionsById = useMemo(
    () => new Map(data.sessions.map((session) => [session.id, session])),
    [data.sessions],
  );

  async function allocate(payment: ReconciliationPayment) {
    const structureId = selections[payment.id];
    const reason = (reasons[payment.id] ?? "").trim();

    if (!structureId) {
      setError("Select a fee structure before allocating this payment.");
      return;
    }

    if (reason.length < 5) {
      setError("Enter an allocation reason of at least 5 characters.");
      return;
    }

    setAllocating(payment.id);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/fees/allocate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          paymentId: payment.id,
          structureId,
          reason,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error ?? "Payment allocation failed.");
      }

      setSuccess(
        `Payment of ${naira(Number(payment.amount))} allocated successfully.`,
      );

      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Payment allocation failed.",
      );
    } finally {
      setAllocating(null);
    }
  }

  return (
    <section className="classes-module">
      <div className="classes-heading">
        <div>
          <p className="admin-kicker">FINANCE</p>
          <h1>Payment reconciliation</h1>
          <p className="admin-subtitle">
            Assign historical payments to their correct fee structures. Every
            allocation is recorded in the audit log.
          </p>
        </div>

        <button
          type="button"
          className="export-button"
          onClick={() => void load()}
          disabled={loading || allocating !== null}
        >
          <RefreshCw size={15} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="student-error" role="alert">
          <AlertCircle size={17} />
          {error}
        </div>
      )}

      {success && (
        <div className="student-success" role="status">
          <CheckCircle2 size={17} />
          {success}
        </div>
      )}

      <div className="classes-summary">
        <article>
          <span>Unallocated payments</span>
          <strong>{data.payments.length}</strong>
        </article>

        <article>
          <span>Total awaiting allocation</span>
          <strong>
            {naira(
              data.payments.reduce(
                (total, payment) => total + Number(payment.amount),
                0,
              ),
            )}
          </strong>
        </article>
      </div>

      {loading ? (
        <div className="admin-panel student-table-message">
          <Loader2 className="spin" size={18} />
          Loading unallocated payments…
        </div>
      ) : data.payments.length === 0 ? (
        <div className="admin-panel student-table-message">
          <CheckCircle2 size={20} />
          No unallocated historical payments. All listed payments have been
          reconciled.
        </div>
      ) : (
        <div className="admin-panel">
          <div className="student-table-wrap">
            <table className="student-table">
              <thead>
                <tr>
                  <th>STUDENT</th>
                  <th>SESSION</th>
                  <th>AMOUNT</th>
                  <th>METHOD</th>
                  <th>DATE</th>
                  <th>REFERENCE</th>
                  <th>FEE STRUCTURE</th>
                  <th>REASON</th>
                  <th>ACTION</th>
                </tr>
              </thead>

              <tbody>
                {data.payments.map((payment) => {
                  const student = studentsById.get(payment.student_id);
                  const session = sessionsById.get(payment.session_id);

                  const availableStructures = data.feeStructures.filter(
                    (structure) =>
                      structure.session_id === payment.session_id &&
                      (structure.class_id === null ||
                        structure.class_id === student?.class_id),
                  );

                  return (
                    <tr key={payment.id}>
                      <td>
                        <b>
                          {student
                            ? `${student.last_name} ${student.first_name}`
                            : "Unknown student"}
                        </b>
                        <br />
                        <small>
                          {student?.admission_number ?? "No admission number"}
                        </small>
                      </td>

                      <td>{session?.name ?? "Unknown session"}</td>

                      <td>
                        <b>{naira(Number(payment.amount))}</b>
                      </td>

                      <td>
                        <span style={{ textTransform: "capitalize" }}>
                          {payment.method}
                        </span>
                      </td>

                      <td>{payment.paid_on}</td>

                      <td>{payment.reference || "—"}</td>

                      <td>
                        <select
                          value={selections[payment.id] ?? ""}
                          onChange={(event) =>
                            setSelections((current) => ({
                              ...current,
                              [payment.id]: event.target.value,
                            }))
                          }
                          disabled={allocating !== null}
                          aria-label={`Fee structure for ${student?.first_name ?? "payment"}`}
                        >
                          <option value="">Select fee</option>

                          {availableStructures.map((structure) => (
                            <option key={structure.id} value={structure.id}>
                              {structure.name} —{" "}
                              {naira(Number(structure.amount))}
                              {structure.term_id ? " (Term fee)" : ""}
                            </option>
                          ))}
                        </select>

                        {availableStructures.length === 0 && (
                          <small>No applicable fee structures.</small>
                        )}
                      </td>

                      <td>
                        <input
                          type="text"
                          value={reasons[payment.id] ?? ""}
                          onChange={(event) =>
                            setReasons((current) => ({
                              ...current,
                              [payment.id]: event.target.value.slice(0, 500),
                            }))
                          }
                          placeholder="Why is this being allocated?"
                          maxLength={500}
                          disabled={allocating !== null}
                        />
                      </td>

                      <td>
                        <button
                          type="button"
                          className="export-button"
                          onClick={() => void allocate(payment)}
                          disabled={
                            allocating !== null ||
                            !selections[payment.id] ||
                            (reasons[payment.id] ?? "").trim().length < 5 ||
                            availableStructures.length === 0
                          }
                        >
                          {allocating === payment.id ? (
                            <>
                              <Loader2 className="spin" size={15} />
                              Allocating…
                            </>
                          ) : (
                            "Allocate"
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <p className="admin-subtitle" style={{ marginTop: 16 }}>
        Allocation is permanent in the payment record and is accompanied by an
        audit entry. Verified online payments are excluded from this queue.
      </p>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Main fees module                                                            */
/* -------------------------------------------------------------------------- */

export default function FeesModule({ schoolId }: { schoolId: string }) {
  const [paymentHistoryVersion, setPaymentHistoryVersion] = useState(0);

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
            <div style={{ display: "grid", gap: 24 }}>
              <ManualPaymentForm
                schoolId={schoolId}
                onSaved={() =>
                  setPaymentHistoryVersion((version) => version + 1)
                }
              />

              <CrudModule
                key={paymentHistoryVersion}
                schoolId={schoolId}
                table="fee_payments"
                title="Payment history"
                singular="Payment"
                kicker="FINANCE"
                subtitle="Recorded payments, including verified online payments."
                select="id, school_id, student_id, session_id, structure_id, amount, method, reference, paid_on, note, students(first_name, last_name, admission_number), academic_sessions(name)"
                order={{ column: "paid_on", ascending: false }}
                fields={paymentFields}
                showAdd={false}
                canEdit={false}
                canDelete={false}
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
                rowActions={(row) => (
                  <ReceiptDownloadButton paymentId={String(row.id)} />
                )}
              />
            </div>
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
                  select: "id, name, session_id, academic_sessions(name)",
                  label: (r) => r.name,
                  parentValue: (r) => String(r.session_id),
                  order: { column: "name", ascending: true },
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
        {
          key: "reconciliation",
          label: "Payment reconciliation",
          content: <PaymentReconciliation schoolId={schoolId} />,
        },
      ]}
    />
  );
}
