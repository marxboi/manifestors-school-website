# Phase 2 — Administrator dashboard

## Included in this milestone

- Responsive administrator dashboard at `/admin`.
- Manifestors crest and purple/lime school identity.
- Overview cards for students, teaching staff, classes and fee collection.
- Sample student directory with working client-side search.
- Recent activity panel and quick-action entry points.
- Initial Supabase schema for schools, profiles, roles, sessions, classes, students and parent/student links.

## Prototype limitations

This milestone is a frontend demonstration. Dashboard totals, student names and activity entries are fictional sample data. The quick-action buttons explain that the relevant feature is not connected yet. No records are written to a database and there is no live authentication.

## Suggested implementation order

1. Create a Supabase project under an account controlled by the school/project owner.
2. Review and apply `supabase/migrations/001_initial_school_schema.sql` to a fresh project.
3. Configure `.env.local` using `.env.example`.
4. Implement authentication and role-aware route protection.
5. Connect student registration and the student directory.
6. Add staff, class, subject and academic-session management.
7. Build the parent portal with least-privilege access. Teacher portal access is currently disabled.
8. Add audit logging and test Row Level Security with separate accounts.

Do not put a Supabase service-role key in frontend code or in a `NEXT_PUBLIC_` variable. Do not use real student information until the school has authorized the project and access controls have been tested.
