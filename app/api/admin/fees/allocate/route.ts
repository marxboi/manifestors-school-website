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
    !hit(`fee-allocation:${auth.user.id}`, 20, 60_000).allowed ||
    !hit(`fee-allocation-ip:${getClientIp(request.headers)}`, 40, 60_000)
      .allowed
  ) {
    return json({ error: "Too many requests. Please try again later." }, 429);
  }

  // Validate request size and body.
  let body: Record<string, unknown>;

  try {
    if (Number(request.headers.get("content-length") ?? 0) > 4096) {
      return json({ error: "Request is too large." }, 413);
    }

    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  const paymentId = String(body.paymentId ?? "");
  const structureId = String(body.structureId ?? "");
  const reason = cleanText(body.reason, 500);

  if (!UUID.test(paymentId) || !UUID.test(structureId) || reason.length < 5) {
    return json(
      {
        error: "Provide a valid payment, fee structure and allocation reason.",
      },
      400,
    );
  }

  const admin = createAdminClient();

  if (!admin) {
    return json({ error: "Payment reconciliation is unavailable." }, 503);
  }

  // The database function independently validates the administrator,
  // school ownership, payment, student and fee structure.
  const { data, error } = await admin.rpc("allocate_historical_fee_payment", {
    p_payment_id: paymentId,
    p_structure_id: structureId,
    p_actor_id: auth.user.id,
    p_reason: reason,
  });

  if (error) {
    console.error("Historical payment allocation failed:", error);

    return json(
      {
        error: error.message || "Could not allocate this historical payment.",
      },
      400,
    );
  }

  return json({
    ok: true,
    result: data,
    message: "Historical payment successfully allocated.",
  });
}
