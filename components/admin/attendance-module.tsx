"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCheck, Loader2, Save } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { todayISO } from "@/lib/format";

type Status = "present" | "absent" | "late" | "excused";
type ClassOption = { id: string; name: string };
type StudentRow = {
  id: string;
  admission_number: string;
  first_name: string;
  last_name: string;
};
const STATUSES: Status[] = ["present", "absent", "late", "excused"];

// Shared by admins (all classes) and teachers (only assigned classes — enforced by the database too).
export default function AttendanceModule({
  schoolId,
  restrictToAssigned = false,
}: {
  schoolId: string;
  restrictToAssigned?: boolean;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [classId, setClassId] = useState("");
  const [date, setDate] = useState(todayISO());
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [marks, setMarks] = useState<Record<string, Status>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    (async () => {
      const { data: all, error: e } = await supabase
        .from("classes")
        .select("id, name")
        .eq("school_id", schoolId)
        .order("name");
      if (e) {
        setError("Could not load classes.");
        setLoading(false);
        return;
      }
      let list = (all ?? []) as ClassOption[];
      if (restrictToAssigned) {
        const { data: asg } = await supabase
          .from("teacher_assignments")
          .select("class_id")
          .eq("school_id", schoolId);
        const ids = new Set((asg ?? []).map((a) => a.class_id as string));
        list = list.filter((c) => ids.has(c.id));
      }
      setClasses(list);
      setClassId(list[0]?.id ?? "");
      setLoading(false);
    })();
  }, [schoolId, supabase, restrictToAssigned]);

  const loadRegister = useCallback(async () => {
    if (!classId) {
      setStudents([]);
      return;
    }
    setLoading(true);
    setError("");
    setNotice("");
    const [s, a] = await Promise.all([
      supabase
        .from("students")
        .select("id, admission_number, first_name, last_name")
        .eq("school_id", schoolId)
        .eq("class_id", classId)
        .eq("status", "active")
        .order("last_name"),
      supabase
        .from("attendance_records")
        .select("student_id, status")
        .eq("school_id", schoolId)
        .eq("class_id", classId)
        .eq("attendance_date", date),
    ]);
    if (s.error || a.error) {
      setError("Could not load the register. Please try again.");
      setLoading(false);
      return;
    }
    const existing = new Map(
      (a.data ?? []).map((r) => [r.student_id as string, r.status as Status]),
    );
    const rows = (s.data ?? []) as StudentRow[];
    setStudents(rows);
    setMarks(
      Object.fromEntries(
        rows.map((r) => [r.id, existing.get(r.id) ?? "present"]),
      ),
    );
    setLoading(false);
  }, [classId, date, schoolId, supabase]);

  useEffect(() => {
    void loadRegister();
  }, [loadRegister]);

  const save = async () => {
    if (saving || students.length === 0) return;
    if (date > todayISO()) {
      setError("Attendance cannot be recorded for a future date.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    const payload = students.map((s) => ({
      school_id: schoolId,
      student_id: s.id,
      class_id: classId,
      attendance_date: date,
      status: marks[s.id] ?? "present",
    }));
    const { error: e } = await supabase
      .from("attendance_records")
      .upsert(payload, { onConflict: "student_id,attendance_date" });
    if (e)
      setError(
        e.code === "42501"
          ? "You do not have permission to mark this class."
          : "Could not save attendance. Please try again.",
      );
    else
      setNotice(
        `Attendance saved for ${students.length} student${students.length === 1 ? "" : "s"}.`,
      );
    setSaving(false);
  };

  const counts = STATUSES.map(
    (st) => [st, students.filter((s) => marks[s.id] === st).length] as const,
  );

  return (
    <section className="classes-module">
      <div className="classes-heading">
        <div>
          <p className="admin-kicker">ACADEMICS</p>
          <h1>Attendance</h1>
          <p className="admin-subtitle">
            Take the daily register for a class. Saving again on the same day
            updates the record.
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
          Date
          <input
            type="date"
            value={date}
            max={todayISO()}
            min="2020-01-01"
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
        </label>
        <div className="module-filter-actions">
          <button
            className="export-button"
            disabled={students.length === 0}
            onClick={() =>
              setMarks(
                Object.fromEntries(students.map((s) => [s.id, "present"])),
              )
            }
          >
            <CheckCheck size={15} /> All present
          </button>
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
            Save register
          </button>
        </div>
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

      <div className="classes-summary">
        {counts.map(([st, n]) => (
          <article key={st}>
            <span style={{ textTransform: "capitalize" }}>{st}</span>
            <strong>{n}</strong>
          </article>
        ))}
      </div>

      <div className="admin-panel">
        <div className="student-table-wrap">
          <table className="student-table">
            <thead>
              <tr>
                <th>ADM. NO.</th>
                <th>STUDENT</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={3} className="student-table-message">
                    <Loader2 className="spin" size={18} /> Loading…
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={3} className="student-table-message">
                    {classId
                      ? "No active students in this class."
                      : "No class selected."}
                  </td>
                </tr>
              ) : (
                students.map((s) => (
                  <tr key={s.id}>
                    <td>{s.admission_number}</td>
                    <td>
                      <b>
                        {s.last_name} {s.first_name}
                      </b>
                    </td>
                    <td>
                      <div
                        className="attendance-options"
                        role="radiogroup"
                        aria-label={`Status for ${s.first_name} ${s.last_name}`}
                      >
                        {STATUSES.map((st) => (
                          <button
                            key={st}
                            type="button"
                            role="radio"
                            aria-checked={marks[s.id] === st}
                            className={`att-btn att-${st} ${marks[s.id] === st ? "on" : ""}`}
                            onClick={() => setMarks({ ...marks, [s.id]: st })}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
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
