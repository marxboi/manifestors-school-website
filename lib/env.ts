// Central, validated access to environment variables.
// Only NEXT_PUBLIC_* values may ever reach the browser. Server secrets must never use that prefix.

export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error("Supabase environment variables are missing.");
  }

  try {
    const parsed = new URL(url);
    if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") {
      throw new Error("NEXT_PUBLIC_SUPABASE_URL must use https in production.");
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("https")) throw err;
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is not a valid URL.");
  }

  // A service-role key must never be used where the browser can see it.
  if (key.startsWith("eyJ")) {
    try {
      const payload = JSON.parse(
        Buffer.from(key.split(".")[1] ?? "", "base64url").toString("utf8"),
      );
      if (payload?.role === "service_role") {
        throw new Error(
          "A service_role key was supplied as the public key. Use the anon/publishable key instead.",
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes("service_role")) throw err;
    }
  }

  return { url, key };
}

export function getSiteUrl(): string | null {
  const raw = process.env.NEXT_PUBLIC_SITE_URL;
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}
