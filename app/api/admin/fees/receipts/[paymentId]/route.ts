import { NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function errorResponse(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

function formatAmount(amount: number) {
  return `NGN ${amount.toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-NG", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ paymentId: string }> },
) {
  try {
    const { paymentId } = await params;

    if (!UUID.test(paymentId)) {
      return errorResponse("Invalid payment reference.", 400);
    }

    // Authenticate the current user.
    const supabase = await createClient();
    const { data: auth, error: authError } = await supabase.auth.getUser();

    if (authError || !auth.user) {
      return errorResponse("Please sign in again.", 401);
    }

    // Fetch the payment using the user's authenticated Supabase session.
    // RLS determines whether this user can access this payment.
    const { data: payment, error: paymentError } = await supabase
      .from("fee_payments")
      .select(
        "id, school_id, student_id, session_id, structure_id, amount, method, reference, paid_on",
      )
      .eq("id", paymentId)
      .maybeSingle();

    if (paymentError) {
      console.error("Receipt payment lookup failed:", paymentError);
      return errorResponse("Could not retrieve this payment.", 500);
    }

    if (!payment) {
      return errorResponse("Payment not found or access denied.", 404);
    }

    // Confirm that the signed-in user is either an administrator
    // of this school or can access the payment through parent RLS.
    const { data: memberships, error: membershipError } = await supabase
      .from("school_memberships")
      .select("school_id, role")
      .eq("user_id", auth.user.id)
      .eq("school_id", payment.school_id)
      .in("role", ["owner", "admin"]);

    if (membershipError) {
      return errorResponse("Could not verify account permissions.", 500);
    }

    const isSchoolAdmin = Boolean(memberships?.length);

    // For non-admin users, the successful payment query above must
    // have been permitted by the parent payment RLS policy.
    if (!isSchoolAdmin) {
      // Do not reveal whether another student's payment exists.
      // The authenticated payment query is the authorization check.
    }

    // Fetch the student record through the authenticated session.
    const { data: student, error: studentError } = await supabase
      .from("students")
      .select("first_name, last_name, admission_number, class_id")
      .eq("id", payment.student_id)
      .eq("school_id", payment.school_id)
      .maybeSingle();

    if (studentError || !student) {
      console.error("Receipt student lookup failed:", studentError);
      return errorResponse("Student information is unavailable.", 500);
    }

    const { data: session, error: sessionError } = await supabase
      .from("academic_sessions")
      .select("name")
      .eq("id", payment.session_id)
      .eq("school_id", payment.school_id)
      .maybeSingle();

    if (sessionError || !session) {
      console.error("Receipt session lookup failed:", sessionError);
      return errorResponse("Academic session information is unavailable.", 500);
    }

    let feeDescription = "General payment — not allocated to a specific fee";

    let initialFeeAmount: number | null = null;
    let totalPaidToDate: number | null = null;
    let outstandingBalance: number | null = null;

    if (payment.structure_id) {
      const { data: fee, error: feeError } = await supabase
        .from("fee_structures")
        .select("name, amount")
        .eq("id", payment.structure_id)
        .eq("school_id", payment.school_id)
        .maybeSingle();

      if (feeError || !fee) {
        return errorResponse("Fee information is unavailable.", 500);
      }

      feeDescription = fee.name;
      initialFeeAmount = Number(fee.amount);

      // Calculate all payments recorded against this exact fee.
      const { data: feePayments, error: paymentsError } = await supabase
        .from("fee_payments")
        .select("amount")
        .eq("school_id", payment.school_id)
        .eq("student_id", payment.student_id)
        .eq("session_id", payment.session_id)
        .eq("structure_id", payment.structure_id);

      if (paymentsError || !feePayments) {
        return errorResponse("Could not calculate the fee balance.", 500);
      }

      totalPaidToDate = feePayments.reduce(
        (total, item) => total + Number(item.amount),
        0,
      );

      outstandingBalance = Math.max(0, initialFeeAmount - totalPaidToDate);
    }

    let className = "Not available";

    if (student.class_id) {
      const { data: schoolClass } = await supabase
        .from("classes")
        .select("name")
        .eq("id", student.class_id)
        .eq("school_id", payment.school_id)
        .maybeSingle();

      if (schoolClass?.name) {
        className = schoolClass.name;
      }
    }

    const pdf = await PDFDocument.create();

    const page = pdf.addPage([595.28, 841.89]);
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

    const width = page.getWidth();
    const height = page.getHeight();

    const purple = rgb(0.28, 0.16, 0.48);
    const dark = rgb(0.16, 0.16, 0.2);
    const muted = rgb(0.42, 0.42, 0.46);
    const light = rgb(0.94, 0.93, 0.97);

    // School crest.
    try {
      const crestPath = path.join(
        process.cwd(),
        "public",
        "images",
        "manifestors-crest.png",
      );

      const crestBytes = await readFile(crestPath);
      const crest = await pdf.embedPng(crestBytes);

      const crestSize = crest.scale(0.22);

      page.drawImage(crest, {
        x: 48,
        y: height - 125,
        width: Math.min(crestSize.width, 85),
        height: Math.min(crestSize.height, 85),
      });
    } catch (error) {
      console.error("Could not embed school crest:", error);
    }

    // School heading.
    page.drawText("MANIFESTORS SCHOOL", {
      x: 150,
      y: height - 65,
      size: 21,
      font: bold,
      color: purple,
    });

    page.drawText("TOTAL EXCELLENCE", {
      x: 150,
      y: height - 88,
      size: 10,
      font: bold,
      color: muted,
    });

    page.drawText("OFFICIAL PAYMENT RECEIPT", {
      x: 150,
      y: height - 110,
      size: 11,
      font: bold,
      color: dark,
    });

    page.drawLine({
      start: { x: 48, y: height - 145 },
      end: { x: width - 48, y: height - 145 },
      thickness: 2,
      color: purple,
    });

    const receiptNumber = `MFS-RCT-${payment.id
      .replace(/-/g, "")
      .toUpperCase()}`;

    let y = height - 190;

    page.drawText("RECEIPT DETAILS", {
      x: 48,
      y,
      size: 13,
      font: bold,
      color: purple,
    });

    y -= 35;

    const drawRow = (label: string, value: string) => {
      page.drawText(label, {
        x: 48,
        y,
        size: 10,
        font: bold,
        color: muted,
      });

      page.drawText(value || "Not available", {
        x: 210,
        y,
        size: 10,
        font: regular,
        color: dark,
      });

      y -= 29;
    };

    drawRow("Receipt number", receiptNumber);
    drawRow("Payment date", formatDate(payment.paid_on));
    drawRow("Academic session", session.name);
    drawRow("Payment method", String(payment.method).toUpperCase());

    drawRow("Payment reference", payment.reference || "Not provided");

    y -= 15;

    page.drawLine({
      start: { x: 48, y },
      end: { x: width - 48, y },
      thickness: 1,
      color: light,
    });

    y -= 40;

    page.drawText("STUDENT INFORMATION", {
      x: 48,
      y,
      size: 13,
      font: bold,
      color: purple,
    });

    y -= 35;

    drawRow("Student name", `${student.first_name} ${student.last_name}`);

    drawRow("Admission number", student.admission_number || "Not available");
    drawRow("Class", className);

    y -= 15;

    page.drawLine({
      start: { x: 48, y },
      end: { x: width - 48, y },
      thickness: 1,
      color: light,
    });

    y -= 40;

    page.drawText("PAYMENT SUMMARY", {
      x: 48,
      y,
      size: 13,
      font: bold,
      color: purple,
    });

    y -= 35;

    drawRow("Description", feeDescription);
    if (
      initialFeeAmount !== null &&
      totalPaidToDate !== null &&
      outstandingBalance !== null
    ) {
      drawRow("Initial fee amount", formatAmount(initialFeeAmount));
      drawRow("Total paid to date", formatAmount(totalPaidToDate));
      drawRow("Outstanding balance", formatAmount(outstandingBalance));
    } else {
      drawRow("Fee allocation", "Not allocated");
    }

    // Highlight the actual recorded amount.
    page.drawRectangle({
      x: 48,
      y: y - 27,
      width: width - 96,
      height: 58,
      color: light,
    });

    page.drawText("AMOUNT RECEIVED", {
      x: 65,
      y: y - 5,
      size: 10,
      font: bold,
      color: muted,
    });

    page.drawText(formatAmount(Number(payment.amount)), {
      x: 65,
      y: y - 22,
      size: 18,
      font: bold,
      color: purple,
    });

    y -= 95;

    page.drawText("PAYMENT STATUS: RECORDED", {
      x: 48,
      y,
      size: 11,
      font: bold,
      color: purple,
    });

    y -= 28;

    page.drawText(
      "This receipt confirms that the payment shown above has been recorded",
      {
        x: 48,
        y,
        size: 9,
        font: regular,
        color: muted,
      },
    );

    y -= 15;

    page.drawText("in the Manifestors School payment records.", {
      x: 48,
      y,
      size: 9,
      font: regular,
      color: muted,
    });

    // Footer.
    page.drawLine({
      start: { x: 48, y: 75 },
      end: { x: width - 48, y: 75 },
      thickness: 1,
      color: light,
    });

    page.drawText("MANIFESTORS SCHOOL", {
      x: 48,
      y: 55,
      size: 9,
      font: bold,
      color: purple,
    });

    page.drawText("Computer-generated receipt. No signature required.", {
      x: 48,
      y: 39,
      size: 8,
      font: regular,
      color: muted,
    });

    const pdfBytes = await pdf.save();

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${receiptNumber}.pdf"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Payment receipt generation failed:", error);

    return errorResponse("Could not generate this receipt.", 500);
  }
}
