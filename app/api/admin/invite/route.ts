import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hit } from "@/lib/rate-limit";
import { getSiteUrl } from "@/lib/env";
import { getClientIp, isSameOrigin } from "@/lib/request-security";
import { cleanText } from "@/lib/validation";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RELATIONSHIPS = ["Mother", "Father", "Guardian", "Other"];
const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

// Admin-only: creates (or reuses) a login for a teacher or a parent and links it to the school.
export async function POST(request: Request) {
  if (!isSameOrigin(request.headers))
    return json({ error: "Request blocked." }, 403);

  // 1. Who is calling? Must be a signed-in owner/admin.
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json({ error: "Please sign in again." }, 401);

  const { data: memberships } = await supabase
    .from("school_memberships")
    .select("school_id, role")
    .eq("user_id", auth.user.id)
    .in("role", ["owner", "admin"]);
  if (!memberships || memberships.length !== 1)
    return json({ error: "Not allowed." }, 403);
  const schoolId = memberships[0].school_id as string;

  if (
    !hit(`invite:${auth.user.id}`, 30, 60 * 60_000).allowed ||
    !hit(`invite-ip:${getClientIp(request.headers)}`, 60, 60 * 60_000).allowed
  )
    return json({ error: "Too many invitations. Try again later." }, 429);

  const admin = createAdminClient();
  if (!admin)
    return json(
      { error: "Invitations are not configured on this server yet." },
      503,
    );

  // 2. Validate the request.
  let body: Record<string, unknown>;
  try {
    if (Number(request.headers.get("content-length") ?? 0) > 4096)
      throw new Error("large");
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  const kind = body.kind;

  let email = "";
  let fullName = "";
  let studentId = "";
  let teacherId = "";
  let relationship = "Guardian";

  if (kind === "teacher") {
    teacherId = String(body.teacherId ?? "");
    if (!UUID.test(teacherId)) return json({ error: "Invalid teacher." }, 400);
    const { data: teacher } = await admin
      .from("teachers")
      .select("id, full_name, email, school_id")
      .eq("id", teacherId)
      .eq("school_id", schoolId)
      .maybeSingle();
    if (!teacher || !teacher.email)
      return json(
        { error: "Add an email address to this teacher first." },
        400,
      );
    email = String(teacher.email).toLowerCase();
    fullName = String(teacher.full_name);
  } else if (kind === "parent") {
    email = String(body.email ?? "")
      .trim()
      .toLowerCase();
    fullName = cleanText(body.fullName, 120);
    studentId = String(body.studentId ?? "");
    relationship = RELATIONSHIPS.includes(String(body.relationship))
      ? String(body.relationship)
      : "Guardian";
    if (
      !EMAIL.test(email) ||
      email.length > 254 ||
      !fullName ||
      !UUID.test(studentId)
    )
      return json(
        {
          error: "Enter the parent's name, a valid email and select a student.",
        },
        400,
      );
    const { data: student } = await admin
      .from("students")
      .select("id")
      .eq("id", studentId)
      .eq("school_id", schoolId)
      .maybeSingle();
    if (!student) return json({ error: "Student not found." }, 404);
  } else {
    return json({ error: "Invalid request." }, 400);
  }

  // 3. Find or create the login.
  const { data: existing } = await admin
    .from("profiles")
    .select("id")
    .ilike("email", email)
    .maybeSingle();
  let userId = existing?.id as string | undefined;
  let invited = false;

  if (userId) {
    // Never let this endpoint change the role of someone who is already an admin.
    const { data: privileged } = await admin
      .from("school_memberships")
      .select("id")
      .eq("user_id", userId)
      .in("role", ["owner", "admin"])
      .limit(1);
    if (privileged && privileged.length > 0)
      return json({ error: "That email belongs to an administrator." }, 409);
  } else {
    const site = getSiteUrl();
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { full_name: fullName },
      ...(site
        ? { redirectTo: `${site}/auth/complete-invite?next=/set-password` }
        : {}),
    });
    if (error || !data.user)
      return json(
        { error: "Could not send the invitation. Check the email address." },
        502,
      );
    userId = data.user.id;
    invited = true;
  }

  // 4. Record the profile, role and link (service role bypasses RLS, so scope is enforced above).
  const role = kind === "teacher" ? "teacher" : "parent";
  const { error: profileError } = await admin
    .from("profiles")
    .upsert({ id: userId, full_name: fullName, email }, { onConflict: "id" });
  if (profileError) return json({ error: "Could not save the account." }, 500);

  const { error: memberError } = await admin
    .from("school_memberships")
    .upsert(
      { school_id: schoolId, user_id: userId, role },
      { onConflict: "school_id,user_id", ignoreDuplicates: true },
    );
  if (memberError) return json({ error: "Could not assign the role." }, 500);

  if (kind === "teacher") {
    const { error } = await admin
      .from("teachers")
      .update({ user_id: userId })
      .eq("id", teacherId)
      .eq("school_id", schoolId);
    if (error)
      return json({ error: "Could not link the teacher account." }, 500);
  } else {
    const { error } = await admin.from("parent_student_links").upsert(
      {
        school_id: schoolId,
        parent_user_id: userId,
        student_id: studentId,
        relationship,
      },
      { onConflict: "parent_user_id,student_id", ignoreDuplicates: true },
    );
    if (error)
      return json({ error: "Could not link the parent to the student." }, 500);
  }

  return json({
    ok: true,
    invited,
    message: invited
      ? `Invitation sent to ${email}.`
      : `${email} already has a login; access was granted without a new invitation.`,
  });
}
