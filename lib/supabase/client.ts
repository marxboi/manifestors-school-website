import { createBrowserClient } from "@supabase/ssr";

// Browser client. Uses only the public anon/publishable key; all data access is
// restricted by Row Level Security policies in the database.
export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error("Supabase environment variables are missing.");
  }
  return createBrowserClient(url, key);
}
