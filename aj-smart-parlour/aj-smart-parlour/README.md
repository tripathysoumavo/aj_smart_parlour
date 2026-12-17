# AJ SMART PARLOUR — Digital Loyalty Club

A Next.js + Supabase starter for a private, QR-based salon loyalty programme.

**Business rule:** 9 paid haircuts earn one free haircut. The free haircut is a redemption, never a paid stamp. Redemption closes the completed cycle and creates a new cycle at zero while preserving history.

## Included

- Public marketing homepage and privacy page.
- Customer registration (name + 10-digit Indian mobile, no OTP).
- Cryptographically random private membership link and QR. Only the token hash is stored.
- Private member portal with progress and own visit history.
- Supabase Auth staff login.
- Staff QR scanner, member verification, paid-visit award and reward redemption.
- Owner-only customer directory endpoint; staff roles can scan and transact without directory access.
- PostgreSQL schema, transaction functions, constraints and RLS.
- Mobile-first styling and a PWA manifest/service-worker shell. Private routes and APIs are never cached.

## Requirements

- Node.js 20.9+ (recommended)
- A Supabase project
- A Vercel account for deployment

## Local setup

1. Download/extract this project and open its folder in a terminal.
2. Install packages:

   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env.local` and fill in the Supabase Project URL, anon key, service-role key, site URL and a long random `TOKEN_PEPPER`.
4. In Supabase → SQL Editor, run `supabase/schema.sql`.
5. In Supabase → Authentication → Users, create the owner user with a strong password. Then run the following SQL, replacing the UUID with that Auth user's ID and the name with the real owner's name:

   ```sql
   insert into public.staff_profiles(auth_user_id, full_name, role, status)
   values ('AUTH_USER_UUID_HERE', 'Shop Owner', 'owner', 'active');
   ```

6. Run:

   ```bash
   npm run dev
   ```

7. Open `http://localhost:3000`. Register a test member and sign in at `/staff/login`.

## Staff setup

Create staff accounts through Supabase Auth (email/password), then have the owner insert the matching `auth.users.id` into `staff_profiles` with role `staff`. Do not let staff write their own role. Only the owner should manage staff records. The starter does not include a public staff-invitation flow.

## Deploy to Vercel

1. Push the project to a private GitHub repository.
2. Import that repository into Vercel.
3. Add all `.env.example` values in Vercel Project → Settings → Environment Variables.
4. Deploy. Set `NEXT_PUBLIC_SITE_URL` to the actual HTTPS production domain and redeploy.
5. In Supabase Auth URL Configuration, add the production site URL and the appropriate redirect URL.
6. Confirm camera access works on the HTTPS domain (browser camera APIs require a secure context except localhost).

## Security notes — required before real customer use

- The service-role key is server-only. Never prefix it with `NEXT_PUBLIC_` or commit `.env.local`.
- Keep Supabase RLS enabled. Anonymous users have no direct table privileges; customer portal reads are through a token-hash lookup function and staff operations require an authenticated staff profile.
- The membership URL is a bearer credential. Customers must keep it private. If it is lost, this starter asks them to contact the shop; implement a verified recovery process before launch.
- Registration and member-token endpoints need an edge rate limiter (for example Upstash/Vercel Firewall) before public launch. Configure limits per IP and per mobile number. Do not rely on in-memory rate limiting on serverless hosting.
- Add owner-only staff management, reward-rule version management, transaction reversal, audit log, export and data deletion workflows before treating this as the full requested production system. These are not exposed as working controls in this starter.
- Add a formal retention schedule, real contact details, consent wording and legal review to the privacy policy.
- The current customer history endpoint returns only the member's own transactions. Public responses do not return the directory or shop statistics.
- Do not announce production readiness until the SQL has been applied, secrets configured, RLS tested using anon and staff sessions, and the acceptance tests below pass.

## Manual acceptance tests

1. Register two different test customers. Confirm duplicate mobile registration is rejected.
2. Open the public homepage in a logged-out browser. Confirm there is no directory, customer count, phone number or transaction history.
3. Open `/staff/dashboard` logged out. Confirm redirect to `/staff/login`.
4. In Supabase SQL editor, inspect RLS and confirm anon has no direct SELECT on private tables. Attempt REST table reads using the anon key; they must fail.
5. Sign in as owner and confirm the owner directory endpoint works. Sign in as staff and confirm directory endpoint returns 403.
6. Scan a member QR on HTTPS using a phone camera. Confirm only that member is returned.
7. Award nine visits, each with a distinct idempotency key. Confirm the reward becomes available at exactly nine.
8. Attempt another paid visit before redeeming. Confirm it is rejected.
9. Redeem once. Confirm redemption is recorded and a fresh cycle starts at zero. Attempt redemption again; it must fail.
10. Attempt a second transaction with the same idempotency key; it must fail.
11. Try Customer A's private link while signed in as another customer. The link is a bearer secret, so possession grants access; verify that no other member's link or record is returned. Do not share links.
12. Try direct API calls without staff authentication; staff endpoints must return 401/403.

## Important scope status

This is a runnable integration scaffold, not a certified or fully finished production service. Credentials are intentionally absent. The core registration, private membership read, staff login, QR lookup, paid visit and redemption flows are implemented in source and SQL. Owner settings, staff-management UI, reversals, audit trail, rate limiting, report export and automated end-to-end tests remain follow-up work and are explicitly not represented as complete.
