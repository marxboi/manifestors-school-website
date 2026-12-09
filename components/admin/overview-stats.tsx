"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { todayISO } from "@/lib/format";

export default function OverviewStats({ schoolId }: { schoolId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [stats, setStats] = useState<{
    students: number;
    teachers: number;
    classes: number;
    attendance: string;
  } | null>(null);

  useEffect(() => {
    (async () => {
      const count = (table: string, filter?: [string, string]) => {
        let q = supabase
          .from(table)
          .select("id", { count: "exact", head: true })
          .eq("school_id", schoolId);
        if (filter) q = q.eq(filter[0], filter[1]);
        return q;
      };
      const [students, teachers, classes, today] = await Promise.all([
        count("students", ["status", "active"]),
        count("teachers", ["status", "active"]),
        count("classes"),
        supabase
          .from("attendance_records")
          .select("status")
          .eq("school_id", schoolId)
          .eq("attendance_date", todayISO())
          .limit(1000),
      ]);
      const rec = today.data ?? [];
      const here = rec.filter(
        (r) => r.status === "present" || r.status === "late",
      ).length;
      setStats({
        students: students.count ?? 0,
        teachers: teachers.count ?? 0,
        classes: classes.count ?? 0,
        attendance: rec.length
          ? `${Math.round((here / rec.length) * 100)}%`
          : "Not taken",
      });
    })().catch(() => setStats(null));
  }, [schoolId, supabase]);

  const items: [string, string | number][] = [
    ["Active students", stats?.students ?? "…"],
    ["Active teachers", stats?.teachers ?? "…"],
    ["Classes", stats?.classes ?? "…"],
    ["Attendance today", stats?.attendance ?? "…"],
  ];
  return (
    <div
      className="classes-summary"
      style={{
        gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
        marginBottom: 16,
      }}
    >
      {items.map(([label, value]) => (
        <article key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
        </article>
      ))}
    </div>
  );
}
