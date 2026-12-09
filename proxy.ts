import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { hit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/request-security";

const isDev = process.env.NODE_ENV !== "production";

function buildCsp(nonce: string) {
  const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  let connect = "'self'";
  try {
    const u = new URL(supabase);
    connect += ` ${u.origin} wss://${u.host}`;
  } catch {
    /* env not set yet */
  }
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src ${connect}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const ip = getClientIp(request.headers);

  // Global per-IP throttle for pages and APIs (generous for people, tight for bots).
  const global = hit(`global:${ip}`, 300, 60_000);
  if (!global.allowed) {
    return new NextResponse("Too many requests.", {
      status: 429,
      headers: { "Retry-After": String(global.retryAfterSeconds) },
    });
  }

  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const isAdminArea =
    pathname === "/admin" || pathname.startsWith("/admin/") ||
    pathname === "/portal" || pathname.startsWith("/portal/") ||
    pathname === "/set-password";
  const isLogin = pathname === "/admin/login" || pathname === "/portal/login";
  const loginPath = pathname.startsWith("/portal") || pathname === "/set-password" ? "/portal/login" : "/admin/login";

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (isAdminArea && url && key) {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request: { headers: requestHeaders } });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    });

    // getUser() re-validates the token with Supabase; getSession() alone is not trustworthy.
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user && !isLogin) {
      const redirect = NextResponse.redirect(new URL(loginPath, request.url));
      applySecurityHeaders(redirect, csp);
      return redirect;
    }
  } else if (isAdminArea && !isLogin) {
    // Misconfigured environment: fail closed.
    const redirect = NextResponse.redirect(new URL(loginPath, request.url));
    applySecurityHeaders(redirect, csp);
    return redirect;
  }

  applySecurityHeaders(response, csp);
  if (isAdminArea) response.headers.set("Cache-Control", "no-store");
  return response;
}

function applySecurityHeaders(response: NextResponse, csp: string) {
  response.headers.set("Content-Security-Policy", csp);
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|images/|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
