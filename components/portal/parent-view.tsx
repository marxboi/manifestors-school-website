"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fetchAll, gradeFor, naira } from "@/lib/format";
import { appliesToCurrentTerm } from "@/lib/academic-terms";
import ReceiptDownloadButton from "@/components/portal/receipt-download-button";

type Child = {
  id: string;
  first_name: string;
  last_name: string;
  other_names: string | null;
  admission_number: string;
  classes: { name: string } | null;
};
type Att = { attendance_date: string; status: string };
type Res = {
  ca_score: number | null;
  exam_score: number | null;
  total: number;
  subjects: { name: string } | null;
  terms: { name: string; academic_sessions: { name: string } | null } | null;
};
type Pay = {
  id: string;
  amount: number;
  paid_on: string;
  method: string;
  reference: string | null;
  structure_id: string | null;
};

type Fee = {
  id: string;
  name: string;
  amount: number;
  class_id: string | null;
  term_id: string | null;
};

type FeeBalance = Fee & {
  paid: number;
  outstanding: number;
};

export default function ParentView({ schoolId }: { schoolId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const requestId = useRef(0);
  const [children, setChildren] = useState<Child[] | null>(null);
  const [childId, setChildId] = useState("");
  const [initialError, setInitialError] = useState("");
  const [att, setAtt] = useState<Att[]>([]);
  const [results, setResults] = useState<Res[]>([]);
  const [pays, setPays] = useState<Pay[]>([]);
  const [due, setDue] = useState<FeeBalance[]>([]);
  const [selectedFeeId, setSelectedFeeId] = useState("");
  const [session, setSession] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentError, setPaymentError] = useState("");

  // RLS on students limits this list to children explicitly linked to this parent.
  useEffect(() => {
    let active = true;
    (async () => {
      const { data, error: queryError } = await supabase
        .from("students")
        .select(
          "id, first_name, last_name, other_names, admission_number, classes(name)",
        )
        .eq("school_id", schoolId)
        .order("first_name");

      if (!active) return;
      if (queryError) {
        setInitialError(
          "We couldn't load your linked children. Please refresh or contact the school office.",
        );
        setChildren([]);
        return;
      }

      const list = (data ?? []) as unknown as Child[];
      setChildren(list);
      setChildId(list[0]?.id ?? "");
    })();
    return () => {
      active = false;
    };
  }, [schoolId, supabase]);

  // Ignore responses from an earlier child selection so one child's data can
  // never overwrite the currently selected child's dashboard.
  useEffect(() => {
    const currentRequest = ++requestId.current;
    let active = true;

    if (!childId) {
      setAtt([]);
      setResults([]);
      setPays([]);
      setDue([]);
      setSession("");
      setLoading(false);
      return () => {
        active = false;
      };
    }

    (async () => {
      setLoading(true);
      setError("");
      try {
        const { data: currentSession, error: sessionError } = await supabase
          .from("academic_sessions")
          .select("id, name")
          .eq("school_id", schoolId)
          .eq("is_current", true)
          .maybeSingle();

        if (sessionError) throw sessionError;

        const [attendanceRows, resultRows] = await Promise.all([
          fetchAll<Att>(
            (from, to) =>
              supabase
                .from("attendance_records")
                .select("attendance_date, status")
                .eq("student_id", childId)
                .order("attendance_date", { ascending: false })
                .range(from, to) as never,
          ),
          fetchAll<Res>(
            (from, to) =>
              supabase
                .from("results")
                .select(
                  "ca_score, exam_score, total, subjects(name), terms(name, academic_sessions(name))",
                )
                .eq("student_id", childId)
                .range(from, to) as never,
          ),
        ]);

        if (!active || requestId.current !== currentRequest) return;

        setAtt(attendanceRows);
        setResults(resultRows);

        if (currentSession) {
          const [paymentResult, feeResult, termResult] = await Promise.all([
            supabase
              .from("fee_payments")
              .select("id, amount, paid_on, method, reference, structure_id")
              .eq("student_id", childId)
              .eq("session_id", currentSession.id)
              .order("paid_on", { ascending: false }),

            supabase
              .from("fee_structures")
              .select("id, name, amount, class_id, term_id")
              .eq("school_id", schoolId)
              .eq("session_id", currentSession.id),

            supabase
              .from("terms")
              .select("id")
              .eq("school_id", schoolId)
              .eq("session_id", currentSession.id)
              .eq("is_current", true)
              .maybeSingle(),
          ]);

          if (paymentResult.error || feeResult.error || termResult.error) {
            throw paymentResult.error ?? feeResult.error ?? termResult.error;
          }

          if (!active || requestId.current !== currentRequest) return;

          setSession(currentSession.name);
          setPays((paymentResult.data ?? []) as Pay[]);

          const { data: student, error: studentError } = await supabase
            .from("students")
            .select("class_id")
            .eq("id", childId)
            .eq("school_id", schoolId)
            .single();

          if (studentError) throw studentError;

          if (!active || requestId.current !== currentRequest) return;

          const classId = student?.class_id ?? null;
          const currentTermId = termResult.data?.id ?? null;

          const applicableFees = ((feeResult.data ?? []) as Fee[])
            .filter(
              (fee) =>
                (fee.class_id === null || fee.class_id === classId) &&
                appliesToCurrentTerm(fee.term_id, currentTermId),
            )
            .map((fee) => ({
              ...fee,
              amount: Number(fee.amount),
            }));

          const paymentRows = (paymentResult.data ?? []) as Pay[];

          const feeBalances: FeeBalance[] = applicableFees.map((fee) => {
            const feePaid = paymentRows
              .filter((payment) => payment.structure_id === fee.id)
              .reduce((total, payment) => total + Number(payment.amount), 0);

            return {
              ...fee,
              paid: feePaid,
              outstanding: Math.max(0, fee.amount - feePaid),
            };
          });

          setDue(feeBalances);

          setSelectedFeeId((current) => {
            const existing = feeBalances.find(
              (fee) => fee.id === current && fee.outstanding > 0,
            );

            return (
              existing?.id ??
              feeBalances.find((fee) => fee.outstanding > 0)?.id ??
              ""
            );
          });
        } else {
          setSession("");
          setPays([]);
          setDue([]);
          setSelectedFeeId("");
        }
      } catch {
        if (!active || requestId.current !== currentRequest) return;
        setAtt([]);
        setResults([]);
        setPays([]);
        setDue([]);
        setSession("");
        setError("Could not load this child's records. Please try again.");
      } finally {
        if (active && requestId.current === currentRequest) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [childId, schoolId, supabase]);

  if (children === null) {
    return (
      <p className="student-table-message">
        <Loader2 className="spin" size={18} /> Loading your children…
      </p>
    );
  }

  if (initialError) {
    return (
      <div className="admin-panel guardian-form">
        <div className="student-error" role="alert">
          <AlertCircle size={17} />
          {initialError}
        </div>
      </div>
    );
  }

  if (children.length === 0) {
    return (
      <div className="admin-panel guardian-form">
        <p>
          No student is linked to your account yet. Please contact the school
          office.
        </p>
      </div>
    );
  }

  const selectedChild = children.find((child) => child.id === childId);

  const attended = att.filter(
    (record) => record.status === "present" || record.status === "late",
  ).length;
  const totalDue = due.reduce((total, fee) => total + fee.amount, 0);

  const paid = due.reduce((total, fee) => total + fee.paid, 0);

  const outstanding = due.reduce((total, fee) => total + fee.outstanding, 0);

  const selectedFee = due.find((fee) => fee.id === selectedFeeId);
  const payableFees = due.filter((fee) => fee.outstanding > 0);
  const canPay =
    Boolean(session) &&
    Boolean(selectedFee) &&
    (selectedFee?.outstanding ?? 0) > 0 &&
    !paymentBusy;

  const unallocatedPayments = pays.filter((payment) => !payment.structure_id);

  async function handlePayFees() {
    setPaymentError("");

    if (!childId || !session || !selectedFee) {
      setPaymentError("Please select a fee to pay.");
      return;
    }
    const amount = Number(paymentAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
      setPaymentError("Enter a valid payment amount.");
      return;
    }

    if (amount > selectedFee.outstanding) {
      setPaymentError("Amount exceeds this fee's outstanding balance.");
      return;
    }

    setPaymentBusy(true);

    try {
      const response = await fetch("/api/payments/paystack/initialize", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          studentId: childId,
          structureId: selectedFee.id,
          amount: amount.toFixed(2),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not initialize payment.");
      }

      if (!data.authorizationUrl) {
        throw new Error("Payment gateway returned an invalid checkout link.");
      }

      window.location.assign(data.authorizationUrl);
    } catch (error) {
      setPaymentError(
        error instanceof Error
          ? error.message
          : "Payment could not be started.",
      );

      setPaymentBusy(false);
    }
  }
  const terms = [
    ...new Set(
      results.map((result) =>
        `${result.terms?.academic_sessions?.name ?? ""} ${result.terms?.name ?? ""}`.trim(),
      ),
    ),
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {children.length > 1 && (
        <div className="child-switch" aria-label="Choose a child">
          {children.map((child) => (
            <button
              key={child.id}
              type="button"
              className={
                child.id === childId ? "admin-primary-button" : "export-button"
              }
              aria-pressed={child.id === childId}
              onClick={() => setChildId(child.id)}
            >
              {child.first_name} {child.last_name}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="student-error" role="alert">
          <AlertCircle size={17} />
          {error}
        </div>
      )}

      {selectedChild && (
        <div className="admin-panel guardian-form">
          <div className="panel-heading">
            <div>
              <h2>Child profile</h2>
              <p>Student information linked to your parent account.</p>
            </div>
          </div>

          <div className="classes-summary">
            <article>
              <span>Student name</span>
              <strong>
                {[
                  selectedChild.first_name,
                  selectedChild.other_names,
                  selectedChild.last_name,
                ]
                  .filter(Boolean)
                  .join(" ")}
              </strong>
            </article>

            <article>
              <span>Admission number</span>
              <strong>{selectedChild.admission_number}</strong>
            </article>

            <article>
              <span>Class</span>
              <strong>{selectedChild.classes?.name ?? "Not assigned"}</strong>
            </article>
          </div>
        </div>
      )}

      {loading ? (
        <p className="student-table-message">
          <Loader2 className="spin" size={18} /> Loading records…
        </p>
      ) : (
        <>
          <div className="classes-summary">
            <article>
              <span>Class</span>
              <strong style={{ fontSize: 18 }}>
                {children.find((child) => child.id === childId)?.classes
                  ?.name ?? "—"}
              </strong>
            </article>
            <article>
              <span>Attendance</span>
              <strong>
                {att.length
                  ? `${Math.round((attended / att.length) * 100)}%`
                  : "—"}
              </strong>
            </article>
            <article>
              <span>Days absent</span>
              <strong>
                {att.filter((record) => record.status === "absent").length}
              </strong>
            </article>
            <article>
              <span>Fee balance{session ? ` (${session})` : ""}</span>
              <strong style={{ fontSize: 18 }}>
                {session ? naira(Math.max(0, totalDue - paid)) : "—"}
              </strong>
            </article>
          </div>

          <div className="admin-panel">
            <div className="panel-heading">
              <div>
                <h2>Published results</h2>
                <p>Only results released by the school are shown here.</p>
              </div>
            </div>
            {terms.length === 0 ? (
              <p className="student-table-message">
                No results have been published yet.
              </p>
            ) : (
              terms.map((term) => (
                <div key={term} className="student-table-wrap">
                  <table className="student-table">
                    <caption
                      style={{
                        textAlign: "left",
                        padding: "8px",
                        fontWeight: 700,
                        fontSize: 12,
                      }}
                    >
                      {term}
                    </caption>
                    <thead>
                      <tr>
                        <th>SUBJECT</th>
                        <th>CA</th>
                        <th>EXAM</th>
                        <th>TOTAL</th>
                        <th>GRADE</th>
                      </tr>
                    </thead>
                    <tbody>
                      {results
                        .filter(
                          (result) =>
                            `${result.terms?.academic_sessions?.name ?? ""} ${result.terms?.name ?? ""}`.trim() ===
                            term,
                        )
                        .map((result, index) => (
                          <tr
                            key={`${term}-${result.subjects?.name ?? "subject"}-${index}`}
                          >
                            <td>
                              <b>{result.subjects?.name ?? "—"}</b>
                            </td>
                            <td>{result.ca_score ?? "—"}</td>
                            <td>{result.exam_score ?? "—"}</td>
                            <td>{result.total}</td>
                            <td>{gradeFor(Number(result.total)).grade}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              ))
            )}
          </div>

          <div className="admin-panel">
            <div className="panel-heading">
              <div>
                <h2>Fee breakdown</h2>
                <p>
                  {session
                    ? `Your child's fees for ${session}.`
                    : "No current academic session."}
                </p>
              </div>
            </div>

            {unallocatedPayments.length > 0 && (
              <div className="student-error" role="alert">
                <AlertCircle size={17} />
                Some previous payments have not been assigned to specific fees.
                Please contact the school office to reconcile these records.
              </div>
            )}

            <div className="student-table-wrap">
              <table className="student-table">
                <thead>
                  <tr>
                    <th>FEE DESCRIPTION</th>
                    <th>TOTAL</th>
                    <th>PAID</th>
                    <th>BALANCE</th>
                  </tr>
                </thead>
                <tbody>
                  {due.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="student-table-message">
                        {session
                          ? "No fees have been assigned to this student."
                          : "Fee information will appear when the school sets a current academic session."}
                      </td>
                    </tr>
                  ) : (
                    due.map((fee) => (
                      <tr key={fee.id}>
                        <td>{fee.name}</td>
                        <td>{naira(fee.amount)}</td>
                        <td>{naira(fee.paid)}</td>
                        <td>{naira(fee.outstanding)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div style={{ padding: "16px 0" }}>
              <div className="classes-summary">
                <article>
                  <span>Total fees</span>
                  <strong>{naira(totalDue)}</strong>
                </article>
                <article>
                  <span>Already paid</span>
                  <strong>{naira(paid)}</strong>
                </article>
                <article>
                  <span>Outstanding balance</span>
                  <strong>{naira(outstanding)}</strong>
                </article>
              </div>

              <div style={{ marginTop: 20, maxWidth: 420 }}>
                {!session ? (
                  <p role="status">
                    Online payments will be available when the school sets a
                    current academic session.
                  </p>
                ) : payableFees.length === 0 ? (
                  <p role="status">
                    {due.length === 0
                      ? "No fees have been assigned for this session. Contact the school office if you expected a fee balance."
                      : "There are no outstanding fees to pay."}
                  </p>
                ) : (
                  <>
                    <label
                      htmlFor="parent-fee-selection"
                      style={{ display: "block", marginBottom: 8 }}
                    >
                      Select fee to pay
                    </label>
                    <select
                      id="parent-fee-selection"
                      value={selectedFeeId}
                      onChange={(event) => {
                        setSelectedFeeId(event.target.value);
                        setPaymentAmount("");
                        setPaymentError("");
                      }}
                      disabled={paymentBusy}
                    >
                      <option value="">Choose a fee</option>
                      {payableFees.map((fee) => (
                        <option key={fee.id} value={fee.id}>
                          {fee.name} — Balance: {naira(fee.outstanding)}
                        </option>
                      ))}
                    </select>

                    {selectedFee && (
                      <p style={{ marginTop: 10 }}>
                        Outstanding for {selectedFee.name}:{" "}
                        <strong>{naira(selectedFee.outstanding)}</strong>
                      </p>
                    )}

                    <label
                      htmlFor="parent-payment-amount"
                      style={{
                        display: "block",
                        marginTop: 16,
                        marginBottom: 8,
                      }}
                    >
                      Amount to pay (₦)
                    </label>
                    <input
                      id="parent-payment-amount"
                      type="number"
                      inputMode="decimal"
                      min="1"
                      max={selectedFee?.outstanding ?? 0}
                      step="0.01"
                      value={paymentAmount}
                      onChange={(event) => setPaymentAmount(event.target.value)}
                      placeholder="Enter payment amount"
                      disabled={paymentBusy || !selectedFee}
                    />
                  </>
                )}

                {paymentError && (
                  <p role="alert" className="student-error">
                    {paymentError}
                  </p>
                )}

                <button
                  type="button"
                  className="admin-primary-button"
                  onClick={handlePayFees}
                  disabled={!canPay}
                  style={{ marginTop: 12 }}
                >
                  {paymentBusy ? "Preparing payment..." : "Pay selected fee"}
                </button>
              </div>
            </div>
            <div className="student-table-wrap">
              <table className="student-table">
                <thead>
                  <tr>
                    <th>DATE</th>
                    <th>AMOUNT</th>
                    <th>METHOD</th>
                    <th>REFERENCE</th>
                    <th>RECEIPT</th>
                  </tr>
                </thead>

                <tbody>
                  {pays.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="student-table-message">
                        No payments recorded.
                      </td>
                    </tr>
                  ) : (
                    pays.map((payment) => (
                      <tr key={payment.id}>
                        <td>{payment.paid_on}</td>

                        <td>{naira(Number(payment.amount))}</td>

                        <td style={{ textTransform: "capitalize" }}>
                          {payment.method}
                        </td>

                        <td>{payment.reference || "—"}</td>

                        <td>
                          <ReceiptDownloadButton paymentId={payment.id} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="admin-panel">
            <div className="panel-heading">
              <div>
                <h2>Recent attendance</h2>
                <p>Showing the latest 20 attendance records.</p>
              </div>
            </div>
            <div className="student-table-wrap">
              <table className="student-table">
                <thead>
                  <tr>
                    <th>DATE</th>
                    <th>STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {att.length === 0 ? (
                    <tr>
                      <td colSpan={2} className="student-table-message">
                        No attendance recorded yet.
                      </td>
                    </tr>
                  ) : (
                    att.slice(0, 20).map((record) => (
                      <tr key={record.attendance_date}>
                        <td>{record.attendance_date}</td>
                        <td style={{ textTransform: "capitalize" }}>
                          {record.status}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
