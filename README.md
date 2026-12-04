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

## Bootstrap the first Leader
Supabase Auth passwords are stored and hashed by Supabase Auth; do not store password hashes in `public.profiles`.
Set `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in a private local `.env` (never commit it), then run:
`npm run seed:leader`
The seed script creates `admin@thescrambled.local` as the login identity, username `admin`, and assigns the `leader` role. The initial password requested in the project brief should be entered as `ADMIN_PASSWORD` only in your local environment. Rotate it immediately after first login.

## Important
- The current homepage uses sample leaderboard rows to reproduce the supplied reference layout. Replace them with Supabase queries before public launch.
- Google OAuth must be enabled in Supabase Auth and the provider redirect URLs configured.
- Configure Supabase Storage bucket `club-media` policies before accepting user uploads.
- Never expose `SUPABASE_SERVICE_ROLE_KEY` in browser code or `NEXT_PUBLIC_*` variables.
- All privileged actions must be protected by database RLS and server-side authorization, not only by hidden UI controls.
