# Components

- `layout/`: shared site chrome (top bar, header, footer).
- `sections/`: homepage sections (hero, about, programmes, mission/vision, features, contact).
- `ui/`: reusable interface elements and dialogs.

To edit a homepage section, open its matching file in `sections/`. To change the school's name, address, contact details, mission or vision, edit `data/school.ts`.

Apply migrations from `supabase/migrations/` in numeric order:
**001 → 002 → 003 → 004 → 005 → 006 → 007 → 008 → 009 → 010 → 011 → 012 → 013 → 014 → 015 → 016 → 017 → 018**.

These migrations establish the school database, security policies, parent portal, academic modules, verified online-payment groundwork, payment allocation and reconciliation, secure manual fee payments, standardized academic terms, and student departments.

For an existing database already migrated through 018, do not rerun these migrations. For a fresh database, apply all migrations in order, one at a time.
