"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Download,
  FileText,
  Loader2,
  Printer,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { csvCell } from "@/lib/validation";
import {
  downloadCsv,
  fetchAll,
  gradeFor,
  naira,
  ordinal,
  todayISO,
} from "@/lib/format";

type ClassRow = { id: string; name: string };
type StudentRow = {
  id: string;
  first_name: string;
  last_name: string;
  admission_number: string;
  class_id: string | null;
};
type ResultRow = {
  student_id: string;
  ca_score: number | null;
  exam_score: number | null;
  total: number;
  subjects: { name: string } | null;
};
type Ranked = {
  student: StudentRow;
  total: number;
  average: number;
  subjects: number;
  position: number;
  lines: ResultRow[];
};

export default function ReportsModule({
  schoolId,
  schoolName,
}: {
  schoolId: string;
  schoolName: string;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [attendance, setAttendance] = useState<
    { class_id: string; status: string }[]
  >([]);
  const [fees, setFees] = useState({ due: 0, paid: 0, session: "" });
  const [terms, setTerms] = useState<
    { id: string; label: string; is_current: boolean }[]
  >([]);
  const [reportClass, setReportClass] = useState("");
  const [termId, setTermId] = useState("");
  const [ranked, setRanked] = useState<Ranked[]>([]);
  const [card, setCard] = useState<Ranked | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingResults, setLoadingResults] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const since = new Date();
        since.setDate(since.getDate() - 30);
        const sinceISO = new Date(
          since.getTime() - since.getTimezoneOffset() * 60000,
        )
          .toISOString()
          .slice(0, 10);
        const [c, st, t, session] = await Promise.all([
          supabase
            .from("classes")
            .select("id, name")
            .eq("school_id", schoolId)
            .order("name"),
          fetchAll<StudentRow>(
            (a, b) =>
              supabase
                .from("students")
                .select("id, first_name, last_name, admission_number, class_id")
                .eq("school_id", schoolId)
                .eq("status", "active")
                .range(a, b) as never,
          ),
          supabase
            .from("terms")
            .select("id, name, is_current, academic_sessions(name)")
            .eq("school_id", schoolId)
            .order("created_at", { ascending: false }),
          supabase
            .from("academic_sessions")
            .select("id, name")
            .eq("school_id", schoolId)
            .eq("is_current", true)
            .maybeSingle(),
        ]);
        const att = await fetchAll<{ class_id: string; status: string }>(
          (a, b) =>
            supabase
              .from("attendance_records")
              .select("class_id, status")
              .eq("school_id", schoolId)
              .gte("attendance_date", sinceISO)
              .range(a, b) as never,
        );
        let due = 0,
          paid = 0;
        if (session.data) {
          const [structs, pays] = await Promise.all([
            fetchAll<{ class_id: string | null; amount: number }>(
              (a, b) =>
                supabase
                  .from("fee_structures")
                  .select("class_id, amount")
                  .eq("school_id", schoolId)
                  .eq("session_id", session.data!.id)
                  .range(a, b) as never,
            ),
            fetchAll<{ amount: number }>(
              (a, b) =>
                supabase
                  .from("fee_payments")
                  .select("amount")
                  .eq("school_id", schoolId)
                  .eq("session_id", session.data!.id)
                  .range(a, b) as never,
            ),
          ]);
          due = st.reduce(
            (tot, s) =>
              tot +
              structs
                .filter((f) => f.class_id === null || f.class_id === s.class_id)
                .reduce((x, f) => x + Number(f.amount), 0),
            0,
          );
          paid = pays.reduce((x, p) => x + Number(p.amount), 0);
        }
        setClasses((c.data ?? []) as ClassRow[]);
        setReportClass(((c.data ?? [])[0] as ClassRow | undefined)?.id ?? "");
        setStudents(st);
        setAttendance(att);
        setFees({
          due,
          paid,
          session: (session.data?.name as string | undefined) ?? "",
        });
        const tl = (
          (t.data ?? []) as unknown as {
            id: string;
            name: string;
            is_current: boolean;
            academic_sessions: { name: string } | null;
          }[]
        ).map((x) => ({
          id: x.id,
          label: `${x.academic_sessions?.name ?? ""} ${x.name}`.trim(),
          is_current: x.is_current,
        }));
        setTerms(tl);
        setTermId((tl.find((x) => x.is_current) ?? tl[0])?.id ?? "");
      } catch {
        setError("Could not load report data. Please refresh and try again.");
      }
      setLoading(false);
    })();
  }, [schoolId, supabase]);

  const loadRanking = useCallback(async () => {
    if (!reportClass || !termId) {
      setRanked([]);
      return;
    }
    setLoadingResults(true);
    try {
      const rows = await fetchAll<ResultRow>(
        (a, b) =>
          supabase
            .from("results")
            .select("student_id, ca_score, exam_score, total, subjects(name)")
            .eq("school_id", schoolId)
            .eq("class_id", reportClass)
            .eq("term_id", termId)
            .range(a, b) as never,
      );
      const classStudents = students.filter((s) => s.class_id === reportClass);
      const list = classStudents
        .map((student) => {
          const lines = rows
            .filter((r) => r.student_id === student.id)
            .sort((x, y) =>
              (x.subjects?.name ?? "").localeCompare(y.subjects?.name ?? ""),
            );
          const total = lines.reduce((t, r) => t + Number(r.total), 0);
          return {
            student,
            total,
            average: lines.length ? total / lines.length : 0,
            subjects: lines.length,
            position: 0,
            lines,
          };
        })
        .filter((r) => r.subjects > 0)
        .sort((a, b) => b.total - a.total);
      list.forEach((r, i) => {
        r.position =
          i > 0 && r.total === list[i - 1].total ? list[i - 1].position : i + 1;
      }); // ties share a position
      setRanked(list);
    } catch {
      setError("Could not load results.");
    }
    setLoadingResults(false);
  }, [reportClass, termId, schoolId, students, supabase]);

  useEffect(() => {
    void loadRanking();
  }, [loadRanking]);

  const attRows = classes.map((c) => {
    const rec = attendance.filter((a) => a.class_id === c.id);
    const here = rec.filter(
      (a) => a.status === "present" || a.status === "late",
    ).length;
    return {
      ...c,
      enrolled: students.filter((s) => s.class_id === c.id).length,
      rate: rec.length ? Math.round((here / rec.length) * 100) : null,
    };
  });
  const unassigned = students.filter((s) => !s.class_id).length;
  const termLabel = terms.find((t) => t.id === termId)?.label ?? "";

  if (loading)
    return (
      <section className="classes-module">
        <p className="student-table-message">
          <Loader2 className="spin" size={18} /> Loading reports…
        </p>
      </section>
    );

  return (
    <section className="classes-module">
      <div className="classes-heading">
        <div>
          <p className="admin-kicker">INSIGHTS</p>
          <h1>Reports</h1>
          <p className="admin-subtitle">
            Enrolment, attendance (last 30 days), fee collection and class
            results.
          </p>
        </div>
      </div>
      {error && (
        <div className="student-error" role="alert">
          <AlertCircle size={17} />
          {error}
        </div>
      )}

      <div className="classes-summary">
        <article>
          <span>Active students</span>
          <strong>{students.length}</strong>
        </article>
        <article>
          <span>Fees collected{fees.session ? ` (${fees.session})` : ""}</span>
          <strong>{naira(fees.paid)}</strong>
        </article>
        <article>
          <span>Fees outstanding</span>
          <strong>{naira(Math.max(0, fees.due - fees.paid))}</strong>
        </article>
      </div>

      <div className="admin-panel">
        <div className="panel-heading">
          <div>
            <h2>Enrolment &amp; attendance by class</h2>
            <p>
              {unassigned > 0
                ? `${unassigned} active student(s) have no class.`
                : "Attendance rate counts present and late as attended."}
            </p>
          </div>
          <button
            className="export-button"
            onClick={() =>
              downloadCsv(
                "manifestors-class-summary.csv",
                [
                  ["Class", "Active students", "Attendance rate (30 days)"],
                  ...attRows.map((r) => [
                    r.name,
                    r.enrolled,
                    r.rate === null ? "" : `${r.rate}%`,
                  ]),
                ],
                csvCell,
              )
            }
          >
            <Download size={15} /> Export CSV
          </button>
        </div>
        <div className="student-table-wrap">
          <table className="student-table">
            <thead>
              <tr>
                <th>CLASS</th>
                <th>STUDENTS</th>
                <th>ATTENDANCE (30 DAYS)</th>
              </tr>
            </thead>
            <tbody>
              {attRows.length === 0 ? (
                <tr>
                  <td colSpan={3} className="student-table-message">
                    No classes yet.
                  </td>
                </tr>
              ) : (
                attRows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <b>{r.name}</b>
                    </td>
                    <td>{r.enrolled}</td>
                    <td>
                      {r.rate === null ? (
                        "No records"
                      ) : (
                        <span className="rate-bar" title={`${r.rate}%`}>
                          <i style={{ width: `${r.rate}%` }} />
                          <b>{r.rate}%</b>
                        </span>
                      )}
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
            <h2>Class results &amp; report cards</h2>
            <p>Ranked by total score. Ties share a position.</p>
          </div>
          <button
            className="export-button"
            disabled={ranked.length === 0}
            onClick={() =>
              downloadCsv(
                "manifestors-class-results.csv",
                [
                  [
                    "Position",
                    "Admission no.",
                    "Student",
                    "Subjects",
                    "Total",
                    "Average",
                  ],
                  ...ranked.map((r) => [
                    r.position,
                    r.student.admission_number,
                    `${r.student.last_name} ${r.student.first_name}`,
                    r.subjects,
                    r.total,
                    r.average.toFixed(1),
                  ]),
                ],
                csvCell,
              )
            }
          >
            <Download size={15} /> Export CSV
          </button>
        </div>
        <div className="module-filters" style={{ padding: "0 20px 12px" }}>
          <label>
            Class
            <select
              value={reportClass}
              onChange={(e) => setReportClass(e.target.value)}
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Term
            <select value={termId} onChange={(e) => setTermId(e.target.value)}>
              {terms.length === 0 && <option value="">No terms</option>}
              {terms.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="student-table-wrap">
          <table className="student-table">
            <thead>
              <tr>
                <th>POS.</th>
                <th>STUDENT</th>
                <th>SUBJECTS</th>
                <th>TOTAL</th>
                <th>AVERAGE</th>
                <th>REPORT</th>
              </tr>
            </thead>
            <tbody>
              {loadingResults ? (
                <tr>
                  <td colSpan={6} className="student-table-message">
                    <Loader2 className="spin" size={18} /> Loading…
                  </td>
                </tr>
              ) : ranked.length === 0 ? (
                <tr>
                  <td colSpan={6} className="student-table-message">
                    No results entered for this class and term yet.
                  </td>
                </tr>
              ) : (
                ranked.map((r) => (
                  <tr key={r.student.id}>
                    <td>{ordinal(r.position)}</td>
                    <td>
                      <b>
                        {r.student.last_name} {r.student.first_name}
                      </b>
                    </td>
                    <td>{r.subjects}</td>
                    <td>{r.total}</td>
                    <td>{r.average.toFixed(1)}</td>
                    <td>
                      <div className="student-row-actions">
                        <button
                          aria-label="View report card"
                          onClick={() => setCard(r)}
                        >
                          <FileText size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {card && (
        <div
          className="student-modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCard(null);
          }}
        >
          <section
            className="student-modal report-card-print"
            role="dialog"
            aria-modal="true"
            aria-label="Report card"
          >
            <div className="student-modal-heading">
              <div>
                <p className="admin-kicker">{schoolName.toUpperCase()}</p>
                <h2>Report card</h2>
              </div>
              <button
                type="button"
                className="no-print"
                onClick={() => setCard(null)}
                aria-label="Close"
              >
                <X size={19} />
              </button>
            </div>
            <p>
              <b>
                {card.student.last_name} {card.student.first_name}
              </b>{" "}
              · {card.student.admission_number}
              <br />
              {classes.find((c) => c.id === reportClass)?.name} · {termLabel}
            </p>
            <div className="student-table-wrap">
              <table className="student-table">
                <thead>
                  <tr>
                    <th>SUBJECT</th>
                    <th>CA</th>
                    <th>EXAM</th>
                    <th>TOTAL</th>
                    <th>GRADE</th>
                    <th>REMARK</th>
                  </tr>
                </thead>
                <tbody>
                  {card.lines.map((l) => {
                    const g = gradeFor(Number(l.total));
                    return (
                      <tr key={(l.subjects?.name ?? "") + l.total}>
                        <td>{l.subjects?.name ?? "—"}</td>
                        <td>{l.ca_score ?? "—"}</td>
                        <td>{l.exam_score ?? "—"}</td>
                        <td>
                          <b>{l.total}</b>
                        </td>
                        <td>{g.grade}</td>
                        <td>{g.remark}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p>
              <b>Total:</b> {card.total} · <b>Average:</b>{" "}
              {card.average.toFixed(1)} · <b>Position:</b>{" "}
              {ordinal(card.position)} of {ranked.length}
            </p>
            <p>
              <small>Printed {todayISO()}</small>
            </p>
            <div className="student-form-actions no-print">
              <button
                className="admin-primary-button"
                onClick={() => window.print()}
              >
                <Printer size={16} /> Print
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
