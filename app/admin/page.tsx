import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/Server";
import AdminDashboardClient from "./dashboard-client";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/admin/login");
  }

  const { data: memberships, error: membershipError } = await supabase
    .from("school_memberships")
    .select("school_id, role, schools(name)")
    .eq("user_id", user.id)
    .in("role", ["owner", "admin"]);

  if (membershipError || !memberships || memberships.length === 0) {
    redirect("/admin/login?error=not-authorized");
  }

  if (memberships.length > 1) {
    // A multi-school selector will be introduced when multi-school access is enabled.
    // Do not silently choose a school and risk showing the wrong school's records.
    return (
      <main
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          padding: 24,
        }}
      >
        <section
          style={{
            maxWidth: 520,
            textAlign: "center",
            fontFamily: "Arial, sans-serif",
          }}
        >
          <h1>Choose a school workspace</h1>
          <p>
            Your account has administrator access to more than one school.
            Contact the platform administrator to configure your workspace.
          </p>
        </section>
      </main>
    );
  }

  const membership = memberships[0];
  const school = Array.isArray(membership.schools)
    ? membership.schools[0]
    : membership.schools;

  return (
    <AdminDashboardClient
      schoolId={membership.school_id}
      schoolName={school?.name ?? "School workspace"}
      userEmail={user.email ?? ""}
      userId={user.id}
    />
  );
}
