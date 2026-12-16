"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fetchAll, gradeFor, naira } from "@/lib/format";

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
  amount: number;
  paid_on: string;
  method: string;
  reference: string | null;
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
  const [due, setDue] = useState<{ name: string; amount: number }[]>([]);
  const [session, setSession] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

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
          const [paymentResult, feeResult] = await Promise.all([
            supabase
              .from("fee_payments")
              .select("amount, paid_on, method, reference")
              .eq("student_id", childId)
              .eq("session_id", currentSession.id)
              .order("paid_on", { ascending: false }),
            supabase
              .from("fee_structures")
              .select("name, amount, class_id")
              .eq("session_id", currentSession.id),
          ]);

          if (paymentResult.error || feeResult.error) {
            throw paymentResult.error ?? feeResult.error;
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
          setDue(
            (
              (feeResult.data ?? []) as {
                name: string;
                amount: number;
                class_id: string | null;
              }[]
            )
              .filter(
                (fee) => fee.class_id === null || fee.class_id === classId,
              )
              .map((fee) => ({
                name: fee.name,
                amount: Number(fee.amount),
              })),
          );
        } else {
          setSession("");
          setPays([]);
          setDue([]);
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
  const paid = pays.reduce(
    (total, payment) => total + Number(payment.amount),
    0,
  );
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
              <h3 style={{ margin: "16px 0 10px" }}>Fee breakdown</h3>

              <div className="student-table-wrap">
                <table className="student-table">
                  <thead>
                    <tr>
                      <th>FEE DESCRIPTION</th>
                      <th>AMOUNT</th>
                    </tr>
                  </thead>

                  <tbody>
                    {due.length === 0 ? (
                      <tr>
                        <td colSpan={2} className="student-table-message">
                          {session
                            ? "No fees have been assigned to this student for the current session."
                            : "Fee information will appear when the school sets a current academic session."}
                        </td>
                      </tr>
                    ) : (
                      due.map((fee, index) => (
                        <tr key={`${fee.name}-${index}`}>
                          <td>{fee.name}</td>
                          <td>{naira(fee.amount)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <div>
                <h2>Fees{session ? ` — ${session}` : ""}</h2>
                <p>
                  {session
                    ? `Total due: ${naira(totalDue)} · Paid: ${naira(paid)} · Outstanding: ${naira(Math.max(0, totalDue - paid))}`
                    : "No current session. Please contact the school office."}
                </p>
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
                  </tr>
                </thead>
                <tbody>
                  {pays.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="student-table-message">
                        No payments recorded.
                      </td>
                    </tr>
                  ) : (
                    pays.map((payment, index) => (
                      <tr
                        key={`${payment.paid_on}-${payment.reference ?? index}`}
                      >
                        <td>{payment.paid_on}</td>
                        <td>{naira(Number(payment.amount))}</td>
                        <td style={{ textTransform: "capitalize" }}>
                          {payment.method}
                        </td>
                        <td>{payment.reference || "—"}</td>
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
