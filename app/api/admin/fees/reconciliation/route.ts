import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

import { hit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-security";

export const dynamic = "force-dynamic";

const json = (body: object, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });

export async function GET(request: Request) {
  // 1. Authenticate the administrator.
  const supabase = await createClient();

  const { data: auth } = await supabase.auth.getUser();

  if (!auth.user) {
    return json({ error: "Please sign in again." }, 401);
  }

  // 2. Verify owner/admin membership.
  const { data: memberships, error: membershipError } = await supabase
    .from("school_memberships")
    .select("school_id, role")
    .eq("user_id", auth.user.id)
    .in("role", ["owner", "admin"]);

  if (membershipError) {
    return json({ error: "Could not verify administrator access." }, 500);
  }

  if (!memberships || memberships.length !== 1) {
    return json({ error: "Not allowed." }, 403);
  }

  const schoolId = memberships[0].school_id;

  // 3. Rate limit.
  if (
    !hit(`fee-reconciliation:${auth.user.id}`, 30, 60_000).allowed ||
    !hit(`fee-reconciliation-ip:${getClientIp(request.headers)}`, 60, 60_000)
      .allowed
  ) {
    return json({ error: "Too many requests. Try again shortly." }, 429);
  }

  const admin = createAdminClient();

  if (!admin) {
    return json({ error: "Payment reconciliation is unavailable." }, 503);
  }

  // 4. Retrieve unallocated manual payments.
  const { data: payments, error: paymentError } = await admin
    .from("fee_payments")
    .select(
      `
      id,
      school_id,
      student_id,
      session_id,
      structure_id,
      amount,
      method,
      reference,
      note,
      paid_on,
      created_at
    `,
    )
    .eq("school_id", schoolId)
    .is("structure_id", null)
    .in("method", ["cash", "transfer", "pos", "other"])
    .order("created_at", { ascending: false })
    .limit(200);

  if (paymentError) {
    console.error("Reconciliation payment lookup failed:", paymentError);

    return json({ error: "Could not load unallocated payments." }, 500);
  }

  if (!payments?.length) {
    return json({
      payments: [],
      students: [],
      feeStructures: [],
    });
  }

  const studentIds = [
    ...new Set(payments.map((payment) => payment.student_id)),
  ];

  const sessionIds = [
    ...new Set(payments.map((payment) => payment.session_id)),
  ];

  // 5. Retrieve associated students.
  const { data: students, error: studentError } = await admin
    .from("students")
    .select("id, first_name, last_name, admission_number, class_id")
    .eq("school_id", schoolId)
    .in("id", studentIds);

  if (studentError) {
    console.error("Reconciliation student lookup failed:", studentError);

    return json({ error: "Could not load student records." }, 500);
  }

  // 6. Retrieve relevant academic sessions.
  const { data: sessions, error: sessionError } = await admin
    .from("academic_sessions")
    .select("id, name")
    .eq("school_id", schoolId)
    .in("id", sessionIds);

  if (sessionError) {
    console.error("Reconciliation session lookup failed:", sessionError);

    return json({ error: "Could not load academic sessions." }, 500);
  }

  // 7. Retrieve fee structures belonging to those sessions.
  const { data: feeStructures, error: structureError } = await admin
    .from("fee_structures")
    .select(
      `
      id,
      school_id,
      session_id,
      term_id,
      class_id,
      name,
      amount
    `,
    )
    .eq("school_id", schoolId)
    .in("session_id", sessionIds)
    .order("name", { ascending: true });

  if (structureError) {
    console.error(
      "Reconciliation fee structure lookup failed:",
      structureError,
    );

    return json({ error: "Could not load fee structures." }, 500);
  }

  return json({
    payments: payments ?? [],
    students: students ?? [],
    sessions: sessions ?? [],
    feeStructures: feeStructures ?? [],
  });
}
