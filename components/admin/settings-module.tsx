"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { AlertCircle, Loader2, Save } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import PasswordForm from "@/components/auth/password-form";
import Tabs from "./tabs";
import { FieldDef, validateFields } from "@/lib/validation";

const fields: FieldDef[] = [
  {
    name: "name",
    label: "School name",
    type: "text",
    required: true,
    max: 120,
  },
  { name: "motto", label: "Motto", type: "text", max: 120 },
  { name: "address", label: "Address", type: "textarea", max: 300 },
  { name: "phone", label: "Phone", type: "tel" },
  { name: "email", label: "Email", type: "email" },
];

function Profile({ schoolId }: { schoolId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    supabase
      .from("schools")
      .select("name, motto, address, phone, email")
      .eq("id", schoolId)
      .single()
      .then(({ data, error: e }) => {
        if (e || !data) setError("Could not load the school profile.");
        else
          setValues(
            Object.fromEntries(
              fields.map((f) => [
                f.name,
                String((data as Record<string, unknown>)[f.name] ?? ""),
              ]),
            ),
          );
        setLoading(false);
      });
  }, [schoolId, supabase]);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const checked = validateFields(fields, values, {});
    if (!checked.ok) return setError(checked.error);
    setSaving(true);
    setError("");
    setNotice("");
    const { error: e } = await supabase
      .from("schools")
      .update(checked.value)
      .eq("id", schoolId);
    if (e)
      setError(
        e.code === "42501"
          ? "Your account does not have permission to edit the school profile."
          : "Could not save. Please try again.",
      );
    else setNotice("School profile saved.");
    setSaving(false);
  };

  if (loading)
    return (
      <p className="student-table-message">
        <Loader2 className="spin" size={18} /> Loading…
      </p>
    );
  return (
    <form className="admin-panel guardian-form" onSubmit={save}>
      <div className="student-form-grid">
        {fields.map((f) => (
          <label key={f.name}>
            {f.label}
            {f.type === "textarea" ? (
              <textarea
                rows={3}
                maxLength={f.max}
                value={String(values[f.name] ?? "")}
                onChange={(e) =>
                  setValues({ ...values, [f.name]: e.target.value })
                }
              />
            ) : (
              <input
                type={f.type}
                required={f.required}
                maxLength={f.max ?? 120}
                value={String(values[f.name] ?? "")}
                onChange={(e) =>
                  setValues({ ...values, [f.name]: e.target.value })
                }
              />
            )}
          </label>
        ))}
      </div>
      {notice && (
        <div className="student-notice" role="status">
          {notice}
        </div>
      )}
      {error && (
        <div className="student-form-error">
          <AlertCircle size={16} />
          {error}
        </div>
      )}
      <div className="student-form-actions">
        <button
          type="submit"
          className="admin-primary-button"
          disabled={saving}
        >
          {saving ? <Loader2 className="spin" size={16} /> : <Save size={16} />}{" "}
          Save profile
        </button>
      </div>
    </form>
  );
}

function ActivityLog({ schoolId }: { schoolId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState<
    {
      id: number;
      table_name: string;
      action: string;
      changed_at: string;
      actor: string | null;
    }[]
  >([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("audit_log")
        .select("id, table_name, action, changed_at, actor")
        .eq("school_id", schoolId)
        .order("changed_at", { ascending: false })
        .limit(100);
      const list = (data ?? []) as typeof rows;
      setRows(list);
      const ids = [
        ...new Set(list.map((r) => r.actor).filter(Boolean)),
      ] as string[];
      if (ids.length) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, email, full_name")
          .in("id", ids);
        setNames(
          Object.fromEntries(
            (profiles ?? []).map((p) => [
              p.id as string,
              (p.email ?? p.full_name) as string,
            ]),
          ),
        );
      }
      setLoading(false);
    })();
  }, [schoolId, supabase]);

  return (
    <div className="admin-panel">
      <div className="panel-heading">
        <div>
          <h2>Activity log</h2>
          <p>The latest 100 changes to students, teachers, results and fees.</p>
        </div>
      </div>
      <div className="student-table-wrap">
        <table className="student-table">
          <thead>
            <tr>
              <th>WHEN</th>
              <th>WHO</th>
              <th>RECORD</th>
              <th>ACTION</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={4} className="student-table-message">
                  <Loader2 className="spin" size={18} /> Loading…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="student-table-message">
                  No activity recorded yet.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.changed_at).toLocaleString("en-NG")}</td>
                  <td>
                    {r.actor ? (names[r.actor] ?? "Unknown user") : "System"}
                  </td>
                  <td>{r.table_name.replaceAll("_", " ")}</td>
                  <td style={{ textTransform: "capitalize" }}>
                    {r.action.toLowerCase()}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function SettingsModule({
  schoolId,
  userEmail,
}: {
  schoolId: string;
  userEmail: string;
}) {
  const [done, setDone] = useState(false);
  return (
    <section className="classes-module">
      <div className="classes-heading">
        <div>
          <p className="admin-kicker">SYSTEM</p>
          <h1>Settings</h1>
          <p className="admin-subtitle">
            School profile, your password and the activity log.
          </p>
        </div>
      </div>
      <Tabs
        tabs={[
          {
            key: "profile",
            label: "School profile",
            content: <Profile schoolId={schoolId} />,
          },
          {
            key: "account",
            label: "My account",
            content: (
              <div className="admin-panel guardian-form">
                <p>
                  Signed in as <b>{userEmail}</b>
                </p>
                {done && (
                  <div className="student-notice" role="status">
                    Password changed.
                  </div>
                )}
                <PasswordForm
                  submitLabel="Change password"
                  onDone={() => setDone(true)}
                />
              </div>
            ),
          },
          {
            key: "activity",
            label: "Activity log",
            content: <ActivityLog schoolId={schoolId} />,
          },
        ]}
      />
    </section>
  );
}
