import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";

// This application uses Supabase's standard ConfirmationURL invite/confirmation
// links. Those links return access_token and refresh_token in the URL hash,
// which is the implicit flow. Do not use @supabase/ssr here: its browser client
// is designed for PKCE and will not consume the standard implicit callback.
let browserClient: SupabaseClient | null = null;

export function createClient(): SupabaseClient {
  if (browserClient) return browserClient;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !publishableKey) {
    throw new Error("Thiếu cấu hình Supabase URL hoặc publishable key.");
  }

  browserClient = createSupabaseClient(supabaseUrl, publishableKey, {
    auth: {
      flowType: "implicit",
      detectSessionInUrl: true,
      autoRefreshToken: true,
      persistSession: true,
    },
  });

  return browserClient;
}
