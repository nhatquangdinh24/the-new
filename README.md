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


## Supabase invitation confirmation

The app includes a click-to-verify page at `/auth/confirm`. Loading the page does not redeem the one-time token. The invited person must press the confirmation button, which then calls Supabase `verifyOtp` with `token_hash` and `type=invite`, followed by setting a password.

**Required Supabase Dashboard update:** In **Authentication → Email Templates**:
- Replace the **Invite user** template with `supabase/templates/invite.html`.
- Replace the **Confirm signup** template with `supabase/templates/confirmation.html`.

These templates use `{{ .TokenHash }}` to construct a custom application link instead of placing Supabase's single-use `{{ .ConfirmationURL }}` directly in the email. Some email security scanners prefetch links on receipt, which can consume a single-use verification URL before the recipient clicks it.

The email/password sign-in and sign-up forms now use Supabase Auth. Google sign-in remains disabled in this source until the Google provider is enabled and configured in Supabase.


## Apply Supabase email templates safely (Windows PowerShell)

The application code is deployed, but hosted Supabase keeps email templates in a separate Auth configuration. The following one-time script updates **only** the Invite user and Confirm signup subjects/content, then reads the saved values back and verifies them. It refuses to patch anything if the Supabase Site URL is not `https://the-new-brown.vercel.app`.

1. Create a **scoped Personal Access Token** in [Supabase Access Tokens](https://supabase.com/dashboard/account/tokens), scoped only to project `wcpkzfiyobpbgabmjuvb`, with both **Auth config → Read and write** and **Project settings → Read and write**. Supabase requires both permissions for the Auth configuration update endpoint; your own account role must also include them. Your Supabase account must already have permission to update project settings. Do not use a classic full-access token for this one-time task.
2. From the repository root in Windows PowerShell, run the commands below. The token is entered as a secure prompt and is not saved in the repository or printed.

```powershell
$secureToken = Read-Host "Scoped Supabase PAT" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureToken)
try {
  $env:SUPABASE_ACCESS_TOKEN = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
  npm run supabase:apply-auth-templates
}
finally {
  Remove-Item Env:SUPABASE_ACCESS_TOKEN -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
}
```

The script calls `GET /v1/projects/{ref}/config/auth`, validates the Site URL, patches only the four mailer subject/content fields for these two templates, and verifies them with another GET. It never logs the PAT or prints the rest of the Auth configuration. Official references: [Email Templates](https://supabase.com/docs/guides/auth/auth-email-templates) and [Personal Access Tokens / permission scopes](https://supabase.com/docs/guides/platform/personal-access-tokens).


## Initial Leader activation

The Edge Function `finalize-initial-leader` is deployed with JWT verification enabled and its source is preserved in `supabase/functions/finalize-initial-leader/`.

The invite confirmation page calls it only after:
1. The invitation token has been redeemed by a deliberate user click.
2. The invited user has set a password successfully.
3. The signed-in JWT resolves to the one designated initial Leader account and Supabase reports the email as confirmed.

The function then approves that account's profile, assigns the `leader` role, removes its temporary `unclassified` role, and records an activity event. Requests from any other account are rejected. Existing database RLS policies and the normal member role flow are not broadened.
