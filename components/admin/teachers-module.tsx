import CrudModule from "./crud-module";
import type { FieldDef } from "@/lib/validation";

const fields: FieldDef[] = [
  {
    name: "full_name",
    label: "Full name",
    type: "text",
    required: true,
    max: 120,
    pattern: /^[\p{L}\p{M}][\p{L}\p{M}'’.\- ]*$/u,
    patternMessage: "Enter a valid name.",
  },
  {
    name: "staff_number",
    label: "Staff number",
    type: "text",
    max: 40,
    pattern: /^[A-Za-z0-9][A-Za-z0-9/_\-]*$/,
    patternMessage:
      "Staff number may only contain letters, numbers, / _ and -.",
  },
  { name: "email", label: "Email address", type: "email" },
  { name: "phone", label: "Phone", type: "tel" },
  {
    name: "status",
    label: "Status",
    type: "select",
    required: true,
    defaultFirst: true,
    options: [
      { value: "active", label: "Active" },
      { value: "inactive", label: "Inactive" },
    ],
  },
];

export default function TeachersModule({ schoolId }: { schoolId: string }) {
  return (
    <CrudModule
      schoolId={schoolId}
      table="teachers"
      title="Teachers"
      singular="Teacher"
      kicker="STAFF"
      subtitle="Manage teaching staff records."
      select="id, school_id, staff_number, full_name, email, phone, status"
      order={{ column: "full_name", ascending: true }}
      fields={fields}
      uniqueMessage="A teacher with that staff number or email already exists."
      searchText={(r) =>
        `${r.full_name} ${r.staff_number ?? ""} ${r.email ?? ""}`
      }
      columns={[
        { label: "Name", render: (r) => <b>{r.full_name}</b> },
        { label: "Staff no.", render: (r) => r.staff_number || "—" },
        { label: "Contact", render: (r) => r.email || r.phone || "—" },
        {
          label: "Status",
          render: (r) => <span className="status-tag">{r.status}</span>,
        },
      ]}
    />
  );
}
