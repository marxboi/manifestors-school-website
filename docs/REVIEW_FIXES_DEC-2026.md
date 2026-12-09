# Code review and correction notes — Manifestors School

## Review scope
Reviewed the uploaded `manifestors-school-website-complete.zip`, including the administrator modules, Supabase helpers, API routes, SQL migrations and setup documentation.

## Confirmed issues

### 1. Subjects could be created, but not assigned to classes
The previous code had a `subjects` table and a subject CRUD screen, but it did not include a `class_subjects` relationship table or a user interface for assigning a subject to a class. The teacher-assignment screen is not the same thing: it assigns a teacher to a class/subject.

**Correction:** Added `components/admin/class-subjects-module.tsx`, a new **Class subjects** tab, and migration `005_class_subjects.sql`.

### 2. Results did not enforce the class curriculum in the interface
The results screen loaded every subject in the school regardless of the selected class.

**Correction:** Results now show only subjects mapped to the selected class. For teachers, that list is further restricted to their own teacher assignments.

### 3. Deleting a subject could remove dependent academic records
The original schema used cascading deletes from subjects into teacher assignments and results. That could remove historical records when a subject was deleted.

**Correction:** Migration 005 changes those subject foreign keys to `ON DELETE RESTRICT`, prevents removal of a class-subject mapping while teacher assignments or results depend on it, and prevents deleting a subject while it is assigned to a class.

### 4. Student deletion could destroy linked school history
The student directory exposed a permanent delete action. The existing schema uses cascading foreign keys for attendance, results, fee payments and parent/student links, so deleting a student could remove related historical records.

**Correction:** Removed the permanent-delete action from the student directory. Student records are retained and should be updated to `inactive`, `graduated` or `transferred`. Migration 006 adds a database trigger that rejects hard deletion even if a delete request bypasses the UI.

### 5. Project documentation did not match the current application
The README still described the app as a prototype with fictional student data and a demo portal, despite the current code containing Supabase-backed modules and authentication.

**Correction:** Updated the README and setup guide to describe the current code and include migrations 005 and 006.

## Files changed
- `components/admin/class-subjects-module.tsx` — new class-to-subject assignment screen.
- `components/admin/classes-subjects-module.tsx` — adds the Class subjects tab.
- `components/admin/results-module.tsx` — filters subjects by selected class and teacher assignment.
- `supabase/migrations/005_class_subjects.sql` — creates the mapping table, RLS policies, integrity checks and restrictive foreign keys.
- `supabase/migrations/006_student_record_retention.sql` — prevents hard deletion of student records.
- `docs/SETUP_GUIDE.md` — updates migration order and setup sequence.
- `docs/SECURITY_AUDIT.md` — updates migration guidance.
- `README.md` — removes stale prototype wording.

## Database migration instructions
For the existing Supabase project, if migrations 001–004 have already been applied successfully, run **only the new migrations**:

`supabase/migrations/005_class_subjects.sql`, followed by `supabase/migrations/006_student_record_retention.sql`.

Do not rerun migrations 001–004 just for this update. Back up the database before applying schema changes to a live school environment.

## Verification limits
The ZIP contents and local import paths were checked. A full TypeScript check and Next.js production build could not be completed in this environment because `node_modules` is intentionally absent and the npm cache does not contain all packages for an offline install. After extracting the update on the development PC, run:

- `npm install`
- `npm run lint`
- `npm run build`

Resolve any reported error before deploying. Both new database migrations must be applied before opening the new Class subjects tab or the updated Results module.
