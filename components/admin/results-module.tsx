"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Loader2, Save, Eye, EyeOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { gradeFor } from "@/lib/format";

type Opt = { id: string; name: string };
type StudentRow = {
  id: string;
  admission_number: string;
  first_name: string;
  last_name: string;
};
type Scores = { ca: string; exam: string };

export default function ResultsModule({
  schoolId,
  restrictToAssigned = false,
}: {
  schoolId: string;
  restrictToAssigned?: boolean;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [classes, setClasses] = useState<Opt[]>([]);
  const [subjects, setSubjects] = useState<Opt[]>([]);
  const [terms, setTerms] = useState<(Opt & { is_current: boolean })[]>([]);
  const [assignments, setAssignments] = useState<
    { class_id: string; subject_id: string | null }[]
  >([]);
  const [classSubjects, setClassSubjects] = useState<
    { class_id: string; subject_id: string }[]
  >([]);
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [termId, setTermId] = useState("");
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [scores, setScores] = useState<Record<string, Scores>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [resultCount, setResultCount] = useState(0);
  const [publishedCount, setPublishedCount] = useState(0);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    (async () => {
      const [c, s, t, a, cs] = await Promise.all([
        supabase
          .from("classes")
          .select("id, name")
          .eq("school_id", schoolId)
          .order("name"),
        supabase
          .from("subjects")
          .select("id, name")
          .eq("school_id", schoolId)
          .order("name"),
        supabase
          .from("terms")
          .select("id, name, is_current, academic_sessions(name)")
          .eq("school_id", schoolId)
          .order("created_at", { ascending: false }),
        restrictToAssigned
          ? supabase
              .from("teacher_assignments")
              .select("class_id, subject_id")
              .eq("school_id", schoolId)
          : Promise.resolve({ data: [], error: null }),
        supabase
          .from("class_subjects")
          .select("class_id, subject_id")
          .eq("school_id", schoolId),
      ]);
      if (c.error || s.error || t.error || cs.error) {
        setError(
          "Could not load results setup. Check that the class-subject migration has been applied.",
        );
        setLoading(false);
        return;
      }
      const asg = (a.data ?? []) as {
        class_id: string;
        subject_id: string | null;
      }[];
      setAssignments(asg);
      setClassSubjects(
        (cs.data ?? []) as { class_id: string; subject_id: string }[],
      );
      const allowedClasses = restrictToAssigned
        ? new Set(asg.map((x) => x.class_id))
        : null;
      const cl = ((c.data ?? []) as Opt[]).filter(
        (x) => !allowedClasses || allowedClasses.has(x.id),
      );
      setClasses(cl);
      setClassId(cl[0]?.id ?? "");
      setSubjects((s.data ?? []) as Opt[]);
      const tl = (
        (t.data ?? []) as unknown as {
          id: string;
          name: string;
          is_current: boolean;
          academic_sessions: { name: string } | null;
        }[]
      ).map((x) => ({
        id: x.id,
        name: `${x.academic_sessions?.name ?? ""} ${x.name}`.trim(),
        is_current: x.is_current,
      }));
      setTerms(tl);
      setTermId((tl.find((x) => x.is_current) ?? tl[0])?.id ?? "");
    })().finally(() => setLoading(false));
  }, [schoolId, supabase, restrictToAssigned]);

  const subjectOptions = useMemo(() => {
    const offeredIds = new Set(
      classSubjects
        .filter((item) => item.class_id === classId)
        .map((item) => item.subject_id),
    );
    const offered = subjects.filter((subject) => offeredIds.has(subject.id));
    if (!restrictToAssigned) return offered;

    const forClass = assignments.filter(
      (assignment) => assignment.class_id === classId,
    );
    if (forClass.some((assignment) => assignment.subject_id === null))
      return offered;
    const assignedIds = new Set(
      forClass.map((assignment) => assignment.subject_id).filter(Boolean),
    );
    return offered.filter((subject) => assignedIds.has(subject.id));
  }, [subjects, classSubjects, assignments, classId, restrictToAssigned]);

  useEffect(() => {
    if (!subjectOptions.some((s) => s.id === subjectId))
      setSubjectId(subjectOptions[0]?.id ?? "");
  }, [subjectOptions, subjectId]);

  const loadGrid = useCallback(async () => {
    if (!classId || !subjectId || !termId) {
      setStudents([]);
      setResultCount(0);
      setPublishedCount(0);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    setNotice("");
    const [s, r] = await Promise.all([
      supabase
        .from("students")
        .select("id, admission_number, first_name, last_name")
        .eq("school_id", schoolId)
        .eq("class_id", classId)
        .eq("status", "active")
        .order("last_name"),
      supabase
        .from("results")
        .select("student_id, ca_score, exam_score, is_published")
        .eq("school_id", schoolId)
        .eq("class_id", classId)
        .eq("subject_id", subjectId)
        .eq("term_id", termId),
    ]);
    if (s.error || r.error) {
      setError("Could not load scores. Please try again.");
      setLoading(false);
      return;
    }
    const existingRows = (r.data ?? []) as {
      student_id: string;
      ca_score: number | null;
      exam_score: number | null;
      is_published: boolean;
    }[];
    const existing = new Map(existingRows.map((x) => [x.student_id, x]));
    setResultCount(existingRows.length);
    setPublishedCount(existingRows.filter((x) => x.is_published).length);
    const rows = (s.data ?? []) as StudentRow[];
    setStudents(rows);
    setScores(
      Object.fromEntries(
        rows.map((st) => {
          const e = existing.get(st.id);
          return [
            st.id,
            {
              ca: e?.ca_score == null ? "" : String(e.ca_score),
              exam: e?.exam_score == null ? "" : String(e.exam_score),
            },
          ];
        }),
      ),
    );
    setLoading(false);
  }, [classId, subjectId, termId, schoolId, supabase]);

  useEffect(() => {
    void loadGrid();
  }, [loadGrid]);

  const parse = (v: string, max: number): number | null | "bad" => {
    if (v.trim() === "") return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 && n <= max
      ? Math.round(n * 100) / 100
      : "bad";
  };

  const save = async () => {
    if (saving) return;
    const payload: object[] = [];
    for (const s of students) {
      const sc = scores[s.id] ?? { ca: "", exam: "" };
      const ca = parse(sc.ca, 40),
        exam = parse(sc.exam, 60);
      if (ca === "bad" || exam === "bad") {
        setError(
          `Check ${s.last_name} ${s.first_name}: CA must be 0–40 and exam 0–60.`,
        );
        return;
      }
      if (ca === null && exam === null) continue;
      payload.push({
        school_id: schoolId,
        student_id: s.id,
        class_id: classId,
        subject_id: subjectId,
        term_id: termId,
        ca_score: ca,
        exam_score: exam,
        // Any score edit withdraws this result set until an administrator reviews it again.
        is_published: false,
      });
    }
    if (payload.length === 0) {
      setError("Enter at least one score.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    const { error: e } = await supabase
      .from("results")
      .upsert(payload, { onConflict: "student_id,subject_id,term_id" });
    if (e)
      setError(
        e.code === "42501"
          ? "You do not have permission to enter results for this subject."
          : "Could not save results. Please try again.",
      );
    else {
      setPublishedCount(0);
      setResultCount(payload.length);
      setNotice(
        `Saved results for ${payload.length} student${payload.length === 1 ? "" : "s"}. They are not visible to parents until published.`,
      );
    }
    setSaving(false);
  };

  const setPublication = async (publish: boolean) => {
    if (publishing || !classId || !subjectId || !termId || resultCount === 0)
      return;
    if (
      publish &&
      !window.confirm(
        "Publish these results to the linked parents for this class, subject and term? Parents will be able to view them immediately.",
      )
    )
      return;
    setPublishing(true);
    setError("");
    setNotice("");
    const { data, error: updateError } = await supabase
      .from("results")
      .update({ is_published: publish })
      .eq("school_id", schoolId)
      .eq("class_id", classId)
      .eq("subject_id", subjectId)
      .eq("term_id", termId)
      .select("id");
    if (updateError) {
      setError("Could not update result publication. Please try again.");
    } else {
      const count = data?.length ?? 0;
      setPublishedCount(publish ? count : 0);
      setResultCount(count);
      setNotice(
        publish
          ? `${count} result${count === 1 ? "" : "s"} published to parents.`
          : "Results withdrawn from the parent portal.",
      );
    }
    setPublishing(false);
  };

  return (
    <section className="classes-module">
      <div className="classes-heading">
        <div>
          <p className="admin-kicker">ACADEMICS</p>
          <h1>Results</h1>
          <p className="admin-subtitle">
            Enter continuous assessment (out of 40) and exam (out of 60) scores
            for a subject.
          </p>
        </div>
      </div>

      <div className="admin-panel module-filters">
        <label>
          Class
          <select value={classId} onChange={(e) => setClassId(e.target.value)}>
            {classes.length === 0 && (
              <option value="">No classes available</option>
            )}
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Subject
          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
          >
            {subjectOptions.length === 0 && (
              <option value="">No subjects available</option>
            )}
            {subjectOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Term
          <select value={termId} onChange={(e) => setTermId(e.target.value)}>
            {terms.length === 0 && <option value="">No terms set up</option>}
            {terms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <div className="module-filter-actions">
          <button
            className="admin-primary-button"
            disabled={saving || students.length === 0}
            onClick={() => void save()}
          >
            {saving ? (
              <Loader2 className="spin" size={16} />
            ) : (
              <Save size={16} />
            )}{" "}
            Save scores
          </button>
          <button
            className="export-button"
            disabled={saving || publishing || resultCount === 0}
            onClick={() =>
              void setPublication(publishedCount > 0 ? false : true)
            }
            type="button"
          >
            {publishing ? (
              <Loader2 className="spin" size={16} />
            ) : publishedCount > 0 ? (
              <EyeOff size={16} />
            ) : (
              <Eye size={16} />
            )}
            {publishedCount > 0
              ? "Withdraw from parents"
              : "Publish to parents"}
          </button>
        </div>
        <p className="admin-subtitle" style={{ marginTop: 12 }}>
          {publishedCount > 0
            ? `${publishedCount} of ${resultCount} saved results are currently visible to parents.`
            : `${resultCount} saved results. Parents cannot see these results until you publish them.`}
        </p>
      </div>

      {notice && (
        <div className="student-notice" role="status">
          {notice}
        </div>
      )}
      {error && (
        <div className="student-error" role="alert">
          <AlertCircle size={17} />
          {error}
        </div>
      )}

      <div className="admin-panel">
        <div className="student-table-wrap">
          <table className="student-table">
            <thead>
              <tr>
                <th>ADM. NO.</th>
                <th>STUDENT</th>
                <th>CA (40)</th>
                <th>EXAM (60)</th>
                <th>TOTAL</th>
                <th>GRADE</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="student-table-message">
                    <Loader2 className="spin" size={18} /> Loading…
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={6} className="student-table-message">
                    Choose a class, subject and term to enter scores.
                  </td>
                </tr>
              ) : (
                students.map((s) => {
                  const sc = scores[s.id] ?? { ca: "", exam: "" };
                  const ca = Number(sc.ca) || 0,
                    exam = Number(sc.exam) || 0;
                  const filled = sc.ca !== "" || sc.exam !== "";
                  return (
                    <tr key={s.id}>
                      <td>{s.admission_number}</td>
                      <td>
                        <b>
                          {s.last_name} {s.first_name}
                        </b>
                      </td>
                      <td>
                        <input
                          className="score-input"
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={40}
                          step="0.5"
                          aria-label={`CA score for ${s.first_name} ${s.last_name}`}
                          value={sc.ca}
                          onChange={(e) =>
                            setScores({
                              ...scores,
                              [s.id]: { ...sc, ca: e.target.value },
                            })
                          }
                        />
                      </td>
                      <td>
                        <input
                          className="score-input"
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={60}
                          step="0.5"
                          aria-label={`Exam score for ${s.first_name} ${s.last_name}`}
                          value={sc.exam}
                          onChange={(e) =>
                            setScores({
                              ...scores,
                              [s.id]: { ...sc, exam: e.target.value },
                            })
                          }
                        />
                      </td>
                      <td>
                        <b>{filled ? ca + exam : "—"}</b>
                      </td>
                      <td>{filled ? gradeFor(ca + exam).grade : "—"}</td>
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
