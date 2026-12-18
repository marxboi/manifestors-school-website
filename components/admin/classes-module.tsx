"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { validateClass } from "@/lib/validation";

type SchoolClass = {
  id: string;
  name: string;
  section: string | null;
  created_at: string;
  studentCount: number;
};

type ClassForm = { name: string; section: string };
const emptyForm: ClassForm = { name: "", section: "" };

export default function ClassesModule({ schoolId }: { schoolId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<SchoolClass | null>(null);
  const [form, setForm] = useState<ClassForm>(emptyForm);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadClasses = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data, error: loadError } = await supabase
      .from("classes")
      .select("id, name, section, created_at")
      .eq("school_id", schoolId)
      .order("name", { ascending: true });

    if (loadError) {
      console.error("classes load failed", loadError.code);
      setError("Could not load classes. Please refresh and try again.");
      setClasses([]);
      setLoading(false);
      return;
    }

    const rows = data ?? [];
    const withCounts = await Promise.all(
      rows.map(async (schoolClass) => {
        const { count, error: countError } = await supabase
          .from("students")
          .select("id", { count: "exact", head: true })
          .eq("school_id", schoolId)
          .eq("class_id", schoolClass.id);
        if (countError) {
          throw new Error(`Could not count students in ${schoolClass.name}.`);
        }
        return { ...schoolClass, studentCount: count ?? 0 } as SchoolClass;
      }),
    ).catch((reason: unknown) => {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not load class enrolment counts.",
      );
      return rows.map(
        (schoolClass) => ({ ...schoolClass, studentCount: 0 }) as SchoolClass,
      );
    });

    setClasses(withCounts);
    setLoading(false);
  }, [schoolId, supabase]);

  useEffect(() => {
    void loadClasses();
  }, [loadClasses]);

  const visibleClasses = classes.filter((item) => {
    const query = search.trim().toLowerCase();
    return (
      !query ||
      item.name.toLowerCase().includes(query) ||
      (item.section ?? "").toLowerCase().includes(query)
    );
  });

  const openCreate = () => {
    setEditingClass(null);
    setForm(emptyForm);
    setError("");
    setNotice("");
    setFormOpen(true);
  };

  const openEdit = (item: SchoolClass) => {
    setEditingClass(item);
    setForm({ name: item.name, section: item.section ?? "" });
    setError("");
    setNotice("");
    setFormOpen(true);
  };

  const saveClass = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const checked = validateClass(form);
    if (!checked.ok) {
      setError(checked.error);
      setSaving(false);
      return;
    }
    const payload = { school_id: schoolId, ...checked.value };

    const result = editingClass
      ? await supabase
          .from("classes")
          .update(payload)
          .eq("id", editingClass.id)
          .eq("school_id", schoolId)
          .select("id")
          .single()
      : await supabase.from("classes").insert(payload).select("id").single();

    if (result.error) {
      if (result.error.code === "23505")
        setError("A class with this name already exists at this school.");
      else if (result.error.code === "42501")
        setError("Your account does not have permission to manage classes.");
      else setError("Could not save the class. Please try again.");
      setSaving(false);
      return;
    }

    setFormOpen(false);
    setEditingClass(null);
    setForm(emptyForm);
    setNotice(
      editingClass
        ? "Class updated successfully."
        : "Class created successfully.",
    );
    await loadClasses();
    setSaving(false);
  };

  const deleteClass = async (item: SchoolClass) => {
    if (item.studentCount > 0) {
      setError(
        `Cannot delete ${item.name} because ${item.studentCount} student(s) are assigned to it. Reassign those students first.`,
      );
      setNotice("");
      return;
    }
    if (
      !window.confirm(
        `Delete ${item.name}${item.section ? ` (${item.section})` : ""}? This cannot be undone.`,
      )
    )
      return;
    setError("");
    setNotice("");
    const { error: deleteError } = await supabase
      .from("classes")
      .delete()
      .eq("id", item.id)
      .eq("school_id", schoolId);
    if (deleteError) {
      setError(
        deleteError.code === "42501"
          ? "Your account does not have permission to delete classes."
          : deleteError.code === "23503"
            ? "This class is still linked to subjects or academic records. Remove those links before deleting it."
            : "Could not delete the class. Please try again.",
      );
      return;
    }
    setNotice("Class deleted successfully.");
    await loadClasses();
  };

  return (
    <section className="classes-module">
      <div className="classes-heading">
        <div>
          <p className="admin-kicker">SCHOOL MANAGEMENT WORKSPACE</p>
          <h1>Classes management</h1>
          <p className="admin-subtitle">
            Create and organise class groups before assigning students.
          </p>
        </div>
        <button className="admin-primary-button" onClick={openCreate}>
          <Plus size={17} /> Add class
        </button>
      </div>

      <div className="classes-summary">
        <article>
          <span>Total classes</span>
          <strong>{classes.length}</strong>
        </article>
        <article>
          <span>Students assigned</span>
          <strong>
            {classes.reduce((total, item) => total + item.studentCount, 0)}
          </strong>
        </article>
        <article>
          <span>Classes without students</span>
          <strong>
            {classes.filter((item) => item.studentCount === 0).length}
          </strong>
        </article>
      </div>

      {notice && (
        <div className="student-notice" role="status">
          {notice}
        </div>
      )}
      {error && !formOpen && (
        <div className="student-error" role="alert">
          <AlertCircle size={17} />
          {error}
        </div>
      )}

      <div className="admin-panel classes-directory-panel">
        <div className="panel-heading">
          <div>
            <h2>Class directory</h2>
            <p>
              {visibleClasses.length} class
              {visibleClasses.length === 1 ? "" : "es"}
            </p>
          </div>
          <button
            className="export-button"
            onClick={() => void loadClasses()}
            disabled={loading}
          >
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
        <div className="classes-tools">
          <input
            aria-label="Search classes"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by class or section..."
          />
        </div>
        <div className="student-table-wrap">
          <table className="student-table">
            <thead>
              <tr>
                <th>CLASS</th>
                <th>SECTION / LEVEL</th>
                <th>STUDENTS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="student-table-message">
                    <Loader2 className="spin" size={18} /> Loading classes…
                  </td>
                </tr>
              ) : visibleClasses.length === 0 ? (
                <tr>
                  <td colSpan={4} className="student-table-message">
                    {search
                      ? "No classes match your search."
                      : "No classes have been created yet. Add your first class to begin assigning students."}
                  </td>
                </tr>
              ) : (
                visibleClasses.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="class-name-cell">
                        <span>
                          <BookOpen size={17} />
                        </span>
                        <b>{item.name}</b>
                      </div>
                    </td>
                    <td>{item.section || "—"}</td>
                    <td>
                      <span className="class-student-count">
                        <Users size={14} /> {item.studentCount}
                      </span>
                    </td>
                    <td>
                      <div className="student-row-actions">
                        <button
                          aria-label={`Edit ${item.name}`}
                          onClick={() => openEdit(item)}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          aria-label={`Delete ${item.name}`}
                          onClick={() => void deleteClass(item)}
                          disabled={item.studentCount > 0}
                          title={
                            item.studentCount > 0
                              ? "Reassign students before deleting this class"
                              : "Delete class"
                          }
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

      <div
        className="student-modal-backdrop"
        hidden={!formOpen}
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) setFormOpen(false);
        }}
      >
        <section
          className="student-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="class-form-title"
        >
          <div className="student-modal-heading">
            <div>
              <p className="admin-kicker">SCHOOL STRUCTURE</p>
              <h2 id="class-form-title">
                {editingClass ? "Edit class" : "Create a class"}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              aria-label="Close form"
            >
              <X size={19} />
            </button>
          </div>
          <form onSubmit={saveClass}>
            <div className="student-form-grid">
              <label>
                Class name
                <input
                  required
                  maxLength={80}
                  placeholder="e.g. Primary 1"
                  value={form.name}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                />
              </label>
              <label>
                Section / level (optional)
                <input
                  maxLength={80}
                  placeholder="e.g. Nursery, Primary, Junior Secondary, Senior Secondary"
                  value={form.section}
                  onChange={(event) =>
                    setForm({ ...form, section: event.target.value })
                  }
                />
              </label>
            </div>
            {error && (
              <div className="student-form-error">
                <AlertCircle size={16} />
                {error}
              </div>
            )}
            <div className="student-form-actions">
              <button
                type="button"
                className="export-button"
                onClick={() => setFormOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="admin-primary-button"
                disabled={saving}
              >
                {saving ? (
                  <Loader2 className="spin" size={16} />
                ) : (
                  <Plus size={16} />
                )}
                {saving
                  ? "Saving…"
                  : editingClass
                    ? "Save changes"
                    : "Create class"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </section>
  );
}
