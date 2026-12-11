-- Manifestors School: controlled result release and parent-specific fee visibility.
-- Apply after migrations 001-008. Existing results remain unpublished until an admin releases them.

alter table public.results
  add column if not exists is_published boolean not null default false;

create index if not exists idx_results_parent_published
  on public.results (school_id, student_id, term_id)
  where is_published = true;

drop policy if exists "parents read child results" on public.results;
drop policy if exists "parents read published child results" on public.results;
create policy "parents read published child results"
  on public.results
  for select
  to authenticated
  using (
    is_published = true
    and public.is_parent_of(student_id)
  );

-- A parent may see general school fees and fee structures for classes
-- attended by their own linked children, but not unrelated class fee schedules.
drop policy if exists "parents read fee structures" on public.fee_structures;
drop policy if exists "parents read relevant fee structures" on public.fee_structures;
create policy "parents read relevant fee structures"
  on public.fee_structures
  for select
  to authenticated
  using (
    public.has_school_role(school_id, array['parent'])
    and exists (
      select 1
      from public.parent_student_links psl
      join public.students st
        on st.id = psl.student_id
       and st.school_id = psl.school_id
      where psl.parent_user_id = auth.uid()
        and psl.school_id = fee_structures.school_id
        and (
          fee_structures.class_id is null
          or st.class_id = fee_structures.class_id
        )
    )
  );
