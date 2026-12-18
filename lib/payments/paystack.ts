import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

const PAYSTACK_API = "https://api.paystack.co";

export type PaystackTransaction = {
  id: number;
  status: string;
  reference: string;
  amount: number;
  currency: string;
};

export const isValidPaymentReference = (reference: string) =>
  /^MFS-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    reference,
  );

export async function verifyPaystackTransaction(
  reference: string,
): Promise<PaystackTransaction | null> {
  const secret = process.env.PAYSTACK_SECRET_KEY;

  if (!secret) {
    throw new Error("Paystack is not configured.");
  }

  if (!isValidPaymentReference(reference)) {
    return null;
  }

  const response = await fetch(
    `${PAYSTACK_API}/transaction/verify/${encodeURIComponent(reference)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${secret}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    },
  );

  if (!response.ok) {
    return null;
  }

  const result = await response.json().catch(() => null);

  if (!result?.status || !result?.data) {
    return null;
  }

  return result.data as PaystackTransaction;
}

export async function finalizeVerifiedPayment(
  reference: string,
  transaction: PaystackTransaction,
): Promise<boolean> {
  if (!isValidPaymentReference(reference)) {
    throw new Error("Invalid payment reference.");
  }

  const admin = createAdminClient();

  if (!admin) {
    throw new Error("Payment database service is unavailable.");
  }

  const { data: attempt, error } = await admin
    .from("online_payment_attempts")
    .select("id, amount_kobo, currency, status")
    .eq("reference", reference)
    .maybeSingle();

  if (error || !attempt) {
    throw new Error("Payment reference was not found.");
  }

  if (
    transaction.status !== "success" ||
    transaction.reference !== reference ||
    transaction.amount !== Number(attempt.amount_kobo) ||
    transaction.currency !== attempt.currency ||
    !Number.isSafeInteger(transaction.id) ||
    transaction.id <= 0
  ) {
    throw new Error("Payment verification details do not match.");
  }

  if (attempt.status === "success") {
    return true;
  }

  if (!["pending", "expired", "failed"].includes(attempt.status)) {
    throw new Error("This payment cannot be reconciled automatically.");
  }

  const { error: finalizeError } = await admin.rpc(
    "finalize_online_fee_payment",
    {
      p_reference: reference,
      p_transaction_id: String(transaction.id),
    },
  );

  if (finalizeError) {
    console.error("Payment finalization failed:", finalizeError);

    throw new Error(
      "Could not record the verified payment. Administrator reconciliation is required.",
    );
  }

  return true;
}
