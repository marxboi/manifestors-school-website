import { NextResponse } from "next/server";
import { randomUUID } from "crypto";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { appliesToCurrentTerm } from "@/lib/academic-terms";
import { getSiteUrl } from "@/lib/env";
import { hit } from "@/lib/rate-limit";
import { getClientIp, isSameOrigin } from "@/lib/request-security";

export const dynamic = "force-dynamic";

const json = (body: object, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });

function parseAmount(value: unknown): number | null {
  const input = String(value ?? "").trim();

  if (!/^\d{1,9}(\.\d{1,2})?$/.test(input)) {
    return null;
  }

  const [whole, decimal = ""] = input.split(".");
  const kobo = Number(whole) * 100 + Number(decimal.padEnd(2, "0"));

  if (!Number.isSafeInteger(kobo) || kobo <= 0) {
    return null;
  }

  return kobo;
}

function toKobo(value: number | string): number {
  return Math.round(Number(value) * 100);
}

const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export async function POST(request: Request) {
  if (!isSameOrigin(request.headers)) {
    return json({ error: "Request blocked." }, 403);
  }

  const supabase = await createClient();

  const { data: auth } = await supabase.auth.getUser();

  if (!auth.user || !auth.user.email) {
    return json({ error: "Please sign in again." }, 401);
  }

  if (!process.env.PAYSTACK_SECRET_KEY) {
    return json({ error: "Online payments are not configured yet." }, 503);
  }

  const siteUrl = getSiteUrl();

  if (!siteUrl) {
    return json(
      { error: "The website URL is not configured on the server." },
      503,
    );
  }

  if (
    !hit(`payment:${auth.user.id}`, 5, 60_000).allowed ||
    !hit(`payment-ip:${getClientIp(request.headers)}`, 15, 60_000).allowed
  ) {
    return json(
      { error: "Too many payment attempts. Please wait and try again." },
      429,
    );
  }

  let body: {
    studentId?: unknown;
    structureId?: unknown;
    amount?: unknown;
  };

  try {
    const rawBody = await request.text();

    if (Buffer.byteLength(rawBody, "utf8") > 2048) {
      return json({ error: "Request too large." }, 413);
    }

    body = JSON.parse(rawBody);
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  const studentId = String(body.studentId ?? "");
  const structureId = String(body.structureId ?? "");
  const amountKobo = parseAmount(body.amount);

  if (!isUuid(studentId) || !isUuid(structureId) || amountKobo === null) {
    return json(
      { error: "Invalid student, fee selection or payment amount." },
      400,
    );
  }

  const admin = createAdminClient();

  if (!admin) {
    return json({ error: "Payment service unavailable." }, 503);
  }

  // Verify the authenticated parent's school membership.
  const { data: memberships, error: membershipError } = await supabase
    .from("school_memberships")
    .select("school_id")
    .eq("user_id", auth.user.id)
    .eq("role", "parent");

  if (membershipError || memberships?.length !== 1) {
    return json({ error: "Parent account could not be verified." }, 403);
  }

  const schoolId = memberships[0].school_id;

  // Verify that this parent is linked to the requested student.
  const { data: link, error: linkError } = await supabase
    .from("parent_student_links")
    .select("student_id")
    .eq("parent_user_id", auth.user.id)
    .eq("school_id", schoolId)
    .eq("student_id", studentId)
    .maybeSingle();

  if (linkError || !link) {
    return json({ error: "You cannot make payments for this student." }, 403);
  }

  const { data: student, error: studentError } = await supabase
    .from("students")
    .select("id, class_id, status")
    .eq("id", studentId)
    .eq("school_id", schoolId)
    .maybeSingle();

  if (studentError || !student || student.status !== "active") {
    return json({ error: "Student record is unavailable." }, 404);
  }

  // Confirm the school's current academic session.
  const { data: session, error: sessionError } = await supabase
    .from("academic_sessions")
    .select("id, name")
    .eq("school_id", schoolId)
    .eq("is_current", true)
    .maybeSingle();

  if (sessionError || !session) {
    return json(
      { error: "The school has not set a current academic session." },
      400,
    );
  }

  const { data: currentTerm, error: termError } = await admin
    .from("terms")
    .select("id")
    .eq("school_id", schoolId)
    .eq("session_id", session.id)
    .eq("is_current", true)
    .maybeSingle();

  if (termError) {
    return json({ error: "Could not verify the current academic term." }, 500);
  }

  // Retrieve the selected fee using the trusted server-side client.
  const { data: fee, error: feeError } = await admin
    .from("fee_structures")
    .select("id, school_id, session_id, class_id, term_id, amount, name")
    .eq("id", structureId)
    .eq("school_id", schoolId)
    .eq("session_id", session.id)
    .maybeSingle();

  if (feeError || !fee) {
    return json({ error: "The selected fee could not be found." }, 404);
  }

  if (!appliesToCurrentTerm(fee.term_id, currentTerm?.id ?? null)) {
    return json(
      { error: "This fee is not assigned to the current academic term." },
      403,
    );
  }

  // Ensure the selected fee applies to this student's class.
  if (fee.class_id !== null && fee.class_id !== student.class_id) {
    return json(
      { error: "This fee does not apply to the selected student." },
      403,
    );
  }

  // Only payments allocated to this exact fee reduce its balance.
  const { data: payments, error: paymentsError } = await admin
    .from("fee_payments")
    .select("amount")
    .eq("school_id", schoolId)
    .eq("student_id", studentId)
    .eq("session_id", session.id)
    .eq("structure_id", structureId);

  if (paymentsError) {
    return json(
      { error: "Could not calculate the selected fee balance." },
      500,
    );
  }

  const feeTotalKobo = toKobo(fee.amount);

  const paidKobo = (payments ?? []).reduce(
    (total, payment) => total + toKobo(payment.amount),
    0,
  );

  const outstandingKobo = Math.max(0, feeTotalKobo - paidKobo);

  if (outstandingKobo <= 0) {
    return json({ error: "This fee has already been fully paid." }, 400);
  }

  if (amountKobo > outstandingKobo) {
    return json(
      {
        error: "Payment exceeds the outstanding balance for this fee.",
        outstandingKobo,
      },
      400,
    );
  }

  const now = new Date();
  const nowIso = now.toISOString();

  const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();

  // Expire old pending attempts for this exact fee.
  const { error: expireError } = await admin
    .from("online_payment_attempts")
    .update({
      status: "expired",
      updated_at: nowIso,
    })
    .eq("student_id", studentId)
    .eq("structure_id", structureId)
    .eq("status", "pending")
    .or(`expires_at.lt.${nowIso},expires_at.is.null`);

  if (expireError) {
    return json({ error: "Could not prepare the payment." }, 500);
  }

  // Prevent multiple simultaneous checkouts for the same fee.
  const { data: pending, error: pendingError } = await admin
    .from("online_payment_attempts")
    .select("id")
    .eq("student_id", studentId)
    .eq("structure_id", structureId)
    .eq("status", "pending")
    .limit(1)
    .maybeSingle();

  if (pendingError) {
    return json({ error: "Could not check existing payments." }, 500);
  }

  if (pending) {
    return json(
      {
        error:
          "A payment for this fee is already awaiting confirmation. Please complete it or wait for it to expire.",
      },
      409,
    );
  }

  const reference = `MFS-${randomUUID()}`;

  // Create the payment attempt before contacting Paystack.
  const { error: insertError } = await admin
    .from("online_payment_attempts")
    .insert({
      school_id: schoolId,
      student_id: studentId,
      session_id: session.id,
      structure_id: structureId,
      parent_user_id: auth.user.id,
      reference,
      amount_kobo: amountKobo,
      currency: "NGN",
      status: "pending",
      expires_at: expiresAt,
    });

  if (insertError) {
    return json(
      {
        error:
          "Could not create the payment request. Another payment may already be processing.",
      },
      409,
    );
  }

  const callbackUrl = `${siteUrl}/portal/payment/callback`;

  let gatewayResponse: Response;

  try {
    gatewayResponse = await fetch(
      "https://api.paystack.co/transaction/initialize",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: auth.user.email,
          amount: amountKobo,
          currency: "NGN",
          reference,
          callback_url: callbackUrl,
          metadata: {
            school_id: schoolId,
            student_id: studentId,
            session_id: session.id,
            structure_id: structureId,
          },
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      },
    );
  } catch {
    // Keep the attempt pending. A network timeout can happen after
    // Paystack receives the request, so marking it failed could be unsafe.
    return json(
      {
        error:
          "We could not confirm the checkout response. Please wait before trying again or contact the school office.",
        reference,
      },
      502,
    );
  }

  const result = await gatewayResponse.json().catch(() => null);

  if (
    !gatewayResponse.ok ||
    !result?.status ||
    !result?.data?.authorization_url
  ) {
    await admin
      .from("online_payment_attempts")
      .update({
        status: "failed",
        updated_at: new Date().toISOString(),
      })
      .eq("reference", reference)
      .eq("status", "pending");

    return json(
      { error: "The payment gateway could not initialize this payment." },
      502,
    );
  }

  const { error: updateError } = await admin
    .from("online_payment_attempts")
    .update({
      authorization_url: result.data.authorization_url,
      updated_at: new Date().toISOString(),
    })
    .eq("reference", reference);

  if (updateError) {
    // The Paystack transaction may already exist. Do not create another one.
    return json(
      {
        error:
          "Checkout was created but could not be saved. Contact the school office before trying again.",
        reference,
      },
      502,
    );
  }

  return json({
    authorizationUrl: result.data.authorization_url,
    reference,
  });
}
