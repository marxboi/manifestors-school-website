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

// Admin-only: creates (or reuses) a parent login and links it to a student.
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
    if (Number(request.headers.get("content-length") ?? 0) > 16_384)
      throw new Error("large");
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  if (body.kind !== "parent") return json({ error: "Invalid request." }, 400);

  let email = "";
  let fullName = "";
  let relationship = "Guardian";

  email = String(body.email ?? "")
    .trim()
    .toLowerCase();
  fullName = cleanText(body.fullName, 120);
  const requestedStudentIds = Array.isArray(body.studentIds)
    ? body.studentIds
    : [body.studentId];
  const studentIds = [
    ...new Set(
      (requestedStudentIds as unknown[]).map((id) => String(id ?? "")),
    ),
  ];
  relationship = RELATIONSHIPS.includes(String(body.relationship))
    ? String(body.relationship)
    : "Guardian";
  if (
    !EMAIL.test(email) ||
    email.length > 254 ||
    !fullName ||
    studentIds.length === 0 ||
    studentIds.length > 100 ||
    studentIds.some((studentId) => !UUID.test(studentId))
  )
    return json(
      {
        error:
          "Enter the parent's name, a valid email and select one or more students.",
      },
      400,
    );
  const { data: students, error: studentsError } = await admin
    .from("students")
    .select("id")
    .eq("school_id", schoolId)
    .eq("status", "active")
    .in("id", studentIds);
  if (studentsError)
    return json({ error: "Could not verify the selected students." }, 500);
  if (!students || students.length !== studentIds.length)
    return json(
      { error: "One or more selected students are unavailable." },
      404,
    );
  const { data: existingLinks, error: existingLinksError } = await admin
    .from("parent_student_links")
    .select("student_id")
    .eq("school_id", schoolId)
    .in("student_id", studentIds);
  if (existingLinksError)
    return json({ error: "Could not verify existing parent links." }, 500);
  if (existingLinks?.length)
    return json(
      {
        error:
          "One or more selected students are already linked to a parent. Only unlinked students can be added here.",
      },
      409,
    );

  // 3. Find or create the login.
  const { data: existing, error: existingError } = await admin
    .from("profiles")
    .select("id")
    .ilike("email", email)
    .maybeSingle();
  if (existingError)
    return json({ error: "Could not check the parent account." }, 500);
  let userId = existing?.id as string | undefined;
  let invited = false;

  if (userId) {
    // Never let this endpoint change the role of someone who is already an admin.
    const { data: privileged, error: privilegedError } = await admin
      .from("school_memberships")
      .select("id")
      .eq("user_id", userId)
      .in("role", ["owner", "admin"])
      .limit(1);
    if (privilegedError)
      return json({ error: "Could not verify the account role." }, 500);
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
  const { error: profileError } = await admin
    .from("profiles")
    .upsert({ id: userId, full_name: fullName, email }, { onConflict: "id" });
  if (profileError) return json({ error: "Could not save the account." }, 500);

  const { error: memberError } = await admin
    .from("school_memberships")
    .upsert(
      { school_id: schoolId, user_id: userId, role: "parent" },
      { onConflict: "school_id,user_id" },
    );
  if (memberError) return json({ error: "Could not assign the role." }, 500);

  const { error: linkError } = await admin
    .from("parent_student_links")
    .upsert(
      studentIds.map((studentId) => ({
        school_id: schoolId,
        parent_user_id: userId,
        student_id: studentId,
        relationship,
      })),
      { onConflict: "parent_user_id,student_id", ignoreDuplicates: true },
    );
  if (linkError)
    return json({ error: "Could not link the parent to the student." }, 500);

  const studentCount = studentIds.length;
  const linkedText = `${studentCount} student${studentCount === 1 ? "" : "s"}`;
  return json({
    ok: true,
    invited,
    message: invited
      ? `Invitation sent to ${email} and linked to ${linkedText}.`
      : `${email} already has an account; linked ${linkedText}. If the password is unknown, use “Forgot password?” on the parent login page.`,
  });
}
