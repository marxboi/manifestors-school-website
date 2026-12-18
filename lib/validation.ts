// Input validation and sanitising for every form that writes to the database.
// React already escapes output (the app never uses dangerouslySetInnerHTML), so this
// layer keeps stored data clean, bounded and predictable.

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g;
const ANGLE_BRACKETS = /[<>]/g;

export function cleanText(value: unknown, max: number): string {
  return String(value ?? "")
    .normalize("NFC")
    .replace(CONTROL_CHARS, "")
    .replace(ANGLE_BRACKETS, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

const NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M}'’.\- ]*$/u;
const ADMISSION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9/_\-]{0,39}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const STUDENT_STATUSES = ["active", "inactive", "graduated", "transferred"] as const;
export type StudentStatusValue = (typeof STUDENT_STATUSES)[number];
export const STUDENT_DEPARTMENTS = ["Science", "Arts", "Commercial"] as const;
export type StudentDepartment = (typeof STUDENT_DEPARTMENTS)[number];

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export function isSeniorSecondaryClass(
  name: string | null | undefined,
  section: string | null | undefined,
): boolean {
  const classLabel = `${section ?? ""} ${name ?? ""}`.replace(/\s+/g, " ");
  return /(?:\bsenior\s+(?:secondary|high(?:\s+school)?)\b|\b(?:sss?|shs)\s*[1-3]\b|\bgrade\s*(?:10|11|12)\b)/i.test(
    classLabel,
  );
}

export function validateStudent(input: {
  admission_number: string;
  first_name: string;
  last_name: string;
  other_names: string;
  class_id: string;
  department: string;
  date_of_birth: string;
  status: string;
}): Result<{
  admission_number: string;
  first_name: string;
  last_name: string;
  other_names: string | null;
  class_id: string | null;
  department: StudentDepartment | null;
  date_of_birth: string | null;
  status: StudentStatusValue;
}> {
  const admission_number = cleanText(input.admission_number, 40);
  const first_name = cleanText(input.first_name, 80);
  const last_name = cleanText(input.last_name, 80);
  const other_names = cleanText(input.other_names, 120);
  const department = cleanText(input.department, 32);
  const selectedDepartment =
    STUDENT_DEPARTMENTS.find((item) => item === department) ?? null;

  if (!ADMISSION_PATTERN.test(admission_number))
    return { ok: false, error: "Admission number may only contain letters, numbers, / _ and -." };
  if (!first_name || !NAME_PATTERN.test(first_name))
    return { ok: false, error: "Enter a valid first name (letters, spaces, hyphens, apostrophes)." };
  if (!last_name || !NAME_PATTERN.test(last_name))
    return { ok: false, error: "Enter a valid last name (letters, spaces, hyphens, apostrophes)." };
  if (other_names && !NAME_PATTERN.test(other_names))
    return { ok: false, error: "Other names may only contain letters, spaces, hyphens and apostrophes." };

  const class_id = input.class_id ? input.class_id.trim() : "";
  if (class_id && !UUID_PATTERN.test(class_id))
    return { ok: false, error: "Select a valid class." };
  if (department && !selectedDepartment)
    return { ok: false, error: "Select a valid senior secondary department." };

  let date_of_birth: string | null = null;
  if (input.date_of_birth) {
    const dob = input.date_of_birth.trim();
    const parsed = new Date(`${dob}T00:00:00Z`);
    const valid =
      /^\d{4}-\d{2}-\d{2}$/.test(dob) &&
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === dob;
    const now = new Date();
    if (!valid || parsed > now || parsed.getUTCFullYear() < now.getUTCFullYear() - 30)
      return { ok: false, error: "Enter a valid date of birth." };
    date_of_birth = dob;
  }

  if (!(STUDENT_STATUSES as readonly string[]).includes(input.status))
    return { ok: false, error: "Select a valid status." };

  return {
    ok: true,
    value: {
      admission_number,
      first_name,
      last_name,
      other_names: other_names || null,
      class_id: class_id || null,
      department: selectedDepartment,
      date_of_birth,
      status: input.status as StudentStatusValue,
    },
  };
}

export function validateClass(input: { name: string; section: string }): Result<{
  name: string;
  section: string | null;
}> {
  const name = cleanText(input.name, 80);
  const section = cleanText(input.section, 80);
  if (!name) return { ok: false, error: "Enter a class name." };
  return { ok: true, value: { name, section: section || null } };
}

export function validateLogin(input: { email?: unknown; password?: unknown }): Result<{
  email: string;
  password: string;
}> {
  const email = String(input.email ?? "").trim().toLowerCase();
  const password = String(input.password ?? "");
  const emailOk = email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (!emailOk || password.length === 0 || password.length > 128)
    return { ok: false, error: "Enter a valid email address and password." };
  return { ok: true, value: { email, password } };
}

// Neutralise spreadsheet formula injection in exported CSV files.
export function csvCell(value: unknown): string {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

// ---------------------------------------------------------------- generic field validation
export type FieldType = "text" | "email" | "tel" | "number" | "date" | "select" | "textarea" | "checkbox";
export type FieldDef = {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  max?: number; // max length for text, max value for number
  min?: number; // min value for number
  step?: string;
  placeholder?: string;
  options?: { value: string; label: string }[];
  optionsFrom?: string; // key of a lookup defined by the module
  dependsOn?: string;
  defaultFirst?: boolean; // preselect the first option
  pattern?: RegExp;
  patternMessage?: string;
  noFuture?: boolean; // dates only
  defaultToday?: boolean; // dates only: preselect today
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[+0-9][0-9 +\-()]{6,29}$/;

export function validateFields(
  fields: FieldDef[],
  values: Record<string, string | boolean>,
  optionValues: Record<string, string[]>,
): Result<Record<string, string | number | boolean | null>> {
  const out: Record<string, string | number | boolean | null> = {};
  for (const f of fields) {
    const raw = values[f.name];
    if (f.type === "checkbox") {
      out[f.name] = raw === true;
      continue;
    }
    const text = f.type === "textarea" ? cleanText(raw, f.max ?? 500) : cleanText(raw, f.max ?? 120);
    if (!text) {
      if (f.required) return { ok: false, error: `${f.label} is required.` };
      out[f.name] = null;
      continue;
    }
    switch (f.type) {
      case "email": {
        const email = text.toLowerCase();
        if (!EMAIL_PATTERN.test(email) || email.length > 254)
          return { ok: false, error: `Enter a valid ${f.label.toLowerCase()}.` };
        out[f.name] = email;
        break;
      }
      case "tel":
        if (!PHONE_PATTERN.test(text)) return { ok: false, error: `Enter a valid ${f.label.toLowerCase()}.` };
        out[f.name] = text;
        break;
      case "number": {
        const n = Number(text);
        if (!Number.isFinite(n)) return { ok: false, error: `${f.label} must be a number.` };
        if (f.min !== undefined && n < f.min) return { ok: false, error: `${f.label} must be at least ${f.min}.` };
        if (f.max !== undefined && n > f.max) return { ok: false, error: `${f.label} must be at most ${f.max}.` };
        out[f.name] = Math.round(n * 100) / 100;
        break;
      }
      case "date": {
        const parsed = new Date(`${text}T00:00:00Z`);
        const valid = /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(parsed.getTime()) &&
          parsed.toISOString().slice(0, 10) === text;
        if (!valid || parsed.getUTCFullYear() < 1990 || parsed.getUTCFullYear() > 2100)
          return { ok: false, error: `Enter a valid ${f.label.toLowerCase()}.` };
        if (f.noFuture && parsed.getTime() > Date.now() + 86_400_000)
          return { ok: false, error: `${f.label} cannot be in the future.` };
        out[f.name] = text;
        break;
      }
      case "select": {
        const allowed = f.options ? f.options.map((o) => o.value) : (optionValues[f.optionsFrom ?? ""] ?? []);
        if (!allowed.includes(text)) return { ok: false, error: `Select a valid ${f.label.toLowerCase()}.` };
        out[f.name] = text;
        break;
      }
      default:
        if (f.pattern && !f.pattern.test(text))
          return { ok: false, error: f.patternMessage ?? `${f.label} contains invalid characters.` };
        out[f.name] = text;
    }
  }
  return { ok: true, value: out };
}

export function validateNewPassword(password: string, confirm: string): string | null {
  if (password.length < 12) return "Use at least 12 characters.";
  if (password.length > 128) return "Password is too long.";
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password))
    return "Include upper-case and lower-case letters and a number.";
  if (password !== confirm) return "The passwords do not match.";
  return null;
}
