"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";

type Props = {
  paymentId: string;
};

export default function ReceiptDownloadButton({ paymentId }: Props) {
  const [loading, setLoading] = useState(false);

  async function downloadReceipt() {
    if (loading) return;

    setLoading(true);

    try {
      const response = await fetch(
        `/api/fees/receipts/${encodeURIComponent(paymentId)}`,
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        },
      );

      if (!response.ok) {
        const result = await response.json().catch(() => null);

        throw new Error(result?.error || "Could not download the receipt.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = `Manifestors-Receipt-${paymentId.slice(0, 8)}.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(url);
    } catch (error) {
      window.alert(
        error instanceof Error
          ? error.message
          : "Could not download the receipt.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={downloadReceipt}
      disabled={loading}
      title="Download payment receipt"
      aria-label="Download payment receipt"
      className="inline-flex items-center justify-center gap-2 rounded-lg border border-purple-200 px-3 py-2 text-sm font-medium text-purple-700 transition hover:bg-purple-50 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading ? (
        <Loader2 size={15} className="animate-spin" />
      ) : (
        <Download size={15} />
      )}

      {loading ? "Preparing..." : "Receipt"}
    </button>
  );
}
