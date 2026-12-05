import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      // Supabase's built-in ConfirmationURL verifies the link on Supabase Auth
      // and redirects back with the access/refresh tokens in the URL hash.
      // The browser client must therefore use implicit flow, not the PKCE
      // default used by @supabase/ssr for server-side callback routes.
      auth: {
        flowType: "implicit",
      },
    }
  );
}
