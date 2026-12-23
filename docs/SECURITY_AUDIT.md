# Security audit & hardening report

Date: 10 Dec 2026 · Stack: Next.js 16, React 19, Supabase (Auth + Postgres RLS)

## What was found and fixed

| Area           | Finding                                                                                                                                                 | Fix                                                                                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| Dependencies   | Next.js 14.2 had 1 critical + 1 high advisory (RCE, SSRF, cache poisoning, XSS, DoS; PostCSS XSS)                                                       | Upgraded to Next 16.5.1 / React 19. `npm audit` = **0 vulnerabilities**                                                                                            |
| Auth           | Login called Supabase straight from the browser: no rate limit, raw Supabase error text shown (account enumeration)                                     | New server route `/api/auth/login`: per-IP and per-account rate limits, generic error, admin-role verified before a session is kept                                |
| Sessions       | No sign-out anywhere                                                                                                                                    | `/api/auth/logout` + Sign out button                                                                                                                               |
| Admin routes   | Protected only inside the page component                                                                                                                | `proxy.ts` gate on every `/admin/*` path (validates token with `getUser()`, fails closed) **plus** the existing role check in the page **plus** database RLS       |
| Debug exposure | Public `/supabase-test` diagnostic page                                                                                                                 | Removed from the application; the diagnostic route is no longer part of the production codebase.                                                                   |                                               |
| Headers        | None                                                                                                                                                    | CSP (per-request nonce, `strict-dynamic`), HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP; `X-Powered-By` removed; source maps off |
| CSRF / CORS    | n/a                                                                                                                                                     | No CORS headers are sent (same-origin only). State-changing routes verify the `Origin` header                                                                      |
| Forms          | Only `.trim()`                                                                                                                                          | `lib/validation.ts`: length limits, character whitelists, UUID/date/enum checks, control & bidi characters stripped                                                |
| CSV export     | Formula injection (`=cmd                                                                                                                                | ...`) possible                                                                                                                                                     | Cells starting with `= + - @` are neutralised |
| Error leaks    | Raw database errors shown in UI                                                                                                                         | Generic messages; details no longer exposed                                                                                                                        |
| Database       | Any member (even parents) could list all members/roles; helper functions callable by anon; no input constraints; class could be assigned across schools | `supabase/migrations/003_security_hardening.sql`                                                                                                                   |
| Build          | `Server.ts` casing would break on Linux hosting                                                                                                         | Renamed to `server.ts`                                                                                                                                             |
| Git hygiene    | `.gitignore` only covered `.env*.local`                                                                                                                 | Now ignores every `.env*` except `.env.example`, keys and certificates                                                                                             |
| Config         | `tsconfig` had an invalid option, broke `npm run lint`                                                                                                  | Fixed                                                                                                                                                              |

## Added with the school modules and production hardening (migrations 004–018)

- **Teacher scoping:** a teacher sees only students of classes assigned to them, and may only write attendance/results for their assigned class (and subject). Previously any staff could read all students.
- **Parent isolation:** a parent reads only their own linked child's attendance, published results and payments. Migration 009 makes result release an administrator action and scopes fee-structure reads to general fees or the classes attended by the parent's linked children. Teachers never see fee data.
- **Integrity triggers:** cross-school records, future-dated attendance, out-of-range scores and negative payments are rejected by the database itself, not just the UI.
- **Audit log:** inserts/updates/deletes on students, teachers, results, fees and assignments are written by a trigger no user can forge or edit; admins read it in Settings.
- **Invitations:** `/api/admin/invite` handles administrator-authorized invitations. It requires a signed-in admin, same-origin request, rate limiting, validates inputs, scopes operations to the caller's school and refuses to modify an existing administrator's role. The service-role key is server-only and must never be exposed to browser code.
- **Accounts:** invitation-only; password reset never reveals whether an email exists; password policy 12+ chars with mixed case and a number.

## Verified by automated test

Historical verification: `supabase/tests/rls_test.sql` previously reported 41 permission checks passing on PostgreSQL 16. The test suite has now been updated for migration 009; rerun it against a fresh test database before treating the updated parent policies as verified. Earlier migration/build results do not prove the current deployment is production-ready.

## Checked and found OK

- **Secrets:** The public Supabase URL and anon/publishable key are used by browser/server clients. `SUPABASE_SERVICE_ROLE_KEY` is used by authorized server-side operations, including administrator invitations and secure manual fee payment recording. It must exist only in the hosting secret store and must never be exposed to browser code. The uploaded archive did not contain `.env.local`. A limited scan of the included Git history found no tracked `.env.local`/private-key literal, but run a dedicated secret scanner before handover.
- **Passwords:** the app never stores or handles password hashes. Supabase Auth hashes with bcrypt. Nothing to hash in app code.
- **XSS:** no `dangerouslySetInnerHTML`, `innerHTML` or `eval` anywhere. React escapes all output. CSP is a second layer.
- **Archive hygiene:** the latest uploaded archive included `.git/` history and `.next/` build output. These are not needed in delivery ZIPs. Exclude `.git/`, `.next/`, `node_modules/`, `.env*` (except `.env.example`) and private credentials from future archives. Recheck public HTTP access on the live Netlify deployment; prior checks are not proof of current deployment behavior.
- **Unused packages:** none are truly unused. `@supabase/supabase-js` is not imported directly but is a required peer of `@supabase/ssr`.

## Previously verified checks (must be repeated after this update)

The earlier build was reported to pass checks for signed-out admin redirects, same-origin enforcement, malformed input, login rate limits, CSP nonce presence and dependency advisories. This new parent-results migration and UI change have not yet been built or run through the RLS test suite in this environment.

## YOU must do (cannot be done from code)

1. **Git history:** the current upload included `.git/`; a limited scan found only code references to service-role terminology and no tracked `.env.local` or private-key literal. Still run in your repo: `npx gitleaks detect --source . -v` (or `trufflehog git file://.`). If anything is found, **rotate that key** — deleting it from the code is not enough.
2. **Supabase dashboard → Authentication:** disable public sign-ups; require email confirmation; minimum password length 12+; enable leaked-password protection; enable MFA for admin accounts; set Site URL and redirect URLs to your real domain only.
3. **Database migrations:** The Manifestors School production Supabase database has migrations 001–018 applied. Do not rerun these migrations on the existing production database. For a fresh database, apply migrations 001–018 in numeric order, one at a time. Any future migrations must be reviewed, tested and applied separately.
4. **Hosting env vars:** set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL` (your https domain). The login origin check depends on the last one if you use a custom domain behind a proxy.
5. **Rate limiter scope:** The current rate limiter is in-memory. It provides best-effort protection within a single running server instance, but it is not globally reliable on serverless hosting because different instances maintain separate counters. Use a shared store such as Upstash Redis for strict production rate limits. Review `lib/rate-limit.ts` before replacing the implementation.
6. **Before real student data:** test every RLS policy with separate admin and parent accounts, including a parent linked to multiple children and a parent attempting to read another child's records. Verify result publication before releasing reports.
