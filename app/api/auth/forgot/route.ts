import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { hit } from "@/lib/rate-limit";
import { getClientIp, isSameOrigin } from "@/lib/request-security";
import { validateLogin } from "@/lib/validation";

export const dynamic = "force-dynamic";

// Always answers the same way so the form can't be used to discover which emails have accounts.
export async function POST(request: Request) {
  if (!isSameOrigin(request.headers)) {
    return NextResponse.json({ error: "Request blocked." }, { status: 403 });
  }
  const ip = getClientIp(request.headers);
  if (!hit(`forgot:ip:${ip}`, 5, 60 * 60_000).allowed) {
    return NextResponse.json(
      { error: "Too many requests. Try again later." },
      { status: 429 },
    );
  }
  let email = "";
  try {
    const body = (await request.json()) as { email?: unknown };
    const parsed = validateLogin({ email: body.email, password: "x" });
    if (parsed.ok) email = parsed.value.email;
  } catch {
    /* fall through to the generic answer */
  }
  if (email && hit(`forgot:acct:${email}`, 3, 60 * 60_000).allowed) {
    const supabase = await createClient();
    await supabase.auth.resetPasswordForEmail(email).catch(() => undefined);
  }
  return NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
