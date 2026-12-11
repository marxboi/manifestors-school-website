# Manifestors School Website & Management System

A Next.js application for Manifestors School with a public school website, a role-protected administrator workspace, and a parent portal backed by Supabase.

## Technology
- Next.js App Router, React and TypeScript
- Tailwind/CSS-based responsive interface
- Supabase Auth and PostgreSQL with Row Level Security
- Server-side invitation endpoint for parent accounts

## Main features
- Public school website with the school's crest, mission, vision and contact information
- Administrator workspace: students, teachers, parents/guardians, classes, subjects, class-subject mapping, teacher assignments, attendance, results, academic sessions/terms, fees, reports and settings
- Parent portal: linked children's attendance, published results and fee information
- School-scoped records, audit logging and database integrity checks

## Run locally
1. Use Node.js 20.9 or later.
2. Extract the ZIP and open the project folder in VS Code.
3. Run `npm install`.
4. Copy `.env.example` to `.env.local` and add the environment values.
5. Run `npm run dev`.
6. Visit `http://localhost:3000`.

Do not upload `.env.local`, service-role keys, or `node_modules` when sharing the project. Keep the service-role key server-only as `SUPABASE_SERVICE_ROLE_KEY`; never prefix it with `NEXT_PUBLIC_`.

## Supabase setup
Apply migrations from `supabase/migrations/` in numeric order: **001 → 002 → 003 → 004 → 005 → 006 → 007 → 008 → 009**. Migration 007 disables teacher portal data access; migration 008 permits deletion only when no attendance, results, or fee history exists; migration 009 adds administrator-controlled result publication and limits parents to fee structures relevant to their linked children. See `docs/SETUP_GUIDE.md` and `docs/ADMIN_ACCOUNT_SETUP.md` (which includes the administrator handover procedure).

After migrations, configure the first administrator using the controlled provisioning instructions. Public sign-ups should remain disabled; parent accounts are invited by an administrator. Teacher sign-in is currently disabled.

## School identity
- School name: Manifestors School
- Motto: **TOTAL EXCELLENCE**
- Vision statement (retain exactly): “Committed to be a school of first choice for children, parents and staff, serving our community / stakeholders with royal and excellent attention.”
- Crest: `public/images/manifestors-crest.svg`
- School imagery: `public/images/school-building.jpg`

## Before real student data or public launch
- Apply all migrations to the intended Supabase project in order.
- Confirm admin and parent RLS policies with separate test accounts.
- Verify the parent invitation flow end to end; verify unpublished results are hidden and published results are visible only to linked parents.
- Confirm backups, retention and incident-response arrangements with the school.
- Run `npm run lint`, `npm run build` and `npm run audit:prod`.
- Scan repository history for accidentally committed secrets and rotate any exposed credentials.
- Obtain school authorization before entering real student or guardian data.

See `docs/SECURITY_AUDIT.md` for the security review and manual deployment requirements. Treat its verification statements as specific to the environment in which those checks were originally performed; repeat the checks against the current deployment before go-live.
