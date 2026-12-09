# Security audit & hardening report

Date: 8 Dec 2026 · Stack: Next.js 16, React 19, Supabase (Auth + Postgres RLS)

## What was found and fixed

| Area | Finding | Fix |
|---|---|---|
| Dependencies | Next.js 14.2 had 1 critical + 1 high advisory (RCE, SSRF, cache poisoning, XSS, DoS; PostCSS XSS) | Upgraded to Next 16.5.1 / React 19. `npm audit` = **0 vulnerabilities** |
| Auth | Login called Supabase straight from the browser: no rate limit, raw Supabase error text shown (account enumeration) | New server route `/api/auth/login`: per-IP and per-account rate limits, generic error, admin-role verified before a session is kept |
| Sessions | No sign-out anywhere | `/api/auth/logout` + Sign out button |
| Admin routes | Protected only inside the page component | `proxy.ts` gate on every `/admin/*` path (validates token with `getUser()`, fails closed) **plus** the existing role check in the page **plus** database RLS |
| Debug exposure | Public `/supabase-test` diagnostic page | Deleted |
| Headers | None | CSP (per-request nonce, `strict-dynamic`), HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP; `X-Powered-By` removed; source maps off |
| CSRF / CORS | n/a | No CORS headers are sent (same-origin only). State-changing routes verify the `Origin` header |
| Forms | Only `.trim()` | `lib/validation.ts`: length limits, character whitelists, UUID/date/enum checks, control & bidi characters stripped |
| CSV export | Formula injection (`=cmd|...`) possible | Cells starting with `= + - @` are neutralised |
| Error leaks | Raw database errors shown in UI | Generic messages; details no longer exposed |
| Database | Any member (even parents) could list all members/roles; helper functions callable by anon; no input constraints; class could be assigned across schools | `supabase/migrations/003_security_hardening.sql` |
| Build | `Server.ts` casing would break on Linux hosting | Renamed to `server.ts` |
| Git hygiene | `.gitignore` only covered `.env*.local` | Now ignores every `.env*` except `.env.example`, keys and certificates |
| Config | `tsconfig` had an invalid option, broke `npm run lint` | Fixed |

## Added with the new modules (migrations 004 and 005)
- **Teacher scoping:** a teacher sees only students of classes assigned to them, and may only write attendance/results for their assigned class (and subject). Previously any staff could read all students.
- **Parent isolation:** a parent reads only their own linked child's attendance, results and payments. Teachers never see fee data.
- **Integrity triggers:** cross-school records, future-dated attendance, out-of-range scores and negative payments are rejected by the database itself, not just the UI.
- **Audit log:** inserts/updates/deletes on students, teachers, results, fees and assignments are written by a trigger no user can forge or edit; admins read it in Settings.
- **Invitations:** `/api/admin/invite` is the only code using the service-role key. It requires a signed-in admin, same-origin request, rate limit, validates every input, scopes to the caller's school and refuses to touch an existing admin's role. The key is server-only (`server-only` import) and was verified absent from the browser bundle.
- **Accounts:** invitation-only; password reset never reveals whether an email exists; password policy 12+ chars with mixed case and a number.

## Verified by automated test
`supabase/tests/rls_test.sql`: **41 permission checks pass on PostgreSQL 16**, including teacher vs unassigned teacher, parent vs another parent, admin vs another school's admin, anonymous access, privilege escalation attempts, audit-log forgery and cross-school writes. Migrations 001-004 also apply twice without error.

## Checked and found OK
- **Secrets:** no keys, tokens or passwords in any source file. Only the public Supabase URL/anon key is read from environment. No service-role key is used anywhere.
- **Passwords:** the app never stores or handles password hashes. Supabase Auth hashes with bcrypt. Nothing to hash in app code.
- **XSS:** no `dangerouslySetInnerHTML`, `innerHTML` or `eval` anywhere. React escapes all output. CSP is a second layer.
- **Exposed files:** verified over HTTP that `.env`, `package.json`, `next.config.mjs`, `docs/`, `supabase/` and `.git/` all return 404. `public/` holds only images.
- **Unused packages:** none are truly unused. `@supabase/supabase-js` is not imported directly but is a required peer of `@supabase/ssr`.

## Verified by test (production build)
Admin paths redirect when signed out · login blocked without same-origin · malformed/oversized input rejected · 5 wrong passwords → HTTP 429 with `Retry-After` · global throttle returns 429 · CSP nonce present on scripts · 0 npm vulnerabilities.

## YOU must do (cannot be done from code)
1. **Git history:** the zip contained no `.git` folder, so history could not be scanned. Run in your repo: `npx gitleaks detect --source . -v` (or `trufflehog git file://.`). If anything is found, **rotate that key** — deleting it from the code is not enough.
2. **Supabase dashboard → Authentication:** disable public sign-ups; require email confirmation; minimum password length 12+; enable leaked-password protection; enable MFA for admin accounts; set Site URL and redirect URLs to your real domain only.
3. **Apply migrations** 002 and 003 in order in the SQL Editor.
4. **Hosting env vars:** set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL` (your https domain). The login origin check depends on the last one if you use a custom domain behind a proxy.
5. **Rate limiter scope:** it is in-memory. Correct on one server. On Vercel/serverless each instance counts separately, so use Upstash Redis for strict limits (swap the body of `hit()` in `lib/rate-limit.ts`).
6. **Before real student data:** add class-subject mapping, teacher class-level scoping, audit logging and a test of every RLS policy with real accounts (noted in migration 001 too).
