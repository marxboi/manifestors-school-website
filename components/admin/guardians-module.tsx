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
import { fetchAll } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import { cleanText } from "@/lib/validation";

type Link = {
  id: string;
  parent_user_id: string;
  student_id: string;
  relationship: string | null;
  students: {
    first_name: string;
    last_name: string;
    admission_number: string;
  } | null;
  profiles: { full_name: string; email: string | null } | null;
};
type StudentOption = { id: string; label: string };
type ParentGroup = {
  parentUserId: string;
  fullName: string;
  email: string;
  links: Link[];
};
const RELATIONSHIPS = ["Mother", "Father", "Guardian", "Other"];

export default function GuardiansModule({ schoolId }: { schoolId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [links, setLinks] = useState<Link[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingParentId, setEditingParentId] = useState<string | null>(null);
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    studentIds: [] as string[],
    relationship: "Mother",
  });

  const parentGroups = useMemo(() => {
    const groups = new Map<string, ParentGroup>();

    links.forEach((link) => {
      const parentUserId = link.parent_user_id;
      let group = groups.get(parentUserId);
      if (!group) {
        group = {
          parentUserId,
          fullName: link.profiles?.full_name ?? "—",
          email: link.profiles?.email ?? "—",
          links: [],
        };
        groups.set(parentUserId, group);
      }
      group.links.push(link);
    });

    return [...groups.values()];
  }, [links]);

  const editingParent = parentGroups.find(
    (parent) => parent.parentUserId === editingParentId,
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [loadedLinks, activeStudents] = await Promise.all([
        fetchAll<Link>((from, to) =>
          supabase
            .from("parent_student_links")
            .select(
              "id, parent_user_id, student_id, relationship, students(first_name, last_name, admission_number), profiles(full_name, email)",
            )
            .eq("school_id", schoolId)
            .order("created_at", { ascending: false })
            .range(from, to) as never,
        ),
        fetchAll<{
          id: string;
          first_name: string;
          last_name: string;
          admission_number: string;
        }>((from, to) =>
          supabase
            .from("students")
            .select("id, first_name, last_name, admission_number")
            .eq("school_id", schoolId)
            .eq("status", "active")
            .order("last_name")
            .range(from, to) as never,
        ),
      ]);
      setLinks(loadedLinks);
      const linkedStudentIds = new Set(
        loadedLinks.map((link) => link.student_id),
      );
      setStudents(
        activeStudents
          .filter((student) => !linkedStudentIds.has(student.id))
          .map((student) => ({
            id: student.id,
            label: `${student.last_name} ${student.first_name} (${student.admission_number})`,
          })),
      );
    } catch (loadError) {
      console.error("Parent and student loading failed:", loadError);
      setLinks([]);
      setStudents([]);
      setError(
        "Could not load parents or unlinked students. Please refresh and try again.",
      );
    } finally {
      setLoading(false);
    }
  }, [schoolId, supabase]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    if (form.studentIds.length === 0) {
      setError("Select at least one student to link to this parent.");
      return;
    }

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
      if (!res.ok) {
        setError(body.error ?? "Could not save the parent.");
        return;
      }
      setNotice(body.message ?? "Parent saved.");
      setEditingParentId(null);
      setForm({
        fullName: "",
        email: "",
        studentIds: [],
        relationship: "Mother",
      });
      await load();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setSaving(false);
    }
  };

  const editParent = (parent: ParentGroup) => {
    setEditingParentId(parent.parentUserId);
    setForm({
      fullName: parent.fullName === "—" ? "" : parent.fullName,
      email: parent.email === "—" ? "" : parent.email,
      studentIds: [],
      relationship: parent.links[0]?.relationship ?? "Guardian",
    });
    setError("");
    setNotice("");
  };

  const cancelEdit = () => {
    setEditingParentId(null);
    setForm({
      fullName: "",
      email: "",
      studentIds: [],
      relationship: "Mother",
    });
    setError("");
  };

  const remove = async (link: Link) => {
    const parentName = link.profiles?.full_name ?? "This parent";
    const studentName = link.students
      ? `${link.students.first_name} ${link.students.last_name}`
      : "this student";
    if (
      !window.confirm(
        `Remove ${parentName}'s access to ${studentName}?`,
      )
    )
      return;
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
            Invite a parent and link one or more students. Use Edit / add
            students to connect additional children to an existing parent.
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
        <h2>{editingParent ? "Edit parent & add students" : "Add a parent"}</h2>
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
              readOnly={Boolean(editingParentId && form.email)}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            {editingParentId && form.email && (
              <small>Email is used for the parent’s login and can’t be changed here.</small>
            )}
          </label>
          <label>
            {editingParent ? "Relationship for new links" : "Relationship"}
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
          <div className="guardian-student-picker">
            <span id="guardian-student-label">
              {editingParent ? "Add students to this parent" : "Students"}
            </span>
            <div
              className="guardian-student-options"
              role="group"
              aria-labelledby="guardian-student-label"
            >
              {students.length === 0 ? (
                <p>No unlinked active students are available.</p>
              ) : (
                students.map((student) => {
                  const alreadyLinked =
                    editingParent?.links.some(
                      (link) => link.student_id === student.id,
                    ) ?? false;
                  const checked =
                    alreadyLinked || form.studentIds.includes(student.id);

                  return (
                    <label
                      key={student.id}
                      className="guardian-student-option"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={saving || alreadyLinked}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            studentIds: event.target.checked
                              ? [...current.studentIds, student.id]
                              : current.studentIds.filter(
                                  (id) => id !== student.id,
                                ),
                          }))
                        }
                      />
                      <span>{student.label}</span>
                      {alreadyLinked && <small>Already linked</small>}
                    </label>
                  );
                })
              )}
            </div>
          </div>
        </div>
        <div className="student-form-actions">
          {editingParent && (
            <button
              type="button"
              className="export-button"
              onClick={cancelEdit}
              disabled={saving}
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            className="admin-primary-button"
            disabled={saving || form.studentIds.length === 0}
          >
            {saving ? (
              <Loader2 className="spin" size={16} />
            ) : (
              <UserPlus size={16} />
            )}
            {saving
              ? "Saving…"
              : editingParent
                ? "Save parent & add students"
                : "Add parent & send invite"}
          </button>
        </div>
      </form>

      <div className="admin-panel classes-directory-panel">
        <div className="panel-heading">
          <div>
            <h2>Linked parents</h2>
            <p>
              {parentGroups.length} parent{parentGroups.length === 1 ? "" : "s"}{" "}
              · {links.length} linked student{links.length === 1 ? "" : "s"}
            </p>
          </div>
          <button
            type="button"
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
                <th>LINKED STUDENTS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="student-table-message">
                    <Loader2 className="spin" size={18} /> Loading…
                  </td>
                </tr>
              ) : links.length === 0 ? (
                <tr>
                  <td colSpan={4} className="student-table-message">
                    No parents have been added yet.
                  </td>
                </tr>
              ) : (
                parentGroups.map((parent) => (
                  <tr key={parent.parentUserId}>
                    <td>
                      <b>{parent.fullName}</b>
                    </td>
                    <td>
                      <Mail size={13} /> {parent.email}
                    </td>
                    <td>
                      <ul className="guardian-student-list">
                        {parent.links.map((link) => (
                          <li key={link.id}>
                            <span>
                              {link.students
                                ? `${link.students.last_name} ${link.students.first_name} (${link.students.admission_number})`
                                : "Student unavailable"}
                              {link.relationship
                                ? ` · ${link.relationship}`
                                : ""}
                            </span>
                            <div className="student-row-actions">
                              <button
                                type="button"
                                aria-label={`Remove ${parent.fullName}'s access to ${link.students?.first_name ?? "student"}`}
                                onClick={() => void remove(link)}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="export-button"
                        onClick={() => editParent(parent)}
                      >
                        <UserPlus size={15} /> Edit / add students
                      </button>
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
