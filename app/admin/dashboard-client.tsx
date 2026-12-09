"use client";

import StudentsModule from "@/components/admin/students-module";
import ClassesSubjectsModule from "@/components/admin/classes-subjects-module";
import TeachersModule from "@/components/admin/teachers-module";
import GuardiansModule from "@/components/admin/guardians-module";
import AttendanceModule from "@/components/admin/attendance-module";
import ResultsModule from "@/components/admin/results-module";
import AcademicSessionsModule from "@/components/admin/sessions-module";
import FeesModule from "@/components/admin/fees-module";
import ReportsModule from "@/components/admin/reports-module";
import SettingsModule from "@/components/admin/settings-module";
import OverviewStats from "@/components/admin/overview-stats";

import "./admin.css";
import "./modules.css";

import { useEffect, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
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
      ["Parents", UserPlus],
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
  parents: {
    title: "Parents",
    description: "Invite parents and link them to their children.",
    icon: UserPlus,
    tasks: [],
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
  schoolName,
  userEmail,
}: {
  open: boolean;
  onClose: () => void;
  activeSection: string;
  onNavigate: (section: string) => void;
  schoolName: string;
  userEmail: string;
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
            <b>{schoolName}</b>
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
            <div className="admin-avatar">
              {(userEmail.slice(0, 2) || "AD").toUpperCase()}
            </div>
            <span>
              <b>Administrator</b>
              <small>{userEmail}</small>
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

export default function AdminDashboardClient({
  schoolId,
  schoolName,
  userEmail,
  userId,
}: {
  schoolId: string;
  schoolName: string;
  userEmail: string;
  userId: string;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("overview");
  const [signingOut, setSigningOut] = useState(false);

  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.assign("/admin/login");
    }
  };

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

  return (
    <div className="admin-shell" id="admin-overview">
      <Sidebar
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        activeSection={activeSection}
        onNavigate={navigateTo}
        schoolName={schoolName}
        userEmail={userEmail}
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
              <div className="admin-avatar">
                {(userEmail.slice(0, 2) || "AD").toUpperCase()}
              </div>
              <span>
                <b>Administrator</b>
                <small>{userEmail}</small>
              </span>
              <ChevronDown size={15} />
            </div>
            <button
              className="export-button"
              onClick={() => void signOut()}
              disabled={signingOut}
            >
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </header>

        <div className="admin-content">
          {activeSection === "overview" ? (
            <>
              <section className="admin-welcome-row">
                <div>
                  <p className="admin-kicker">SCHOOL MANAGEMENT WORKSPACE</p>
                  <h1>
                    Welcome, Administrator <span>✦</span>
                  </h1>
                  <p className="admin-subtitle">
                    {schoolName} administration workspace.
                  </p>
                </div>
                <button
                  className="admin-primary-button"
                  onClick={() => navigateTo("students")}
                >
                  <Plus size={17} /> Register student
                </button>
              </section>

              <OverviewStats schoolId={schoolId} />

              <section className="admin-panel admin-getting-started">
                <div className="panel-heading">
                  <div>
                    <h2>School management</h2>
                    <p>Choose a module to manage your school's records.</p>
                  </div>
                </div>
                <div className="admin-module-launch-grid">
                  <button onClick={() => navigateTo("students")}>
                    <Users size={21} />
                    <b>Students</b>
                    <span>Admissions and student profiles</span>
                  </button>
                  <button onClick={() => navigateTo("teachers")}>
                    <UserRound size={21} />
                    <b>Teachers</b>
                    <span>Teaching staff records</span>
                  </button>
                  <button onClick={() => navigateTo("classes-and-subjects")}>
                    <BookOpen size={21} />
                    <b>Classes & Subjects</b>
                    <span>Class and subject setup</span>
                  </button>
                  <button onClick={() => navigateTo("academic-sessions")}>
                    <GraduationCap size={21} />
                    <b>Academic sessions</b>
                    <span>School years and terms</span>
                  </button>
                  <button onClick={() => navigateTo("attendance")}>
                    <CalendarDays size={21} />
                    <b>Attendance</b>
                    <span>Daily attendance records</span>
                  </button>
                  <button onClick={() => navigateTo("results")}>
                    <FileText size={21} />
                    <b>Results</b>
                    <span>Assessments and reports</span>
                  </button>
                </div>
              </section>
              <footer className="admin-footer">
                <span>© 2026 {schoolName} · Total Excellence</span>
                <span>Administrator workspace</span>
              </footer>
            </>
          ) : activeSection === "students" ? (
            <StudentsModule schoolId={schoolId} />
          ) : activeSection === "teachers" ? (
            <TeachersModule schoolId={schoolId} />
          ) : activeSection === "parents" ? (
            <GuardiansModule schoolId={schoolId} />
          ) : activeSection === "classes-and-subjects" ? (
            <ClassesSubjectsModule schoolId={schoolId} />
          ) : activeSection === "attendance" ? (
            <AttendanceModule schoolId={schoolId} />
          ) : activeSection === "results" ? (
            <ResultsModule schoolId={schoolId} />
          ) : activeSection === "academic-sessions" ? (
            <AcademicSessionsModule schoolId={schoolId} />
          ) : activeSection === "school-fees" ? (
            <FeesModule schoolId={schoolId} />
          ) : activeSection === "reports" ? (
            <ReportsModule schoolId={schoolId} schoolName={schoolName} />
          ) : activeSection === "settings" ? (
            <SettingsModule schoolId={schoolId} userEmail={userEmail} />
          ) : (
            <ModuleLanding section={activeSection} onNavigate={navigateTo} />
          )}
        </div>
      </main>
    </div>
  );
}
