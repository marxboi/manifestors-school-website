"use client";

import ClassesModule from "./classes-module";
import { SubjectsModule, AssignmentsModule } from "./academics-modules";
import Tabs from "./tabs";
import ClassSubjectsModule from "./class-subjects-module";

export default function ClassesSubjectsModule({
  schoolId,
}: {
  schoolId: string;
}) {
  return (
    <Tabs
      tabs={[
        {
          key: "classes",
          label: "Classes",
          content: <ClassesModule schoolId={schoolId} />,
        },
        {
          key: "subjects",
          label: "Subjects",
          content: <SubjectsModule schoolId={schoolId} />,
        },
        {
          key: "class-subjects",
          label: "Class subjects",
          content: <ClassSubjectsModule schoolId={schoolId} />,
        },
        {
          key: "assignments",
          label: "Teacher assignments",
          content: <AssignmentsModule schoolId={schoolId} />,
        },
      ]}
    />
  );
}
