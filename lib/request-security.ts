import { getSiteUrl } from "@/lib/env";

// Best-effort client IP. Behind a trusted proxy (Vercel, Nginx) x-forwarded-for is set by the proxy.
export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim().slice(0, 64);
  return headers.get("x-real-ip")?.slice(0, 64) ?? "unknown";
}

// CSRF defence for state-changing routes: the request must come from our own origin.
export function isSameOrigin(headers: Headers): boolean {
  const origin = headers.get("origin");
  if (!origin) return false;

  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  const allowed = new Set<string>();
  const configured = getSiteUrl();
  if (configured) allowed.add(configured);
  if (host) {
    allowed.add(`https://${host}`);
    if (process.env.NODE_ENV !== "production") allowed.add(`http://${host}`);
  }
  return allowed.has(origin);
}
