"use client";

// @ts-ignore - Next.js handles this CSS import during build
import "./admin.css";

import { useEffect, useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Download,
  FileText,
  Filter,
  GraduationCap,
  LayoutDashboard,
  Menu,
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  School,
  TrendingUp,
  UserRound,
  Users,
  Wallet,
  UserPlus,
  Pencil,
  Trash2,
  Save,
  X,
} from "lucide-react";

const menuGroups = [
  {
    title: "MAIN MENU",
    items: [
      ["Overview", LayoutDashboard],
      ["Students", Users],
      ["Teachers", UserRound],
      ["Classes & Subjects", BookOpen],
    ],
  },
  {
    title: "ACADEMICS",
    items: [
      ["Attendance", CalendarDays],
      ["Results", FileText],
      ["Academic Sessions", GraduationCap],
    ],
  },
  {
    title: "FINANCE & SYSTEM",
    items: [
      ["School Fees", Wallet],
      ["Reports", TrendingUp],
      ["Settings", Settings],
    ],
  },
] as const;

const demoStudents = [
  {
    name: "Amara Johnson",
    id: "MFS/2026/001",
    className: "Basic 2",
    status: "Active",
    initials: "AJ",
    color: "lavender",
  },
  {
    name: "Daniel Okafor",
    id: "MFS/2026/002",
    className: "Nursery 3",
    status: "Active",
    initials: "DO",
    color: "mint",
  },
  {
    name: "Zara Ibrahim",
    id: "MFS/2026/003",
    className: "Basic 5",
    status: "Pending",
    initials: "ZI",
    color: "peach",
  },
  {
    name: "Michael Adeyemi",
    id: "MFS/2026/004",
    className: "College 1",
    status: "Active",
    initials: "MA",
    color: "blue",
  },
  {
    name: "Chidinma Eze",
    id: "MFS/2026/005",
    className: "Kindergarten 2",
    status: "Active",
    initials: "CE",
    color: "rose",
  },
];

const moduleDescriptions: Record<
  string,
  { title: string; description: string; icon: LucideIcon; tasks: string[] }
> = {
  students: {
    title: "Students",
    description: "Manage student profiles, admissions and enrolment records.",
    icon: Users,
    tasks: ["Student directory", "Register a new student", "Admission records"],
  },
  teachers: {
    title: "Teachers",
    description: "Manage teaching staff profiles and their school assignments.",
    icon: UserRound,
    tasks: ["Teacher directory", "Add staff member", "Staff assignments"],
  },
  "classes-and-subjects": {
    title: "Classes & Subjects",
    description: "Organise class groups, subjects and class teachers.",
    icon: BookOpen,
    tasks: ["Class list", "Subject list", "Class assignments"],
  },
  attendance: {
    title: "Attendance",
    description: "Record and review attendance by class, date and term.",
    icon: CalendarDays,
    tasks: ["Daily register", "Attendance summaries", "Absence records"],
  },
  results: {
    title: "Results",
    description: "Prepare assessments and manage student academic results.",
    icon: FileText,
    tasks: ["Assessment records", "Enter results", "Result summaries"],
  },
  "academic-sessions": {
    title: "Academic Sessions",
    description:
      "Configure academic years, terms and current session settings.",
    icon: GraduationCap,
    tasks: ["Session list", "Term configuration", "Set current session"],
  },
  "school-fees": {
    title: "School Fees",
    description: "Manage fee structures, invoices and payment records.",
    icon: Wallet,
    tasks: ["Fee structures", "Student invoices", "Payment records"],
  },
  reports: {
    title: "Reports",
    description: "Review school performance and administrative summaries.",
    icon: TrendingUp,
    tasks: ["Student reports", "Attendance reports", "Financial summaries"],
  },
  settings: {
    title: "Settings",
    description:
      "Manage school profile and administrator workspace preferences.",
    icon: Settings,
    tasks: ["School information", "Account settings", "Workspace preferences"],
  },
};

function Sidebar({
  open,
  onClose,
  activeSection,
  onNavigate,
}: {
  open: boolean;
  onClose: () => void;
  activeSection: string;
  onNavigate: (section: string) => void;
}) {
  return (
    <>
      {open && (
        <button
          className="admin-overlay"
          onClick={onClose}
          aria-label="Close navigation"
        />
      )}
      <aside className={`admin-sidebar ${open ? "mobile-open" : ""}`}>
        <div className="admin-brand">
          <span className="admin-brand-logo">
            <img
              src="/images/manifestors-crest.svg"
              alt="Manifestors School crest"
            />
          </span>
          <span className="admin-brand-copy">
            <b>MANIFESTORS</b>
            <small>SCHOOL ADMIN</small>
          </span>
          <button
            className="admin-close"
            onClick={onClose}
            aria-label="Close menu"
          >
            <X size={19} />
          </button>
        </div>
        <div className="admin-school-switch">
          <span className="school-switch-icon">
            <School size={17} />
          </span>
          <span>
            <b>Manifestors School</b>
            <small>Administrator workspace</small>
          </span>
          <ChevronDown size={15} />
        </div>
        {menuGroups.map((group) => (
          <div className="admin-nav-group" key={group.title}>
            <p>{group.title}</p>
            {group.items.map(([label, Icon]) => {
              const section = label
                .toLowerCase()
                .replaceAll(" ", "-")
                .replace("&", "and");
              const active = activeSection === section;
              return (
                <button
                  type="button"
                  key={label}
                  className={`admin-nav-link ${active ? "active" : ""}`}
                  aria-current={active ? "page" : undefined}
                  onClick={() => {
                    onNavigate(section);
                    onClose();
                  }}
                >
                  <Icon size={17} />
                  <span>{label}</span>
                  {active && <i />}
                </button>
              );
            })}
          </div>
        ))}
        <div className="sidebar-bottom">
          <div className="help-card">
            <CheckCircle2 size={18} />
            <b>Need assistance?</b>
            <small>Contact your platform administrator for support.</small>
          </div>
          <div className="admin-user">
            <div className="admin-avatar">AD</div>
            <span>
              <b>School Admin</b>
              <small>Demo account</small>
            </span>
            <MoreHorizontal size={18} />
          </div>
        </div>
      </aside>
    </>
  );
}

function StatCard({ label, value, change, Icon, tone, down = false }: any) {
  return (
    <article className="admin-stat-card">
      <div className={`stat-icon ${tone}`}>
        <Icon size={20} />
      </div>
      <span className="stat-label">{label}</span>
      <strong>{value}</strong>
      <div className={`stat-change ${down ? "down" : "up"}`}>
        {down ? <ArrowDownRight size={14} /> : <ArrowUpRight size={14} />}{" "}
        {change}
        <span> vs last term</span>
      </div>
    </article>
  );
}

type StudentRecord = {
  id: string;
  firstName: string;
  lastName: string;
  admissionNumber: string;
  className: string;
  status: "Active" | "Inactive";
};

const initialStudentRecords: StudentRecord[] = [
  {
    id: "demo-1",
    firstName: "Amara",
    lastName: "Johnson",
    admissionNumber: "MFS/2026/001",
    className: "Basic 2",
    status: "Active",
  },
  {
    id: "demo-2",
    firstName: "Daniel",
    lastName: "Okafor",
    admissionNumber: "MFS/2026/002",
    className: "Nursery 3",
    status: "Active",
  },
  {
    id: "demo-3",
    firstName: "Zara",
    lastName: "Ibrahim",
    admissionNumber: "MFS/2026/003",
    className: "Basic 5",
    status: "Inactive",
  },
  {
    id: "demo-4",
    firstName: "Michael",
    lastName: "Adeyemi",
    admissionNumber: "MFS/2026/004",
    className: "College 1",
    status: "Active",
  },
  {
    id: "demo-5",
    firstName: "Chidinma",
    lastName: "Eze",
    admissionNumber: "MFS/2026/005",
    className: "Kindergarten 2",
    status: "Active",
  },
];

function StudentsModule({ onBack }: { onBack: () => void }) {
  const [students, setStudents] = useState<StudentRecord[]>(
    initialStudentRecords,
  );
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    admissionNumber: "",
    className: "",
    status: "Active" as "Active" | "Inactive",
  });
  const [message, setMessage] = useState("");

  const filtered = students.filter((student) => {
    const matchesSearch =
      `${student.firstName} ${student.lastName} ${student.admissionNumber} ${student.className}`
        .toLowerCase()
        .includes(search.toLowerCase());
    return (
      matchesSearch &&
      (statusFilter === "All" || student.status === statusFilter)
    );
  });

  const openNew = () => {
    setEditingId(null);
    setForm({
      firstName: "",
      lastName: "",
      admissionNumber: "",
      className: "",
      status: "Active",
    });
    setShowForm(true);
    setMessage("");
  };

  const openEdit = (student: StudentRecord) => {
    setEditingId(student.id);
    setForm({
      firstName: student.firstName,
      lastName: student.lastName,
      admissionNumber: student.admissionNumber,
      className: student.className,
      status: student.status,
    });
    setShowForm(true);
    setMessage("");
  };

  const saveStudent = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const duplicate = students.some(
      (student) =>
        student.admissionNumber.toLowerCase() ===
          form.admissionNumber.trim().toLowerCase() && student.id !== editingId,
    );
    if (duplicate) {
      setMessage("That admission number is already used in this demo list.");
      return;
    }
    if (editingId) {
      setStudents((current) =>
        current.map((student) =>
          student.id === editingId
            ? {
                ...student,
                ...form,
                admissionNumber: form.admissionNumber.trim(),
              }
            : student,
        ),
      );
    } else {
      setStudents((current) => [
        {
          ...form,
          admissionNumber: form.admissionNumber.trim(),
          id: `demo-${Date.now()}`,
        },
        ...current,
      ]);
    }
    setShowForm(false);
    setMessage("");
  };

  const deleteStudent = (student: StudentRecord) => {
    if (
      window.confirm(
        `Remove ${student.firstName} ${student.lastName} from this temporary demo list?`,
      )
    ) {
      setStudents((current) =>
        current.filter((item) => item.id !== student.id),
      );
    }
  };

  const exportCsv = () => {
    const rows = [
      ["First name", "Last name", "Admission number", "Class", "Status"],
      ...filtered.map((student) => [
        student.firstName,
        student.lastName,
        student.admissionNumber,
        student.className,
        student.status,
      ]),
    ];
    const csv = rows
      .map((row) =>
        row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","),
      )
      .join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "manifestors-demo-students.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="students-module">
      <div className="students-heading">
        <div>
          <p className="admin-kicker">SCHOOL MANAGEMENT WORKSPACE</p>
          <h1>Student management</h1>
          <p className="admin-subtitle">
            Register, find and maintain student admission records.
          </p>
        </div>
        <button className="admin-primary-button" onClick={openNew}>
          <UserPlus size={17} /> Register student
        </button>
      </div>

      <div className="demo-alert">
        <AlertCircle size={17} />
        <span>
          <b>Demo mode only.</b> Changes on this page are held in browser memory
          and are not saved to Supabase. Refreshing the page restores the sample
          records. Do not enter real children's personal information yet.
        </span>
      </div>

      <div className="student-summary-cards">
        <article>
          <span>Total shown</span>
          <b>{students.length}</b>
        </article>
        <article>
          <span>Active</span>
          <b>{students.filter((item) => item.status === "Active").length}</b>
        </article>
        <article>
          <span>Inactive</span>
          <b>{students.filter((item) => item.status === "Inactive").length}</b>
        </article>
      </div>

      <div className="admin-panel students-directory-panel">
        <div className="panel-heading">
          <div>
            <h2>Student directory</h2>
            <p>
              {filtered.length} matching demo record
              {filtered.length === 1 ? "" : "s"}
            </p>
          </div>
          <button className="export-button" onClick={exportCsv}>
            <Download size={15} /> Export CSV
          </button>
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
              <option>All</option>
              <option>Active</option>
              <option>Inactive</option>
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
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((student) => (
                <tr key={student.id}>
                  <td>
                    <div className="student-name">
                      <span className="student-initials lavender">{`${student.firstName[0]}${student.lastName[0]}`}</span>
                      <b>
                        {student.firstName} {student.lastName}
                      </b>
                    </div>
                  </td>
                  <td>{student.admissionNumber}</td>
                  <td>{student.className}</td>
                  <td>
                    <span
                      className={`status-tag ${student.status.toLowerCase()}`}
                    >
                      {student.status}
                    </span>
                  </td>
                  <td>
                    <div className="student-row-actions">
                      <button
                        aria-label={`Edit ${student.firstName} ${student.lastName}`}
                        onClick={() => openEdit(student)}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        aria-label={`Delete ${student.firstName} ${student.lastName}`}
                        onClick={() => deleteStudent(student)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <p className="empty-search">
              No students match your search or filter.
            </p>
          )}
        </div>
      </div>

      <button className="module-back-button" onClick={onBack}>
        <LayoutDashboard size={16} /> Back to overview
      </button>

      {showForm && (
        <div
          className="student-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowForm(false);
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
                  {editingId ? "Edit student" : "Register a student"}
                </h2>
              </div>
              <button
                onClick={() => setShowForm(false)}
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
                    maxLength={60}
                    value={form.firstName}
                    onChange={(e) =>
                      setForm({ ...form, firstName: e.target.value })
                    }
                  />
                </label>
                <label>
                  Last name
                  <input
                    required
                    maxLength={60}
                    value={form.lastName}
                    onChange={(e) =>
                      setForm({ ...form, lastName: e.target.value })
                    }
                  />
                </label>
                <label>
                  Admission number
                  <input
                    required
                    maxLength={30}
                    value={form.admissionNumber}
                    onChange={(e) =>
                      setForm({ ...form, admissionNumber: e.target.value })
                    }
                  />
                </label>
                <label>
                  Class
                  <input
                    required
                    maxLength={60}
                    placeholder="e.g. Basic 2"
                    value={form.className}
                    onChange={(e) =>
                      setForm({ ...form, className: e.target.value })
                    }
                  />
                </label>
                <label>
                  Status
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        status: e.target.value as "Active" | "Inactive",
                      })
                    }
                  >
                    <option>Active</option>
                    <option>Inactive</option>
                  </select>
                </label>
              </div>
              {message && (
                <p className="student-form-error" role="alert">
                  {message}
                </p>
              )}
              <div className="student-form-actions">
                <button
                  type="button"
                  className="module-back-button"
                  onClick={() => setShowForm(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="admin-primary-button">
                  <Save size={16} />{" "}
                  {editingId ? "Save changes" : "Add student"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}

function ModuleLanding({
  section,
  onNavigate,
}: {
  section: string;
  onNavigate: (section: string) => void;
}) {
  const module = moduleDescriptions[section];
  if (!module)
    return (
      <section className="module-landing">
        <p className="admin-kicker">SCHOOL MANAGEMENT WORKSPACE</p>
        <h1>Page not found</h1>
        <p className="admin-subtitle">Choose a section from the navigation.</p>
        <button
          className="admin-primary-button"
          onClick={() => onNavigate("overview")}
        >
          Return to overview
        </button>
      </section>
    );
  const Icon = module.icon;
  return (
    <section className="module-landing">
      <p className="admin-kicker">SCHOOL MANAGEMENT WORKSPACE</p>
      <div className="module-title-row">
        <div className="module-icon">
          <Icon size={23} />
        </div>
        <div>
          <h1>{module.title}</h1>
          <p className="admin-subtitle">{module.description}</p>
        </div>
      </div>
      <div className="demo-alert">
        <AlertCircle size={17} />
        <span>
          <b>Development preview.</b> Navigation is active. Management tools and
          database operations for this section will be implemented in subsequent
          steps. No real school records are being changed.
        </span>
      </div>
      <div className="module-task-grid">
        {module.tasks.map((task) => (
          <article className="module-task-card" key={task}>
            <span>
              <CheckCircle2 size={17} />
            </span>
            <h2>{task}</h2>
            <p>
              This tool will be implemented as part of the{" "}
              {module.title.toLowerCase()} module.
            </p>
          </article>
        ))}
      </div>
      <button
        className="module-back-button"
        onClick={() => onNavigate("overview")}
      >
        <LayoutDashboard size={16} /> Back to overview
      </button>
    </section>
  );
}

export default function AdminDashboardPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("overview");

  useEffect(() => {
    const syncSectionFromHash = () => {
      const hash = window.location.hash.replace(/^#/, "");
      setActiveSection(!hash || hash === "admin-overview" ? "overview" : hash);
    };
    syncSectionFromHash();
    window.addEventListener("popstate", syncSectionFromHash);
    window.addEventListener("hashchange", syncSectionFromHash);
    return () => {
      window.removeEventListener("popstate", syncSectionFromHash);
      window.removeEventListener("hashchange", syncSectionFromHash);
    };
  }, []);

  const navigateTo = (section: string) => {
    setActiveSection(section);
    if (typeof window !== "undefined") {
      window.history.pushState(
        null,
        "",
        section === "overview" ? "/admin#admin-overview" : `/admin#${section}`,
      );
    }
  };
  const [query, setQuery] = useState("");
  const filteredStudents = useMemo(
    () =>
      demoStudents.filter((student) =>
        `${student.name} ${student.id} ${student.className}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [query],
  );

  const showComingSoon = (feature: string) => {
    window.alert(
      `${feature} is part of the next development milestone. This prototype does not save records yet.`,
    );
  };

  return (
    <div className="admin-shell" id="admin-overview">
      <Sidebar
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        activeSection={activeSection}
        onNavigate={navigateTo}
      />
      <main className="admin-main">
        <header className="admin-topbar">
          <button
            className="admin-menu-button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open navigation"
          >
            <Menu />
          </button>
          <div className="admin-breadcrumb">
            <span>Workspace</span>
            <b>/</b>
            <strong>
              {activeSection === "overview"
                ? "Overview"
                : (moduleDescriptions[activeSection]?.title ?? "Overview")}
            </strong>
          </div>
          <div className="admin-top-actions">
            <span className="session-pill">
              <i /> 2026/2027 SESSION
            </span>
            <button className="icon-button" aria-label="Notifications">
              <Bell size={18} />
              <i />
            </button>
            <div className="top-user">
              <div className="admin-avatar">AD</div>
              <span>
                <b>Administrator</b>
                <small>School management</small>
              </span>
              <ChevronDown size={15} />
            </div>
          </div>
        </header>

        <div className="admin-content">
          {activeSection === "overview" ? (
            <>
              <div className="admin-welcome-row">
                <div>
                  <p className="admin-kicker">SCHOOL MANAGEMENT WORKSPACE</p>
                  <h1>
                    Good morning, Administrator <span>✦</span>
                  </h1>
                  <p className="admin-subtitle">
                    Here&apos;s an overview of Manifestors School.
                  </p>
                </div>
                <button
                  className="admin-primary-button"
                  onClick={() => navigateTo("students")}
                >
                  <Plus size={17} /> Add new student
                </button>
              </div>

              <div className="demo-alert">
                <AlertCircle size={17} />
                <span>
                  <b>Demonstration dashboard.</b> All figures, names and
                  activities shown here are sample data. No real student
                  information is stored or connected.
                </span>
              </div>

              <section className="stats-grid">
                <StatCard
                  label="Total students"
                  value="486"
                  change="8.2%"
                  Icon={Users}
                  tone="purple"
                />
                <StatCard
                  label="Teaching staff"
                  value="32"
                  change="2.4%"
                  Icon={GraduationCap}
                  tone="green"
                />
                <StatCard
                  label="Classes"
                  value="18"
                  change="2 new"
                  Icon={BookOpen}
                  tone="orange"
                />
                <StatCard
                  label="Fee collection"
                  value="₦8.42m"
                  change="4.6%"
                  Icon={Wallet}
                  tone="blue"
                  down
                />
              </section>

              <div className="admin-content-grid">
                <section className="admin-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Student directory</h2>
                      <p>Recently added student profiles · sample records</p>
                    </div>
                    <button className="panel-more" aria-label="More options">
                      <MoreHorizontal />
                    </button>
                  </div>
                  <div className="table-tools">
                    <label className="search-field">
                      <Search size={16} />
                      <input
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Search students..."
                      />
                    </label>
                    <button
                      className="filter-button"
                      onClick={() => showComingSoon("Student filters")}
                    >
                      <Filter size={15} /> Filter
                    </button>
                    <button
                      className="export-button"
                      onClick={() => showComingSoon("Student export")}
                    >
                      <Download size={15} /> Export
                    </button>
                  </div>
                  <div className="student-table-wrap">
                    <table className="student-table">
                      <thead>
                        <tr>
                          <th>STUDENT</th>
                          <th>ADMISSION NO.</th>
                          <th>CLASS</th>
                          <th>STATUS</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {filteredStudents.map((student) => (
                          <tr key={student.id}>
                            <td>
                              <div className="student-name">
                                <span
                                  className={`student-initials ${student.color}`}
                                >
                                  {student.initials}
                                </span>
                                <b>{student.name}</b>
                              </div>
                            </td>
                            <td>{student.id}</td>
                            <td>{student.className}</td>
                            <td>
                              <span
                                className={`status-tag ${student.status.toLowerCase()}`}
                              >
                                {student.status}
                              </span>
                            </td>
                            <td>
                              <button
                                className="row-more"
                                aria-label={`Options for ${student.name}`}
                              >
                                <MoreHorizontal size={18} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {filteredStudents.length === 0 && (
                      <p className="empty-search">
                        No matching demo students found.
                      </p>
                    )}
                  </div>
                  <div className="panel-footer">
                    <span>
                      Showing {filteredStudents.length} of 486 demo records
                    </span>
                    <button onClick={() => navigateTo("students")}>
                      View student directory <ArrowUpRight size={14} />
                    </button>
                  </div>
                </section>

                <section className="admin-panel activity-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Recent activity</h2>
                      <p>Latest updates across the school</p>
                    </div>
                    <button className="panel-more" aria-label="More options">
                      <MoreHorizontal />
                    </button>
                  </div>
                  <div className="activity-list">
                    <div className="activity-item">
                      <span className="activity-icon activity-0">
                        <Users size={17} />
                      </span>
                      <div>
                        <b>New student profile created</b>
                        <p>Demo record · Basic 2</p>
                        <small>
                          <Clock3 size={12} />
                          Today, 9:42 AM
                        </small>
                      </div>
                    </div>
                    <div className="activity-item">
                      <span className="activity-icon activity-1">
                        <CalendarDays size={17} />
                      </span>
                      <div>
                        <b>Attendance register updated</b>
                        <p>Demo record · Nursery 3</p>
                        <small>
                          <Clock3 size={12} />
                          Today, 8:15 AM
                        </small>
                      </div>
                    </div>
                    <div className="activity-item">
                      <span className="activity-icon activity-2">
                        <GraduationCap size={17} />
                      </span>
                      <div>
                        <b>Academic session prepared</b>
                        <p>2026/2027 session · Draft</p>
                        <small>
                          <Clock3 size={12} />
                          Yesterday
                        </small>
                      </div>
                    </div>
                  </div>
                  <button
                    className="activity-link"
                    onClick={() => showComingSoon("Activity log")}
                  >
                    View activity log <ArrowUpRight size={14} />
                  </button>
                </section>
              </div>

              <section className="admin-panel quick-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Quick actions</h2>
                    <p>Common school administration tasks</p>
                  </div>
                </div>
                <div className="quick-actions">
                  <button onClick={() => navigateTo("students")}>
                    <span className="quick-purple">
                      <Users />
                    </span>
                    <b>Register student</b>
                    <small>Create a student profile</small>
                  </button>
                  <button onClick={() => navigateTo("teachers")}>
                    <span className="quick-green">
                      <UserRound />
                    </span>
                    <b>Add staff member</b>
                    <small>Create a teacher account</small>
                  </button>
                  <button onClick={() => navigateTo("academic-sessions")}>
                    <span className="quick-orange">
                      <CalendarDays />
                    </span>
                    <b>Set academic session</b>
                    <small>Configure term and year</small>
                  </button>
                  <button onClick={() => navigateTo("reports")}>
                    <span className="quick-blue">
                      <Activity />
                    </span>
                    <b>View reports</b>
                    <small>School performance overview</small>
                  </button>
                </div>
              </section>
              <footer className="admin-footer">
                <span>© 2026 Manifestors School · Total Excellence</span>
                <span>Administrator workspace · Prototype v0.3</span>
              </footer>
            </>
          ) : activeSection === "students" ? (
            <StudentsModule onBack={() => navigateTo("overview")} />
          ) : (
            <ModuleLanding section={activeSection} onNavigate={navigateTo} />
          )}
        </div>
      </main>
    </div>
  );
}
