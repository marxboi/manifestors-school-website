# Setup & launch guide

Follow in order. Total time: about 30 minutes.

## 1. Database (Supabase → SQL Editor)

For a fresh Supabase project, apply all files in `supabase/migrations/` in numeric order, from `001` through `018`, one at a time.

For the existing Manifestors School production database, migrations 001–018 have already been applied. Do not rerun them.

The migrations cover:

- Initial school schema, administrator provisioning and database security.
- School modules, class-subject mapping and student record retention.
- Parent portal permissions and result publication.
- Online fee payment groundwork and verified payment reconciliation.
- Protection of verified payments and payment allocation auditing.
- Secure historical payment allocation and manual fee payment recording.
- Standardized academic terms and student departments.

Run database permission tests against a separate test database before applying future schema changes to production.

## 2. Supabase Authentication settings

- **Sign-ups:** disable "Allow new users to sign up" (accounts are created only by invitation).
- **Passwords:** minimum length 12; enable leaked-password protection; require email confirmation.
- **MFA:** enable TOTP and enrol every administrator.
- **URL configuration:** set _Site URL_ to `https://manifestorschool.netlify.app`; add `https://manifestorschool.netlify.app/**` to Redirect URLs. Keep a localhost wildcard only if local development is still required.
- **Email templates:** the current invitation and password-reset code uses Supabase's confirmation endpoint and then redirects to `/auth/complete-invite`. Keep the default `{{ .ConfirmationURL }}` variable in the Invite user and Reset password templates. Do not replace it with a hard-coded localhost URL or the `/auth/confirm?token_hash=...` pattern unless the application code is deliberately changed to use that flow.
- Configure a real SMTP provider before large-scale invitations. Supabase's built-in email delivery is rate limited.

## 3. Environment variables (host dashboard — never commit)

| Variable                        | Notes                                                                                                                                                                                   |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | public                                                                                                                                                                                  |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public by design; RLS protects data                                                                                                                                                     |
| `NEXT_PUBLIC_SITE_URL`          | your https domain, no trailing slash                                                                                                                                                    |
| `SUPABASE_SERVICE_ROLE_KEY`     | **Secret, server only.** Used by authorized server-side administrator operations, including parent invitations and secure manual fee payment recording. Never expose it to the browser. |

For the live Netlify site, set `NEXT_PUBLIC_SITE_URL` to `https://manifestorschool.netlify.app` (no trailing slash) and add `SUPABASE_SERVICE_ROLE_KEY` in Netlify → Site configuration → Environment variables. Copy the service-role/secret key from the Supabase project API settings directly into Netlify. Never paste it into chat, source code, a `NEXT_PUBLIC_` variable, or a committed file. Trigger a fresh deploy after changing environment variables.

## 4. First administrator

See `docs/ADMIN_ACCOUNT_SETUP.md` to create the first owner. For delivery to the school's nominated administrator, follow the **Admin handover** section in `docs/ADMIN_ACCOUNT_SETUP.md` and do not remove the current admin until the replacement has signed in successfully.

## 5. Order to configure the school (in the admin dashboard)

1. Settings → School profile
2. Academic Sessions → add the session, add its three terms, press ✓ on the current term
3. Classes & Subjects → create classes, create subjects, then use **Class subjects** to assign each subject to the classes that offer it.
4. Teachers → add each staff member with a valid email and Active status. Teacher portal logins are currently disabled; staff records remain available to administrators.
5. Students → register (or add through the form), then assign each student to a class. A student with attendance, results, or fee-payment history cannot be permanently deleted; change their status to inactive instead.
6. Parents → add the parent's full name and email, select their child and send the invitation. The parent follows the email link, creates a password, and signs in at `/portal/login`.
7. School Fees → _Fee structure_, then record payments as money arrives
8. Results → enter and verify scores, then use **Publish to parents** for the selected class, subject and term. Saving edited scores withdraws that result set until it is reviewed and published again.

## 6. How access works

| Role               | Can do                                                                                  |
| ------------------ | --------------------------------------------------------------------------------------- |
| Owner / Admin      | Everything in `/admin`                                                                  |
| Parent (`/portal`) | Read-only: linked children's attendance, published results and relevant fee information |

A person has **one role per school**. Staff who are also a child’s guardian should be invited as parents and linked to that child; teacher access is disabled for now.

## 7. Before go-live checklist

- [ ] `npm run lint` and `npm run build` pass; `npm audit` shows 0 vulnerabilities
- [x] Production database migrations 001–018 applied
- [ ] Sign-ups disabled; MFA enabled for administrators
- [ ] Email templates updated and a real invitation received and completed end to end
- [ ] Log in as a parent test account and confirm they see only linked children’s data
- [ ] `gitleaks detect` run on the repository history
- [ ] HTTPS enforced on the domain
