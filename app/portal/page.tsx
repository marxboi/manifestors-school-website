import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import PortalClient from "./portal-client";

export const dynamic = "force-dynamic";

export default async function PortalPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/portal/login");

  const { data: memberships } = await supabase
    .from("school_memberships")
    .select("school_id, role, schools(name)")
    .eq("user_id", auth.user.id);

  const rows = (memberships ?? []) as unknown as {
    school_id: string;
    role: string;
    schools: { name: string } | null;
  }[];
  const portal = rows.filter(
    (m) => m.role === "teacher" || m.role === "parent",
  );
  if (portal.length === 0) {
    if (rows.some((m) => m.role === "owner" || m.role === "admin"))
      redirect("/admin");
    redirect("/portal/login?error=no-access");
  }
  const schoolId = portal[0].school_id;

  return (
    <PortalClient
      schoolId={schoolId}
      schoolName={portal[0].schools?.name ?? "Manifestors School"}
      userEmail={auth.user.email ?? ""}
      roles={portal.filter((m) => m.school_id === schoolId).map((m) => m.role)}
    />
  );
}
