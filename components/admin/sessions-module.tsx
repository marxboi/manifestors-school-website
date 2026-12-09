"use client";

import { SessionsModule, TermsModule } from "./academics-modules";
import Tabs from "./tabs";

export default function AcademicSessionsModule({
  schoolId,
}: {
  schoolId: string;
}) {
  return (
    <Tabs
      tabs={[
        {
          key: "sessions",
          label: "Sessions",
          content: <SessionsModule schoolId={schoolId} />,
        },
        {
          key: "terms",
          label: "Terms",
          content: <TermsModule schoolId={schoolId} />,
        },
      ]}
    />
  );
}
