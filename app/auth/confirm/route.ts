import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const TYPES: EmailOtpType[] = ["invite", "recovery", "email", "magiclink"];
const NEXT_ALLOWED = ["/set-password", "/portal", "/admin"]; // never redirect anywhere else

// Target of the links in invitation and password-reset emails.
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash") ?? "";
  const type = searchParams.get("type") as EmailOtpType | null;
  const nextParam = searchParams.get("next") ?? "/set-password";
  const next = NEXT_ALLOWED.includes(nextParam) ? nextParam : "/set-password";

  const fail = () =>
    NextResponse.redirect(
      new URL("/portal/login?error=link-expired", request.url),
    );
  if (!tokenHash || tokenHash.length > 200 || !type || !TYPES.includes(type))
    return fail();

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    type,
    token_hash: tokenHash,
  });
  if (error) return fail();
  return NextResponse.redirect(new URL(next, request.url));
}
