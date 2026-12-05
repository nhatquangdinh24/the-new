# The Scrambled — CLB Rubik THPT Nguyễn Thượng Hiền

## Tech stack
- Next.js + React + TypeScript
- Tailwind CSS v4 (PostCSS plugin) and custom responsive styling
- Supabase Auth / PostgreSQL / Realtime / Storage
- Vercel hosting

## Local development (Windows 11)
1. Install Node.js 20+.
2. Copy `.env.example` to `.env.local` and fill in Supabase values.
3. Run `npm install`, then `npm run dev`.
4. Open http://localhost:3000.

## Supabase
Project ref: `wcpkzfiyobpbgabmjuvb`.
The database schema, role catalogue and RLS policies are already present in the target project. Review `supabase/migrations/` and apply migrations using Supabase CLI or Dashboard before using a fresh environment.

## Public member registration and sign-in
1. Anyone may open `/login` and switch between **Đăng nhập** and **Đăng ký**.
2. Registration uses Supabase Auth `signUp` with email/password and the member's display name.
3. The app does not override `emailRedirectTo`. Supabase uses the project's configured Site URL and its standard **Confirm signup** email template.
4. Keep Supabase's default `{{ .ConfirmationURL }}` link in the **Confirm signup** template. Do not replace it with a custom `TokenHash` URL.
5. The database's `on_auth_user_created` trigger creates the new profile as `pending` and assigns the temporary `unclassified` role. Administrators manage approval and member roles separately.

## Initial Leader invitation only
The first Leader account is the only account that needs to be bootstrapped through an invitation:
1. Open Supabase Dashboard → Authentication → Users → **Invite user**.
2. Send the invitation to the designated Leader email: `nhatquangdinh24@gmail.com`.
3. Keep the standard **Invite user** template and its `{{ .ConfirmationURL }}` link unchanged.
4. Supabase verifies the link and returns the browser to the configured Site URL with a standard `type=invite` session. The website detects that session and asks the invited Leader to set a password.
5. After the password is saved, the `finalize-initial-leader` Edge Function independently verifies the signed-in user ID, email, and confirmed-email state before approving the profile and assigning the `leader` role. It does not grant Leader access to other accounts.

The production Site URL is `https://the-new-brown.vercel.app`. Keep that URL in Supabase Auth's Site URL and add it to the allowed redirect URLs.

The Supabase Free plan's default email provider has delivery restrictions and low sending limits. These are controlled by Supabase, not by website code or Node.js.

## Important
- The current homepage uses sample leaderboard rows to reproduce the supplied reference layout. Replace them with Supabase queries before public launch.
- Google OAuth is not part of the current email/password sign-in flow. Enable and configure the Google provider before adding a Google sign-in button.
- Configure Supabase Storage bucket `club-media` policies before accepting user uploads.
- Never expose `SUPABASE_SERVICE_ROLE_KEY` in browser code or `NEXT_PUBLIC_*` variables.
- All privileged actions must be protected by database RLS and server-side authorization, not only by hidden UI controls.
