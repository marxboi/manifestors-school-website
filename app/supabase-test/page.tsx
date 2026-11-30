import { createClient } from "@/lib/supabase/Server";

export default async function SupabaseTest() {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.getSession();

  return (
    <main style={{ padding: "40px" }}>
      <h1>Manifestors School</h1>

      {error ? (
        <p>Connection failed: {error.message}</p>
      ) : (
        <p>Supabase connection successful!</p>
      )}

      <p>
        Authentication session: {data.session ? "Active" : "No active session"}
      </p>
    </main>
  );
}
