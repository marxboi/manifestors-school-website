import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

import { hit } from "@/lib/rate-limit";
import { getClientIp, isSameOrigin } from "@/lib/request-security";
import { cleanText } from "@/lib/validation";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (body: object, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value &&
    value <= new Date().toISOString().slice(0, 10)
  );
}

export async function POST(request: Request) {
  if (!isSameOrigin(request.headers)) {
    return json({ error: "Request blocked." }, 403);
  }

  // Authenticate the administrator.
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();

  if (!auth.user) {
    return json({ error: "Please sign in again." }, 401);
  }

  // Resolve the administrator's school.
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

  // Rate limiting.
  if (
    !hit(`manual-fee-payment:${auth.user.id}`, 15, 60_000).allowed ||
    !hit(`manual-fee-payment-ip:${getClientIp(request.headers)}`, 30, 60_000)
      .allowed
  ) {
    return json({ error: "Too many requests. Please try again later." }, 429);
  }

  // Read and validate the request body.
  let body: Record<string, unknown>;

  try {
    const raw = await request.text();

    if (new TextEncoder().encode(raw).length > 4096) {
      return json({ error: "Request is too large." }, 413);
    }

    body = JSON.parse(raw) as Record<string, unknown>;

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json({ error: "Invalid request." }, 400);
    }
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  const studentId = String(body.studentId ?? "");
  const sessionId = String(body.sessionId ?? "");
  const structureId = String(body.structureId ?? "");
  const amountText = String(body.amount ?? "");
  const method = String(body.method ?? "");
  const paidOn = body.paidOn;
  const reference = cleanText(body.reference, 100);
  const note = cleanText(body.note, 300);

  if (
    !UUID.test(studentId) ||
    !UUID.test(sessionId) ||
    !UUID.test(structureId)
  ) {
    return json({ error: "Select a valid student, session and fee." }, 400);
  }

  if (!/^\d{1,9}(\.\d{1,2})?$/.test(amountText)) {
    return json({ error: "Enter a valid payment amount." }, 400);
  }

  const amount = Number(amountText);

  if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000_000) {
    return json({ error: "Payment amount is outside the allowed range." }, 400);
  }

  if (!["cash", "transfer", "pos", "other"].includes(method)) {
    return json({ error: "Select a valid payment method." }, 400);
  }

  if (!validDate(paidOn)) {
    return json({ error: "Select a valid payment date." }, 400);
  }

  const admin = createAdminClient();

  if (!admin) {
    return json({ error: "Payment recording is unavailable." }, 503);
  }

  // The database independently validates the school, fee, student,
  // administrator and outstanding balance.
  const { data, error } = await admin.rpc("record_manual_fee_payment", {
    p_student_id: studentId,
    p_session_id: sessionId,
    p_structure_id: structureId,
    p_amount: amount,
    p_method: method,
    p_paid_on: paidOn,
    p_reference: reference,
    p_note: note,
    p_actor_id: auth.user.id,
  });

  if (error) {
    console.error("Manual fee payment recording failed:", error);

    return json(
      { error: error.message || "Could not record this payment." },
      400,
    );
  }

  return json({
    ok: true,
    paymentId: data,
    message: "Payment successfully recorded.",
  });
}
