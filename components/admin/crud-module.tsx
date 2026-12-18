"use client";

import {
  FormEvent,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  AlertCircle,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { FieldDef, validateFields } from "@/lib/validation";
import { todayISO } from "@/lib/format";

export type Row = { id: string; [key: string]: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
export type Lookup = {
  table: string;
  select: string;
  label: (row: Row) => string;
  parentValue?: (row: Row) => string;
  order?: { column: string; ascending: boolean };
  filter?: (query: any) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
};
type LookupOption = { value: string; label: string; parentValue?: string };
export type Column = { label: string; render: (row: Row) => ReactNode };

type Props = {
  schoolId: string;
  table: string;
  title: string;
  singular: string;
  kicker?: string;
  showAdd?: boolean;
  subtitle?: string;
  select: string;
  order?: { column: string; ascending: boolean };
  fields: FieldDef[];
  columns: Column[];
  lookups?: Record<string, Lookup>;
  searchText?: (row: Row) => string;
  rowActions?: (
    row: Row,
    ctx: {
      reload: () => Promise<void>;
      notify: (message: string, isError?: boolean) => void;
    },
  ) => ReactNode;
  canDelete?: boolean;
  canEdit?: boolean;
  addLabel?: string;
  emptyMessage?: string;
  uniqueMessage?: string;
};

export default function CrudModule(props: Props) {
  const {
    schoolId,
    table,
    title,
    singular,
    fields,
    columns,
    lookups = {},
    showAdd = true,
  } = props;
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState<Row[]>([]);
  const [options, setOptions] = useState<Record<string, LookupOption[]>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    let query = supabase
      .from(table)
      .select(props.select)
      .eq("school_id", schoolId);
    if (props.order)
      query = query.order(props.order.column, {
        ascending: props.order.ascending,
      });
    const lookupEntries = Object.entries(lookups);
    const [main, ...looked] = await Promise.all([
      query,
      ...lookupEntries.map(([, l]) => {
        let q = supabase
          .from(l.table)
          .select(l.select)
          .eq("school_id", schoolId);
        if (l.order)
          q = q.order(l.order.column, { ascending: l.order.ascending });
        if (l.filter) q = l.filter(q);
        return q;
      }),
    ]);
    if (main.error) {
      setError(
        `Could not load ${title.toLowerCase()}. Please refresh and try again.`,
      );
      setRows([]);
    } else {
      setRows((main.data ?? []) as unknown as Row[]);
    }
    const next: Record<string, LookupOption[]> = {};
    lookupEntries.forEach(([key, l], i) => {
      next[key] = ((looked[i].data ?? []) as unknown as Row[]).map((r) => ({
        value: r.id,
        label: l.label(r),
        parentValue: l.parentValue?.(r),
      }));
    });
    setOptions(next);
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId, supabase, table]);

  useEffect(() => {
    void load();
  }, [load]);

  const optionsFor = (f: FieldDef) => {
    const available: LookupOption[] =
      f.options ?? options[f.optionsFrom ?? ""] ?? [];
    if (!f.dependsOn) return available;

    const selectedParent = String(values[f.dependsOn] ?? "");
    return available.filter((option) => ("parentValue" in option ? option.parentValue === selectedParent : true));
  };

  const emptyValues = () => {
    const v: Record<string, string | boolean> = {};
    for (const f of fields) {
      v[f.name] =
        f.type === "checkbox"
          ? false
          : f.defaultToday
            ? todayISO()
            : f.defaultFirst
              ? (optionsFor(f)[0]?.value ?? "")
              : "";
    }
    return v;
  };

  const notify = (message: string, isError = false) => {
    if (isError) {
      setError(message);
      setNotice("");
    } else {
      setNotice(message);
      setError("");
    }
  };

  const openCreate = () => {
    setEditing(null);
    setValues(emptyValues());
    setError("");
    setNotice("");
    setFormOpen(true);
  };
  const openEdit = (row: Row) => {
    setEditing(row);
    const v: Record<string, string | boolean> = {};
    for (const f of fields)
      v[f.name] =
        f.type === "checkbox"
          ? Boolean(row[f.name])
          : String(row[f.name] ?? "");
    setValues(v);
    setError("");
    setNotice("");
    setFormOpen(true);
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    const optionValues: Record<string, string[]> = {};
    for (const field of fields) {
      if (field.optionsFrom)
        optionValues[field.optionsFrom] = optionsFor(field).map(
          (option) => option.value,
        );
    }
    const checked = validateFields(fields, values, optionValues);
    if (!checked.ok) {
      setError(checked.error);
      setSaving(false);
      return;
    }
    const payload = { school_id: schoolId, ...checked.value };
    const result = editing
      ? await supabase
          .from(table)
          .update(payload)
          .eq("id", editing.id)
          .eq("school_id", schoolId)
          .select("id")
          .single()
      : await supabase.from(table).insert(payload).select("id").single();
    if (result.error) {
      const code = result.error.code;
      setError(
        code === "23505"
          ? (props.uniqueMessage ??
              "A record with these details already exists.")
          : code === "42501"
            ? "Your account does not have permission to do that."
            : code === "23514" || code === "23503"
              ? "Those details are not valid. Please check and try again."
              : "Could not save. Please try again.",
      );
      setSaving(false);
      return;
    }
    setFormOpen(false);
    setEditing(null);
    setNotice(editing ? `${singular} updated.` : `${singular} added.`);
    await load();
    setSaving(false);
  };

  const remove = async (row: Row) => {
    if (
      !window.confirm(
        `Delete this ${singular.toLowerCase()}? This cannot be undone.`,
      )
    )
      return;
    const { error: deleteError } = await supabase
      .from(table)
      .delete()
      .eq("id", row.id)
      .eq("school_id", schoolId);
    if (deleteError) {
      notify(
        deleteError.code === "23503"
          ? `This ${singular.toLowerCase()} is in use and cannot be deleted.`
          : "Could not delete. Please try again.",
        true,
      );
      return;
    }
    notify(`${singular} deleted.`);
    await load();
  };

  const visible = rows.filter((row) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const text = props.searchText
      ? props.searchText(row)
      : Object.values(row)
          .filter((v) => typeof v === "string")
          .join(" ");
    return text.toLowerCase().includes(q);
  });

  const canEdit = props.canEdit !== false;
  const canDelete = props.canDelete !== false;

  return (
    <section className="classes-module">
      <div className="classes-heading">
        <div>
          {props.kicker && <p className="admin-kicker">{props.kicker}</p>}
          <h1>{title}</h1>
          {props.subtitle && <p className="admin-subtitle">{props.subtitle}</p>}
        </div>
        {props.showAdd !== false && (
          <button className="admin-primary-button" onClick={openCreate}>
            <Plus size={17} />{" "}
            {props.addLabel ?? `Add ${singular.toLowerCase()}`}
          </button>
        )}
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
            <h2>{title}</h2>
            <p>
              {visible.length} record{visible.length === 1 ? "" : "s"}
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
        <div className="classes-tools">
          <input
            aria-label={`Search ${title}`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search…"
          />
        </div>
        <div className="student-table-wrap">
          <table className="student-table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.label}>{c.label.toUpperCase()}</th>
                ))}
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={columns.length + 1}
                    className="student-table-message"
                  >
                    <Loader2 className="spin" size={18} /> Loading…
                  </td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length + 1}
                    className="student-table-message"
                  >
                    {search
                      ? "No records match your search."
                      : (props.emptyMessage ??
                        `No ${title.toLowerCase()} yet.`)}
                  </td>
                </tr>
              ) : (
                visible.map((row) => (
                  <tr key={row.id}>
                    {columns.map((c) => (
                      <td key={c.label}>{c.render(row)}</td>
                    ))}
                    <td>
                      <div className="student-row-actions">
                        {props.rowActions?.(row, { reload: load, notify })}
                        {canEdit && (
                          <button
                            aria-label={`Edit ${singular}`}
                            onClick={() => openEdit(row)}
                          >
                            <Pencil size={15} />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            aria-label={`Delete ${singular}`}
                            onClick={() => void remove(row)}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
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
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) setFormOpen(false);
        }}
      >
        <section
          className="student-modal"
          role="dialog"
          aria-modal="true"
          aria-label={`${editing ? "Edit" : "Add"} ${singular}`}
        >
          <div className="student-modal-heading">
            <div>
              <p className="admin-kicker">{title.toUpperCase()}</p>
              <h2>
                {editing
                  ? `Edit ${singular.toLowerCase()}`
                  : `Add ${singular.toLowerCase()}`}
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
          <form onSubmit={save}>
            <div className="student-form-grid">
              {fields.map((f) => (
                <label key={f.name}>
                  {f.label}
                  {f.required ? "" : " (optional)"}
                  {f.type === "select" ? (
                    <select
                      value={String(values[f.name] ?? "")}
                      onChange={(e) => {
                        const nextValues = {
                          ...values,
                          [f.name]: e.target.value,
                        };
                        for (const dependentField of fields) {
                          if (dependentField.dependsOn === f.name)
                            nextValues[dependentField.name] = "";
                        }
                        setValues(nextValues);
                      }}
                      required={f.required}
                    >
                      <option value="">
                        {f.required ? "Select…" : "None"}
                      </option>
                      {optionsFor(f).map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ) : f.type === "textarea" ? (
                    <textarea
                      value={String(values[f.name] ?? "")}
                      maxLength={f.max ?? 500}
                      rows={3}
                      onChange={(e) =>
                        setValues({ ...values, [f.name]: e.target.value })
                      }
                    />
                  ) : f.type === "checkbox" ? (
                    <input
                      type="checkbox"
                      checked={values[f.name] === true}
                      onChange={(e) =>
                        setValues({ ...values, [f.name]: e.target.checked })
                      }
                    />
                  ) : (
                    <input
                      type={f.type}
                      required={f.required}
                      placeholder={f.placeholder}
                      step={f.step}
                      maxLength={
                        f.type === "number" || f.type === "date"
                          ? undefined
                          : (f.max ?? 120)
                      }
                      min={f.type === "number" ? f.min : undefined}
                      max={f.type === "number" ? f.max : undefined}
                      value={String(values[f.name] ?? "")}
                      onChange={(e) =>
                        setValues({ ...values, [f.name]: e.target.value })
                      }
                    />
                  )}
                </label>
              ))}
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
                  : editing
                    ? "Save changes"
                    : `Add ${singular.toLowerCase()}`}
              </button>
            </div>
          </form>
        </section>
      </div>
    </section>
  );
}
