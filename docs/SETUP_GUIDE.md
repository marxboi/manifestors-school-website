# Setup & launch guide

Follow in order. Total time: about 30 minutes.

## 1. Database (Supabase → SQL Editor)

Run these files from `supabase/migrations/`, in order, one at a time:
`001` → `002` → `003` → `004` → `005` → `006`. Apply each file one at a time. Migrations 001–004 establish the school modules and security; migration 005 adds class-to-subject mapping and protects subject references; migration 006 blocks hard deletion of student rows so attendance, results, parent links and fee history are not accidentally lost.

Optional but recommended on a **test** project: run `supabase/tests/rls_test.sql` (after `supabase_stub.sql` on a plain Postgres, see the file header) to prove the permission rules still hold after any future change.

## 2. Supabase Authentication settings

- **Sign-ups:** disable "Allow new users to sign up" (accounts are created only by invitation).
- **Passwords:** minimum length 12; enable leaked-password protection; require email confirmation.
- **MFA:** enable TOTP and enrol every administrator.
- **URL configuration:** set _Site URL_ to your real https domain; add `https://YOURDOMAIN/auth/confirm` to Redirect URLs.
- **Email templates** (Authentication → Email Templates). The links must go through `/auth/confirm`:
  - _Invite user_ — button link:
    `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/set-password`
  - _Reset password_ — button link:
    `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/set-password`
- Configure a real SMTP provider (Supabase's built-in email is heavily rate limited).

## 3. Environment variables (host dashboard — never commit)

| Variable                        | Notes                                                                               |
| ------------------------------- | ----------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | public                                                                              |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public by design; RLS protects data                                                 |
| `NEXT_PUBLIC_SITE_URL`          | your https domain, no trailing slash                                                |
| `SUPABASE_SERVICE_ROLE_KEY`     | **secret, server only.** Enables inviting teachers/parents. Leave unset to disable. |

For the live Netlify site, set `NEXT_PUBLIC_SITE_URL` to `https://manifestorschool.netlify.app` (no trailing slash) and add `SUPABASE_SERVICE_ROLE_KEY` in Netlify → Site configuration → Environment variables. Copy the service-role/secret key from the Supabase project API settings directly into Netlify. Never paste it into chat, source code, a `NEXT_PUBLIC_` variable, or a committed file. Trigger a fresh deploy after changing environment variables.

## 4. First administrator

See `docs/ADMIN_ACCOUNT_SETUP.md` to create the first owner. After that, everything else is done in the app.

## 5. Order to configure the school (in the admin dashboard)

1. Settings → School profile
2. Academic Sessions → add the session, add its three terms, press ✓ on the current term
3. Classes & Subjects → create classes, create subjects, then use **Class subjects** to assign each subject to the classes that offer it.
4. Teachers → add each staff member with a valid email and Active status, then press ✉ to invite. After the teacher accepts the email and creates a password, configure _Teacher assignments_.
5. Students → register (or add through the form), then assign each student to a class.
6. Parents → add the parent's full name and email, select their child and send the invitation. The parent follows the email link, creates a password, and signs in at `/portal/login`.
7. School Fees → _Fee structure_, then record payments as money arrives

## 6. How access works

| Role                | Can do                                                                                                                 |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Owner / Admin       | Everything in `/admin`                                                                                                 |
| Teacher (`/portal`) | See only students of assigned classes; mark attendance; enter results for assigned subjects. No fees, no other classes |
| Parent (`/portal`)  | Read-only: own child's attendance, results, fees                                                                       |

A person has **one role per school**. A staff member who is also a parent needs two different email addresses.

## 7. Before go-live checklist

- [ ] `npm run lint` and `npm run build` pass; `npm audit` shows 0 vulnerabilities
- [ ] Migrations 001–006 applied; sign-ups disabled; MFA on for admins
- [ ] Email templates updated and a real invitation received and completed end to end
- [ ] Log in as a teacher and a parent test account and confirm they see only their own data
- [ ] `gitleaks detect` run on the repository history
- [ ] HTTPS enforced on the domain
