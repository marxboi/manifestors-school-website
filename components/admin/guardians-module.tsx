"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Loader2,
  Mail,
  RefreshCw,
  Trash2,
  UserPlus,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cleanText } from "@/lib/validation";

type Link = {
  id: string;
  relationship: string | null;
  students: {
    first_name: string;
    last_name: string;
    admission_number: string;
  } | null;
  profiles: { full_name: string; email: string | null } | null;
};
type StudentOption = { id: string; label: string };
const RELATIONSHIPS = ["Mother", "Father", "Guardian", "Other"];

export default function GuardiansModule({ schoolId }: { schoolId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [links, setLinks] = useState<Link[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    studentId: "",
    relationship: "Mother",
  });

  const load = useCallback(async () => {
    setLoading(true);
    const [l, s] = await Promise.all([
      supabase
        .from("parent_student_links")
        .select(
          "id, relationship, students(first_name, last_name, admission_number), profiles(full_name, email)",
        )
        .eq("school_id", schoolId)
        .order("created_at", { ascending: false }),
      supabase
        .from("students")
        .select("id, first_name, last_name, admission_number")
        .eq("school_id", schoolId)
        .eq("status", "active")
        .order("last_name"),
    ]);
    if (l.error)
      setError("Could not load parents. Please refresh and try again.");
    setLinks((l.data ?? []) as unknown as Link[]);
    setStudents(
      (
        (s.data ?? []) as {
          id: string;
          first_name: string;
          last_name: string;
          admission_number: string;
        }[]
      ).map((x) => ({
        id: x.id,
        label: `${x.last_name} ${x.first_name} (${x.admission_number})`,
      })),
    );
    setLoading(false);
  }, [schoolId, supabase]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "parent",
          ...form,
          fullName: cleanText(form.fullName, 120),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      if (!res.ok) setError(body.error ?? "Could not add the parent.");
      else {
        setNotice(body.message ?? "Parent added.");
        setForm({ ...form, fullName: "", email: "" });
        await load();
      }
    } catch {
      setError("Could not reach the server.");
    }
    setSaving(false);
  };

  const remove = async (link: Link) => {
    if (!window.confirm("Remove this parent's access to the student?")) return;
    const { error: e } = await supabase
      .from("parent_student_links")
      .delete()
      .eq("id", link.id)
      .eq("school_id", schoolId);
    if (e) setError("Could not remove the link.");
    else {
      setNotice("Access removed.");
      await load();
    }
  };

  return (
    <section className="classes-module">
      <div className="classes-heading">
        <div>
          <p className="admin-kicker">FAMILIES</p>
          <h1>Parents &amp; guardians</h1>
          <p className="admin-subtitle">
            Invite a parent by email. They set their own password and can then
            see only their own child’s attendance, results and fees.
          </p>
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

      <form className="admin-panel guardian-form" onSubmit={submit}>
        <div className="student-form-grid">
          <label>
            Parent’s full name
            <input
              required
              maxLength={120}
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            />
          </label>
          <label>
            Email address
            <input
              required
              type="email"
              maxLength={254}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </label>
          <label>
            Student
            <select
              required
              value={form.studentId}
              onChange={(e) => setForm({ ...form, studentId: e.target.value })}
            >
              <option value="">Select a student…</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Relationship
            <select
              value={form.relationship}
              onChange={(e) =>
                setForm({ ...form, relationship: e.target.value })
              }
            >
              {RELATIONSHIPS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="student-form-actions">
          <button
            type="submit"
            className="admin-primary-button"
            disabled={saving}
          >
            {saving ? (
              <Loader2 className="spin" size={16} />
            ) : (
              <UserPlus size={16} />
            )}
            {saving ? "Sending…" : "Add parent & send invite"}
          </button>
        </div>
      </form>

      <div className="admin-panel classes-directory-panel">
        <div className="panel-heading">
          <div>
            <h2>Linked parents</h2>
            <p>
              {links.length} link{links.length === 1 ? "" : "s"}
            </p>
          </div>
          <button
            className="export-button"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
        <div className="student-table-wrap">
          <table className="student-table">
            <thead>
              <tr>
                <th>PARENT</th>
                <th>EMAIL</th>
                <th>STUDENT</th>
                <th>RELATIONSHIP</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="student-table-message">
                    <Loader2 className="spin" size={18} /> Loading…
                  </td>
                </tr>
              ) : links.length === 0 ? (
                <tr>
                  <td colSpan={5} className="student-table-message">
                    No parents have been added yet.
                  </td>
                </tr>
              ) : (
                links.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <b>{l.profiles?.full_name ?? "—"}</b>
                    </td>
                    <td>
                      <Mail size={13} /> {l.profiles?.email ?? "—"}
                    </td>
                    <td>
                      {l.students
                        ? `${l.students.last_name} ${l.students.first_name} (${l.students.admission_number})`
                        : "—"}
                    </td>
                    <td>{l.relationship ?? "—"}</td>
                    <td>
                      <div className="student-row-actions">
                        <button
                          aria-label="Remove access"
                          onClick={() => void remove(l)}
                        >
                          <Trash2 size={15} />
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
    </section>
  );
}
