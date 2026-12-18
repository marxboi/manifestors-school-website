"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Download,
  Filter,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  X,
  Save,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  csvCell,
  isSeniorSecondaryClass,
  STUDENT_DEPARTMENTS,
  type StudentDepartment,
  validateStudent,
} from "@/lib/validation";

type StudentStatus = "active" | "inactive" | "graduated" | "transferred";

type SchoolClass = {
  id: string;
  name: string;
  section: string | null;
};

type Student = {
  id: string;
  school_id: string;
  admission_number: string;
  first_name: string;
  last_name: string;
  other_names: string | null;
  class_id: string | null;
  department: StudentDepartment | null;
  date_of_birth: string | null;
  status: StudentStatus;
  created_at: string;
  classes?: { name: string; section: string | null } | null;
};

type StudentForm = {
  admission_number: string;
  first_name: string;
  last_name: string;
  other_names: string;
  class_id: string;
  department: string;
  date_of_birth: string;
  status: StudentStatus;
};

const emptyForm: StudentForm = {
  admission_number: "",
  first_name: "",
  last_name: "",
  other_names: "",
  class_id: "",
  department: "",
  date_of_birth: "",
  status: "active",
};

const statusLabels: Record<StudentStatus, string> = {
  active: "Active",
  inactive: "Inactive",
  graduated: "Graduated",
  transferred: "Transferred",
};

export default function StudentsModule({ schoolId }: { schoolId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [form, setForm] = useState<StudentForm>(emptyForm);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    const [studentResult, classResult] = await Promise.all([
      supabase
        .from("students")
        .select(
          "id, school_id, admission_number, first_name, last_name, other_names, class_id, department, date_of_birth, status, created_at, classes(name, section)",
        )
        .eq("school_id", schoolId)
        .order("created_at", { ascending: false }),
      supabase
        .from("classes")
        .select("id, name, section")
        .eq("school_id", schoolId)
        .order("name", { ascending: true }),
    ]);

    if (studentResult.error) {
      setError("Could not load students. Please refresh and try again.");
      setStudents([]);
    } else {
      setStudents((studentResult.data ?? []) as unknown as Student[]);
    }

    if (classResult.error) {
      setError((current) => current || "Could not load classes.");
      setClasses([]);
    } else {
      setClasses((classResult.data ?? []) as SchoolClass[]);
    }
    setLoading(false);
  }, [schoolId, supabase]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredStudents = useMemo(() => {
    const term = search.trim().toLowerCase();
    return students.filter((student) => {
      const name = [
        student.first_name,
        student.last_name,
        student.other_names ?? "",
      ]
        .join(" ")
        .toLowerCase();
      const matchesSearch =
        !term ||
        name.includes(term) ||
        student.admission_number.toLowerCase().includes(term) ||
        (student.classes?.name ?? "").toLowerCase().includes(term) ||
        (student.department ?? "").toLowerCase().includes(term);
      const matchesStatus =
        statusFilter === "all" || student.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [students, search, statusFilter]);

  const selectedClass = classes.find(
    (schoolClass) => schoolClass.id === form.class_id,
  );
  const requiresDepartment =
    selectedClass !== undefined &&
    isSeniorSecondaryClass(selectedClass.name, selectedClass.section);

  const openCreate = () => {
    setEditingStudent(null);
    setForm(emptyForm);
    setError("");
    setNotice("");
    setFormOpen(true);
  };

  const openEdit = (student: Student) => {
    setEditingStudent(student);
    setForm({
      admission_number: student.admission_number,
      first_name: student.first_name,
      last_name: student.last_name,
      other_names: student.other_names ?? "",
      class_id: student.class_id ?? "",
      department: student.department ?? "",
      date_of_birth: student.date_of_birth ?? "",
      status: student.status,
    });
    setError("");
    setNotice("");
    setFormOpen(true);
  };

  const saveStudent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");

    if (form.class_id && !selectedClass) {
      setError("Could not verify the selected class. Refresh and try again.");
      setSaving(false);
      return;
    }

    if (requiresDepartment && !form.department) {
      setError("Select a department for this senior secondary student.");
      setSaving(false);
      return;
    }

    const checked = validateStudent({
      ...form,
      department: requiresDepartment ? form.department : "",
    });
    if (!checked.ok) {
      setError(checked.error);
      setSaving(false);
      return;
    }
    const payload = { school_id: schoolId, ...checked.value };

    const result = editingStudent
      ? await supabase
          .from("students")
          .update(payload)
          .eq("id", editingStudent.id)
          .eq("school_id", schoolId)
          .select("id")
          .single()
      : await supabase.from("students").insert(payload).select("id").single();

    if (result.error) {
      if (result.error.code === "23505") {
        setError("That admission number is already in use at this school.");
      } else if (result.error.code === "42501") {
        setError(
          "Your account does not have permission to save student records.",
        );
      } else {
        setError("Could not save the student record. Please try again.");
      }
      setSaving(false);
      return;
    }

    setFormOpen(false);
    setEditingStudent(null);
    setForm(emptyForm);
    setNotice(
      editingStudent
        ? "Student record updated."
        : "Student registered successfully.",
    );
    await loadData();
    setSaving(false);
  };

  const deleteStudent = async (student: Student) => {
    if (deletingId) return;
    const name = [student.first_name, student.last_name, student.other_names]
      .filter(Boolean)
      .join(" ");
    const confirmed = window.confirm(
      `Permanently delete ${name}? This is allowed only if the student has no attendance, results, or fee-payment history. The parent link will also be removed. This cannot be undone.`,
    );
    if (!confirmed) return;

    setDeletingId(student.id);
    setError("");
    setNotice("");
    const { data, error: deleteError } = await supabase
      .from("students")
      .delete()
      .eq("id", student.id)
      .eq("school_id", schoolId)
      .select("id")
      .maybeSingle();

    if (deleteError) {
      if (deleteError.code === "23514" || deleteError.code === "23503") {
        setError(
          "This student has linked attendance, results, or fee-payment history and cannot be permanently deleted. Change the status to inactive instead.",
        );
      } else if (deleteError.code === "42501") {
        setError("Your account does not have permission to delete students.");
      } else {
        setError("Could not delete the student record. Please try again.");
      }
      setDeletingId("");
      return;
    }

    if (!data) {
      setError("The student record was not found or could not be deleted.");
      setDeletingId("");
      return;
    }

    setNotice(
      "Student record deleted. The parent link to this student was removed.",
    );
    await loadData();
    setDeletingId("");
  };

  const exportCsv = () => {
    const columns = [
      "Admission number",
      "First name",
      "Last name",
      "Other names",
      "Class",
      "Department",
      "Date of birth",
      "Status",
    ];
    const rows = filteredStudents.map((student) => [
      student.admission_number,
      student.first_name,
      student.last_name,
      student.other_names ?? "",
      student.classes?.name ?? "",
      student.department ?? "",
      student.date_of_birth ?? "",
      statusLabels[student.status],
    ]);
    const csv = [columns, ...rows]
      .map((row) => row.map((value) => csvCell(value)).join(","))
      .join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "manifestors-school-students.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="students-module">
      <div className="students-heading">
        <div>
          <p className="admin-kicker">SCHOOL MANAGEMENT WORKSPACE</p>
          <h1>Student management</h1>
          <p className="admin-subtitle">
            Manage student admissions and enrolment records.
          </p>
        </div>
        <button className="admin-primary-button" onClick={openCreate}>
          <UserPlus size={17} /> Register student
        </button>
      </div>

      <div className="student-summary-cards">
        <article>
          <span>Total students</span>
          <b>{students.length}</b>
        </article>
        <article>
          <span>Active students</span>
          <b>
            {students.filter((student) => student.status === "active").length}
          </b>
        </article>
        <article>
          <span>Other statuses</span>
          <b>
            {students.filter((student) => student.status !== "active").length}
          </b>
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

      <div className="admin-panel students-directory-panel">
        <div className="panel-heading">
          <div>
            <h2>Student directory</h2>
            <p>
              {filteredStudents.length} record
              {filteredStudents.length === 1 ? "" : "s"}
            </p>
          </div>
          <div className="students-header-actions">
            <button
              className="export-button"
              onClick={exportCsv}
              disabled={filteredStudents.length === 0}
            >
              <Download size={15} /> Export CSV
            </button>
            <button
              className="export-button"
              onClick={() => void loadData()}
              disabled={loading}
            >
              <RefreshCw size={15} /> Refresh
            </button>
          </div>
        </div>
        <div className="table-tools">
          <label className="search-field">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, admission number or class..."
            />
          </label>
          <label className="student-filter-label">
            <Filter size={15} />
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="graduated">Graduated</option>
              <option value="transferred">Transferred</option>
            </select>
          </label>
        </div>

        <div className="student-table-wrap">
          <table className="student-table">
            <thead>
              <tr>
                <th>STUDENT</th>
                <th>ADMISSION NO.</th>
                <th>CLASS</th>
                <th>DEPARTMENT</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="student-table-message">
                    <Loader2 className="spin" size={18} /> Loading student
                    records…
                  </td>
                </tr>
              ) : filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="student-table-message">
                    {search || statusFilter !== "all"
                      ? "No students match your search or filter."
                      : "No student records yet. Register the first student to get started."}
                  </td>
                </tr>
              ) : (
                filteredStudents.map((student) => (
                  <tr key={student.id}>
                    <td>
                      <div className="student-name">
                        <span className="student-initials lavender">{`${student.first_name[0] ?? ""}${student.last_name[0] ?? ""}`}</span>
                        <b>
                          {[
                            student.first_name,
                            student.last_name,
                            student.other_names,
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        </b>
                      </div>
                    </td>
                    <td>{student.admission_number}</td>
                    <td>{student.classes?.name ?? "Not assigned"}</td>
                    <td>{student.department ?? "—"}</td>
                    <td>
                      <span className={`status-tag ${student.status}`}>
                        {statusLabels[student.status]}
                      </span>
                    </td>
                    <td>
                      <div className="student-row-actions">
                        <button
                          aria-label={`Edit ${student.first_name} ${student.last_name}`}
                          onClick={() => openEdit(student)}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          aria-label={`Delete ${student.first_name} ${student.last_name}`}
                          title="Permanently delete this student"
                          disabled={deletingId === student.id}
                          onClick={() => void deleteStudent(student)}
                        >
                          {deletingId === student.id ? (
                            <Loader2 className="spin" size={15} />
                          ) : (
                            <Trash2 size={15} />
                          )}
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
          aria-labelledby="student-form-title"
        >
          <div className="student-modal-heading">
            <div>
              <p className="admin-kicker">STUDENT RECORD</p>
              <h2 id="student-form-title">
                {editingStudent ? "Edit student" : "Register a student"}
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
          <form onSubmit={saveStudent}>
            <div className="student-form-grid">
              <label>
                First name
                <input
                  required
                  maxLength={80}
                  autoComplete="given-name"
                  value={form.first_name}
                  onChange={(event) =>
                    setForm({ ...form, first_name: event.target.value })
                  }
                />
              </label>
              <label>
                Last name
                <input
                  required
                  maxLength={80}
                  autoComplete="family-name"
                  value={form.last_name}
                  onChange={(event) =>
                    setForm({ ...form, last_name: event.target.value })
                  }
                />
              </label>
              <label>
                Other names
                <input
                  maxLength={120}
                  value={form.other_names}
                  onChange={(event) =>
                    setForm({ ...form, other_names: event.target.value })
                  }
                />
              </label>
              <label>
                Admission number
                <input
                  required
                  maxLength={40}
                  value={form.admission_number}
                  onChange={(event) =>
                    setForm({ ...form, admission_number: event.target.value })
                  }
                />
              </label>
              <label>
                Class
                <select
                  value={form.class_id}
                  onChange={(event) => {
                    const classId = event.target.value;
                    const nextClass = classes.find(
                      (schoolClass) => schoolClass.id === classId,
                    );
                    setForm((current) => ({
                      ...current,
                      class_id: classId,
                      department:
                        nextClass &&
                        isSeniorSecondaryClass(
                          nextClass.name,
                          nextClass.section,
                        )
                          ? current.department
                          : "",
                    }));
                  }}
                >
                  <option value="">Not assigned</option>
                  {classes.map((schoolClass) => (
                    <option key={schoolClass.id} value={schoolClass.id}>
                      {schoolClass.name}
                      {schoolClass.section ? ` — ${schoolClass.section}` : ""}
                    </option>
                  ))}
                </select>
              </label>
              {requiresDepartment && (
                <label>
                  Department
                  <select
                    required
                    value={form.department}
                    onChange={(event) =>
                      setForm({ ...form, department: event.target.value })
                    }
                  >
                    <option value="">Select a department</option>
                    {STUDENT_DEPARTMENTS.map((department) => (
                      <option key={department} value={department}>
                        {department}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Date of birth
                <input
                  type="date"
                  value={form.date_of_birth}
                  onChange={(event) =>
                    setForm({ ...form, date_of_birth: event.target.value })
                  }
                />
              </label>
              <label>
                Status
                <select
                  value={form.status}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      status: event.target.value as StudentStatus,
                    })
                  }
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="graduated">Graduated</option>
                  <option value="transferred">Transferred</option>
                </select>
              </label>
            </div>
            {error && (
              <p className="student-form-error" role="alert">
                {error}
              </p>
            )}
            <div className="student-form-actions">
              <button
                type="button"
                className="module-back-button"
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
                  <Save size={16} />
                )}
                {saving
                  ? "Saving…"
                  : editingStudent
                    ? "Save changes"
                    : "Register student"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </section>
  );
}
