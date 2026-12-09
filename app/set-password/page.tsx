import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SetPasswordClient from "./set-password-client";
import "../admin/login/login.css";

export const dynamic = "force-dynamic";

export default async function SetPasswordPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/portal/login?error=link-expired");
  return (
    <main className="admin-login-page">
      <SetPasswordClient />
    </main>
  );
}
