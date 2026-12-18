"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

function PaymentCallbackContent() {
  const params = useSearchParams();
  const reference = params.get("reference");

  const [status, setStatus] = useState("checking");
  const [message, setMessage] = useState("Verifying your payment...");

  useEffect(() => {
    if (!reference) {
      setStatus("failed");
      setMessage("Payment reference is missing.");
      return;
    }

    const paymentReference = reference;
    let active = true;

    async function verify() {
      try {
        const response = await fetch(
          `/api/payments/paystack/verify?reference=${encodeURIComponent(paymentReference)}`,
          { cache: "no-store" },
        );

        const data = await response.json();

        if (!active) return;

        if (data.success) {
          setStatus("success");
          setMessage("Your payment has been confirmed successfully.");
        } else if (response.status === 202 || response.status === 400) {
          setStatus("pending");
          setMessage(
            "Your payment is awaiting confirmation. Please check your payment history shortly.",
          );
        } else {
          setStatus("failed");
          setMessage(data.error || "Payment verification failed.");
        }
      } catch {
        if (!active) return;

        setStatus("pending");
        setMessage(
          "We could not confirm your payment yet. Please check your payment history later.",
        );
      }
    }

    void verify();

    return () => {
      active = false;
    };
  }, [reference]);

  return (
    <main
      style={{
        maxWidth: 520,
        margin: "80px auto",
        padding: 24,
        textAlign: "center",
      }}
    >
      <h1>
        {status === "success"
          ? "Payment successful"
          : status === "checking"
            ? "Verifying payment"
            : status === "pending"
              ? "Payment pending"
              : "Payment not confirmed"}
      </h1>

      <p style={{ margin: "20px 0" }} role="status">
        {message}
      </p>

      {reference && (
        <p>
          <strong>Reference:</strong> {reference}
        </p>
      )}

      <Link href="/portal">Return to parent portal</Link>
    </main>
  );
}

export default function PaymentCallbackPage() {
  return (
    <Suspense fallback={<p>Loading payment confirmation...</p>}>
      <PaymentCallbackContent />
    </Suspense>
  );
}
