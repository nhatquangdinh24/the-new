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

## Traditional invitation flow
1. Open Supabase Dashboard → Authentication → Users → **Invite user**.
2. Enter the member's email and send the invitation using Supabase's built-in email provider and default **Invite user** template. Keep the template's `{{ .ConfirmationURL }}` link unchanged.
3. Supabase verifies the link and redirects to the configured Site URL. The website recognizes the standard `type=invite` session and asks the invited member to create a password.
4. After setting a password, the member remains signed in. Roles and approval status are managed separately by the administrator.

The production Site URL is `https://the-new-brown.vercel.app`. Add that domain to the allowed redirect URLs in Supabase Auth.

The Supabase Free plan's default email provider has delivery restrictions. In particular, invitation delivery may be limited to addresses associated with the Supabase organization and a low sending rate. These limits are controlled by Supabase, not by website code or Node.js.

## Important
- The current homepage uses sample leaderboard rows to reproduce the supplied reference layout. Replace them with Supabase queries before public launch.
- Google OAuth must be enabled in Supabase Auth and the provider redirect URLs configured before adding a Google sign-in button.
- Configure Supabase Storage bucket `club-media` policies before accepting user uploads.
- Never expose `SUPABASE_SERVICE_ROLE_KEY` in browser code or `NEXT_PUBLIC_*` variables.
- All privileged actions must be protected by database RLS and server-side authorization, not only by hidden UI controls.
