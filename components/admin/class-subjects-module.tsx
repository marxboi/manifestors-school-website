"use client";

import CrudModule from "./crud-module";
import type { FieldDef } from "@/lib/validation";

export default function ClassSubjectsModule({
  schoolId,
}: {
  schoolId: string;
}) {
  const fields: FieldDef[] = [
    {
      name: "class_id",
      label: "Class",
      type: "select",
      required: true,
      optionsFrom: "classes",
    },
    {
      name: "subject_id",
      label: "Subject",
      type: "select",
      required: true,
      optionsFrom: "subjects",
    },
  ];

  return (
    <CrudModule
      schoolId={schoolId}
      table="class_subjects"
      title="Class subjects"
      singular="Class subject"
      kicker="ACADEMICS"
      subtitle="Choose which subjects are taught in each class. A subject can be offered in multiple classes."
      select="id, school_id, class_id, subject_id, classes(name), subjects(name)"
      order={{ column: "created_at", ascending: false }}
      fields={fields}
      uniqueMessage="That subject is already assigned to this class."
      lookups={{
        classes: {
          table: "classes",
          select: "id, name, section",
          label: (row) =>
            row.section ? `${row.name} — ${row.section}` : row.name,
          order: { column: "name", ascending: true },
        },
        subjects: {
          table: "subjects",
          select: "id, name, code",
          label: (row) => (row.code ? `${row.name} (${row.code})` : row.name),
          order: { column: "name", ascending: true },
        },
      }}
      searchText={(row) =>
        `${row.classes?.name ?? ""} ${row.subjects?.name ?? ""}`
      }
      columns={[
        { label: "Class", render: (row) => <b>{row.classes?.name ?? "—"}</b> },
        { label: "Subject", render: (row) => row.subjects?.name ?? "—" },
      ]}
      emptyMessage="No subjects have been assigned to classes yet."
    />
  );
}
