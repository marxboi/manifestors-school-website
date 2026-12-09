"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { createClient } from "../../lib/supabase/client";
import { fetchAll, gradeFor, naira } from "../../lib/format";

type Child = {
  id: string;
  first_name: string;
  last_name: string;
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
  const [children, setChildren] = useState<Child[] | null>(null);
  const [childId, setChildId] = useState("");
  const [att, setAtt] = useState<Att[]>([]);
  const [results, setResults] = useState<Res[]>([]);
  const [pays, setPays] = useState<Pay[]>([]);
  const [due, setDue] = useState<{ name: string; amount: number }[]>([]);
  const [session, setSession] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    supabase
      .from("students")
      .select("id, first_name, last_name, admission_number, classes(name)")
      .eq("school_id", schoolId)
      .order("first_name")
      .then(({ data, error: e }) => {
        if (e) setError("Could not load your children’s records.");
        const list = (data ?? []) as unknown as Child[];
        setChildren(list);
        setChildId(list[0]?.id ?? "");
      });
  }, [schoolId, supabase]);

  useEffect(() => {
    if (!childId) return;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const child = children?.find((c) => c.id === childId);
        const { data: sess } = await supabase
          .from("academic_sessions")
          .select("id, name")
          .eq("school_id", schoolId)
          .eq("is_current", true)
          .maybeSingle();
        const [a, r] = await Promise.all([
          fetchAll<Att>(
            (x, y) =>
              supabase
                .from("attendance_records")
                .select("attendance_date, status")
                .eq("student_id", childId)
                .order("attendance_date", { ascending: false })
                .range(x, y) as never,
          ),
          fetchAll<Res>(
            (x, y) =>
              supabase
                .from("results")
                .select(
                  "ca_score, exam_score, total, subjects(name), terms(name, academic_sessions(name))",
                )
                .eq("student_id", childId)
                .range(x, y) as never,
          ),
        ]);
        setAtt(a);
        setResults(r);
        if (sess) {
          setSession(sess.name as string);
          const [p, s, cls] = await Promise.all([
            supabase
              .from("fee_payments")
              .select("amount, paid_on, method, reference")
              .eq("student_id", childId)
              .eq("session_id", sess.id)
              .order("paid_on", { ascending: false }),
            supabase
              .from("fee_structures")
              .select("name, amount, class_id")
              .eq("session_id", sess.id),
            supabase
              .from("students")
              .select("class_id")
              .eq("id", childId)
              .single(),
          ]);
          setPays((p.data ?? []) as Pay[]);
          const classId =
            (cls.data as { class_id: string | null } | null)?.class_id ?? null;
          setDue(
            (
              (s.data ?? []) as {
                name: string;
                amount: number;
                class_id: string | null;
              }[]
            )
              .filter((f) => f.class_id === null || f.class_id === classId)
              .map((f) => ({ name: f.name, amount: Number(f.amount) })),
          );
        } else {
          setSession("");
          setPays([]);
          setDue([]);
        }
        void child;
      } catch {
        setError("Could not load records. Please try again.");
      }
      setLoading(false);
    })();
  }, [childId, children, schoolId, supabase]);

  if (children === null)
    return (
      <p className="student-table-message">
        <Loader2 className="spin" size={18} /> Loading…
      </p>
    );
  if (children.length === 0)
    return (
      <div className="admin-panel guardian-form">
        <p>
          No student is linked to your account yet. Please contact the school
          office.
        </p>
      </div>
    );

  const attended = att.filter(
    (a) => a.status === "present" || a.status === "late",
  ).length;
  const totalDue = due.reduce((t, f) => t + f.amount, 0),
    paid = pays.reduce((t, p) => t + Number(p.amount), 0);
  const terms = [
    ...new Set(
      results.map((r) =>
        `${r.terms?.academic_sessions?.name ?? ""} ${r.terms?.name ?? ""}`.trim(),
      ),
    ),
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {children.length > 1 && (
        <div className="child-switch">
          {children.map((c) => (
            <button
              key={c.id}
              className={
                c.id === childId ? "admin-primary-button" : "export-button"
              }
              onClick={() => setChildId(c.id)}
            >
              {c.first_name} {c.last_name}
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
      {loading ? (
        <p className="student-table-message">
          <Loader2 className="spin" size={18} /> Loading…
        </p>
      ) : (
        <>
          <div className="classes-summary">
            <article>
              <span>Class</span>
              <strong style={{ fontSize: 18 }}>
                {children.find((c) => c.id === childId)?.classes?.name ?? "—"}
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
              <strong>{att.filter((a) => a.status === "absent").length}</strong>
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
                <h2>Results</h2>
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
                          (r) =>
                            `${r.terms?.academic_sessions?.name ?? ""} ${r.terms?.name ?? ""}`.trim() ===
                            term,
                        )
                        .map((r, i) => (
                          <tr key={i}>
                            <td>
                              <b>{r.subjects?.name ?? "—"}</b>
                            </td>
                            <td>{r.ca_score ?? "—"}</td>
                            <td>{r.exam_score ?? "—"}</td>
                            <td>{r.total}</td>
                            <td>{gradeFor(Number(r.total)).grade}</td>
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
                <h2>Fees{session ? ` — ${session}` : ""}</h2>
                <p>
                  {session
                    ? `Due ${naira(totalDue)} · Paid ${naira(paid)}`
                    : "No current session."}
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
                    pays.map((p, i) => (
                      <tr key={i}>
                        <td>{p.paid_on}</td>
                        <td>{naira(Number(p.amount))}</td>
                        <td style={{ textTransform: "capitalize" }}>
                          {p.method}
                        </td>
                        <td>{p.reference || "—"}</td>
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
                    att.slice(0, 20).map((a) => (
                      <tr key={a.attendance_date}>
                        <td>{a.attendance_date}</td>
                        <td style={{ textTransform: "capitalize" }}>
                          {a.status}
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
