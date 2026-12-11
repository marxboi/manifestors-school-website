import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { hit, reset } from "@/lib/rate-limit";
import { getClientIp, isSameOrigin } from "@/lib/request-security";
import { validateLogin } from "@/lib/validation";

export const dynamic = "force-dynamic";

const INVALID_CREDENTIALS = "Invalid email or password.";
const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!isSameOrigin(request.headers)) {
    return NextResponse.json(
      { error: "Request blocked." },
      { status: 403, headers: NO_STORE },
    );
  }

  const ip = getClientIp(request.headers);

  // Layer 1: broad limit per IP stops password spraying across many accounts.
  const ipLimit = hit(`login:ip:${ip}`, 20, 15 * 60_000);
  if (!ipLimit.allowed) return tooMany(ipLimit.retryAfterSeconds);

  let body: unknown;
  try {
    if (Number(request.headers.get("content-length") ?? 0) > 4096)
      throw new Error("too large");
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request." },
      { status: 400, headers: NO_STORE },
    );
  }

  const parsed = validateLogin(
    typeof body === "object" && body !== null
      ? (body as { email?: unknown; password?: unknown })
      : {},
  );
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error },
      { status: 400, headers: NO_STORE },
    );
  }
  const { email, password } = parsed.value;
  const audience =
    typeof body === "object" && body !== null
      ? (body as { audience?: unknown }).audience
      : undefined;
  if (audience !== "admin" && audience !== "parent") {
    return NextResponse.json(
      { error: "Invalid sign-in request." },
      { status: 400, headers: NO_STORE },
    );
  }
  const allowedRoles = audience === "parent" ? ["parent"] : ["owner", "admin"];

  // Layer 2: tight limit per IP + account stops brute force on one account.
  const accountKey = `login:acct:${ip}:${email}`;
  const accountLimit = hit(accountKey, 5, 15 * 60_000);
  if (!accountLimit.allowed) return tooMany(accountLimit.retryAfterSeconds);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  // The same message for every failure prevents account enumeration.
  if (error || !data.user) {
    return NextResponse.json(
      { error: INVALID_CREDENTIALS },
      { status: 401, headers: NO_STORE },
    );
  }

  // Each portal admits only its own roles. Anyone else is signed straight back out.
  const { data: memberships, error: membershipError } = await supabase
    .from("school_memberships")
    .select("role")
    .eq("user_id", data.user.id)
    .in("role", allowedRoles);

  if (membershipError) {
    console.error("Login role lookup failed:", membershipError.code);
    await supabase.auth.signOut();
    return NextResponse.json(
      { error: "Could not verify portal access. Please try again." },
      { status: 503, headers: NO_STORE },
    );
  }

  if (!memberships || memberships.length === 0) {
    await supabase.auth.signOut();
    return NextResponse.json(
      {
        error:
          audience === "parent"
            ? "This account does not have parent portal access yet. Ask the school to invite this email and link your child."
            : INVALID_CREDENTIALS,
      },
      { status: 403, headers: NO_STORE },
    );
  }

  reset(accountKey);
  return NextResponse.json({ ok: true }, { status: 200, headers: NO_STORE });
}

function tooMany(retryAfterSeconds: number) {
  return NextResponse.json(
    { error: "Too many sign-in attempts. Please wait and try again." },
    {
      status: 429,
      headers: { ...NO_STORE, "Retry-After": String(retryAfterSeconds) },
    },
  );
}
