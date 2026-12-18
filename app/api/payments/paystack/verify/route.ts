import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  finalizeVerifiedPayment,
  verifyPaystackTransaction,
  isValidPaymentReference,
} from "@/lib/payments/paystack";

export const dynamic = "force-dynamic";

function json(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();

  if (!auth.user) {
    return json({ error: "Please sign in." }, 401);
  }

  const reference = new URL(request.url).searchParams.get("reference");

  if (!reference || !isValidPaymentReference(reference)) {
    return json({ error: "Invalid payment reference." }, 400);
  }

  const admin = createAdminClient();

  if (!admin) {
    return json({ error: "Payment service unavailable." }, 503);
  }

  const { data: attempt, error } = await admin
    .from("online_payment_attempts")
    .select("reference, parent_user_id, status")
    .eq("reference", reference)
    .maybeSingle();

  if (error || !attempt || attempt.parent_user_id !== auth.user.id) {
    return json({ error: "Payment not found." }, 404);
  }

  if (attempt.status === "success") {
    return json({
      success: true,
      reference,
      message: "Payment has already been confirmed.",
    });
  }

  try {
    const transaction = await verifyPaystackTransaction(reference);

    if (!transaction) {
      return json(
        {
          success: false,
          pending: true,
          reference,
          message: "Payment confirmation is still pending.",
        },
        202,
      );
    }

    await finalizeVerifiedPayment(reference, transaction);

    return json({
      success: true,
      reference,
      message: "Payment successfully verified.",
    });
  } catch (error) {
    console.error("Payment verification error:", error);

    return json(
      {
        success: false,
        pending: true,
        reference,
        message:
          "Payment verification is still being processed. Please check again shortly.",
      },
      202,
    );
  }
}
