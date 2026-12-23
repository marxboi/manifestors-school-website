import { NextResponse } from "next/server";
import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFImage,
} from "pdf-lib";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { hit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-security";

import { school } from "@/data/school";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const A4_PAGE_SIZE: [number, number] = [595.28, 841.89];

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

function wrapText(
  value: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const words = value.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let currentLine = "";

  for (const word of words) {
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      currentLine = candidate;
      continue;
    }

    if (currentLine) {
      lines.push(currentLine);
      currentLine = "";
    }

    let chunk = "";
    for (const character of Array.from(word)) {
      const nextChunk = chunk + character;
      if (chunk && font.widthOfTextAtSize(nextChunk, size) > maxWidth) {
        lines.push(chunk);
        chunk = character;
      } else {
        chunk = nextChunk;
      }
    }
    currentLine = chunk;
  }

  if (currentLine) lines.push(currentLine);
  return lines.length ? lines : ["-"];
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

    // Best-effort protection against excessive PDF generation.
    const userLimit = hit(`receipt-user:${auth.user.id}`, 10, 5 * 60_000);
    const ipLimit = hit(
      `receipt-ip:${getClientIp(_request.headers)}`,
      30,
      5 * 60_000,
    );

    if (!userLimit.allowed || !ipLimit.allowed) {
      return NextResponse.json(
        { error: "Too many receipt requests. Please try again later." },
        {
          status: 429,
          headers: {
            "Cache-Control": "no-store",
            "Retry-After": String(
              Math.max(userLimit.retryAfterSeconds, ipLimit.retryAfterSeconds),
            ),
          },
        },
      );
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

    let feeDescription = "General payment - not allocated to a specific fee";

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
    const page = pdf.addPage(A4_PAGE_SIZE);
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

    const width = page.getWidth();
    const height = page.getHeight();
    const margin = 44;
    const right = width - margin;
    const contentWidth = right - margin;
    const purple = rgb(0.28, 0.16, 0.48);
    const dark = rgb(0.16, 0.16, 0.2);
    const muted = rgb(0.42, 0.42, 0.46);
    const light = rgb(0.94, 0.93, 0.97);

    let crest: PDFImage | null = null;
    try {
      const crestPath = path.join(
        process.cwd(),
        "public",
        "images",
        "manifestors-crest.png",
      );
      crest = await pdf.embedPng(await readFile(crestPath));
    } catch (error) {
      console.error("Could not embed school crest:", error);
    }

    if (crest) {
      const watermarkScale = Math.min(260 / crest.width, 260 / crest.height);
      const watermarkWidth = crest.width * watermarkScale;
      const watermarkHeight = crest.height * watermarkScale;
      page.drawImage(crest, {
        x: (width - watermarkWidth) / 2,
        y: (height - watermarkHeight) / 2,
        width: watermarkWidth,
        height: watermarkHeight,
        opacity: 0.075,
      });

      const logoScale = Math.min(68 / crest.width, 68 / crest.height);
      const logoWidth = crest.width * logoScale;
      const logoHeight = crest.height * logoScale;
      page.drawImage(crest, {
        x: margin,
        y: height - margin - logoHeight,
        width: logoWidth,
        height: logoHeight,
      });
    }

    const drawTextBlock = (
      text: string,
      font: PDFFont,
      size: number,
      x: number,
      topY: number,
      maxWidth: number,
      lineHeight: number,
      color: ReturnType<typeof rgb>,
    ) => {
      const lines = wrapText(text, font, size, maxWidth);
      lines.forEach((line, index) => {
        page.drawText(line, {
          x,
          y: topY - index * lineHeight,
          size,
          font,
          color,
        });
      });
      return lines.length * lineHeight;
    };

    const headerTextX = margin + 86;
    const headerWidth = right - headerTextX;
    let headerY = height - 56;
    page.drawText(school.name.toUpperCase(), {
      x: headerTextX,
      y: headerY,
      size: 19,
      font: bold,
      color: purple,
    });

    headerY -= 20;
    page.drawText(school.motto.toUpperCase(), {
      x: headerTextX,
      y: headerY,
      size: 9,
      font: bold,
      color: muted,
    });

    headerY -= 15;
    headerY -=
      drawTextBlock(
        school.address,
        regular,
        8,
        headerTextX,
        headerY,
        headerWidth,
        10,
        muted,
      ) + 7;

    page.drawText("OFFICIAL PAYMENT RECEIPT", {
      x: headerTextX,
      y: headerY,
      size: 10,
      font: bold,
      color: dark,
    });

    headerY -= 17;
    page.drawLine({
      start: { x: margin, y: headerY },
      end: { x: right, y: headerY },
      thickness: 1.5,
      color: purple,
    });

    const receiptNumber = `MFS-RCT-${payment.id
      .replace(/-/g, "")
      .toUpperCase()}`;
    const labelWidth = 128;
    const valueX = margin + labelWidth + 16;
    const valueWidth = right - valueX;
    let y = headerY - 27;

    const drawSection = (title: string) => {
      page.drawText(title, {
        x: margin,
        y,
        size: 11,
        font: bold,
        color: purple,
      });
      y -= 19;
      page.drawLine({
        start: { x: margin, y: y + 5 },
        end: { x: right, y: y + 5 },
        thickness: 0.6,
        color: light,
      });
      y -= 11;
    };

    const drawRow = (label: string, value: string) => {
      const labelHeight = drawTextBlock(
        label,
        bold,
        9,
        margin,
        y,
        labelWidth,
        11,
        muted,
      );
      const valueHeight = drawTextBlock(
        value || "Not available",
        regular,
        9,
        valueX,
        y,
        valueWidth,
        11,
        dark,
      );
      y -= Math.max(labelHeight, valueHeight) + 8;
    };

    drawSection("RECEIPT DETAILS");
    drawRow("Receipt number", receiptNumber);
    drawRow("Payment date", formatDate(payment.paid_on));
    drawRow("Academic session", session.name);
    drawRow("Payment method", String(payment.method).toUpperCase());
    drawRow("Payment reference", payment.reference || "Not provided");

    y -= 12;
    drawSection("STUDENT INFORMATION");
    drawRow("Student name", `${student.first_name} ${student.last_name}`);
    drawRow("Admission number", student.admission_number || "Not available");
    drawRow("Class", className);

    y -= 12;
    drawSection("PAYMENT & CURRENT FEE SUMMARY");
    drawRow("Description", feeDescription);
    if (
      initialFeeAmount !== null &&
      totalPaidToDate !== null &&
      outstandingBalance !== null
    ) {
      drawRow("Current fee amount", formatAmount(initialFeeAmount));
      drawRow("Total paid to date", formatAmount(totalPaidToDate));
      drawRow("Current outstanding balance", formatAmount(outstandingBalance));
    } else {
      drawRow("Fee allocation", "Not allocated");
    }

    y -= 4;
    const amountBoxHeight = 56;
    const amountBoxY = y - amountBoxHeight + 7;
    page.drawRectangle({
      x: margin,
      y: amountBoxY,
      width: contentWidth,
      height: amountBoxHeight,
      color: light,
    });
    page.drawText("AMOUNT RECEIVED", {
      x: margin + 15,
      y: y - 12,
      size: 9,
      font: bold,
      color: muted,
    });
    page.drawText(formatAmount(Number(payment.amount)), {
      x: margin + 15,
      y: y - 36,
      size: 18,
      font: bold,
      color: purple,
    });
    y = amountBoxY - 17;

    page.drawText("PAYMENT STATUS: RECORDED", {
      x: margin,
      y,
      size: 10,
      font: bold,
      color: purple,
    });
    y -= 18;
    y -=
      drawTextBlock(
        "This receipt confirms that the payment shown above has been recorded in Manifestors School's payment records.",
        regular,
        8,
        margin,
        y,
        contentWidth,
        10,
        muted,
      ) + 12;

    drawSection("ADMINISTRATOR VALIDATION");
    const stampWidth = 145;
    const stampHeight = 58;
    const stampX = right - stampWidth;
    const stampY = y - stampHeight + 7;
    page.drawRectangle({
      x: stampX,
      y: stampY,
      width: stampWidth,
      height: stampHeight,
      borderColor: muted,
      borderWidth: 0.8,
    });
    page.drawText("OFFICIAL STAMP", {
      x: stampX + 38,
      y: stampY + stampHeight / 2 - 3,
      size: 8,
      font: bold,
      color: muted,
    });

    const signatureLineY = y - 36;
    page.drawLine({
      start: { x: margin, y: signatureLineY },
      end: { x: margin + 250, y: signatureLineY },
      thickness: 0.8,
      color: muted,
    });
    page.drawText("Administrator signature", {
      x: margin,
      y: signatureLineY - 14,
      size: 8,
      font: regular,
      color: muted,
    });

    page.drawLine({
      start: { x: margin, y: 49 },
      end: { x: right, y: 49 },
      thickness: 0.7,
      color: light,
    });
    page.drawText("MANIFESTORS SCHOOL  |  OFFICIAL PAYMENT RECEIPT", {
      x: margin,
      y: 33,
      size: 8,
      font: bold,
      color: purple,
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
