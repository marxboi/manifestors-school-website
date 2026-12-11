-- Run after supabase_stub.sql on a plain Postgres (it fakes Supabase auth). Needs migrations 001-009 applied first.
\set ON_ERROR_STOP on
-- fixtures (as superuser)
insert into auth.users(id,email) values
 ('a0000000-0000-0000-0000-000000000001','admin@s1'),('a0000000-0000-0000-0000-000000000002','teacher@s1'),
 ('a0000000-0000-0000-0000-000000000003','teacher2@s1'),('a0000000-0000-0000-0000-000000000004','parent@s1'),
 ('a0000000-0000-0000-0000-000000000005','admin@s2'),('a0000000-0000-0000-0000-000000000006','parent2@s1');
insert into profiles(id,full_name,email) select id,email,email from auth.users;
insert into schools(id,name) values ('b0000000-0000-0000-0000-000000000001','S1'),('b0000000-0000-0000-0000-000000000002','S2');
insert into school_memberships(school_id,user_id,role) values
 ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','admin'),
 ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000002','teacher'),
 ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000003','teacher'),
 ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000004','parent'),
 ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000006','parent'),
 ('b0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000005','admin');
insert into classes(id,school_id,name) values
 ('c0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','Primary 1'),
 ('c0000000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000001','Primary 2'),
 ('c0000000-0000-0000-0000-000000000003','b0000000-0000-0000-0000-000000000002','Other School Class');
insert into students(id,school_id,admission_number,first_name,last_name,class_id) values
 ('d0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','A1','Ada','One','c0000000-0000-0000-0000-000000000001'),
 ('d0000000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000001','A2','Bayo','Two','c0000000-0000-0000-0000-000000000002'),
 ('d0000000-0000-0000-0000-000000000003','b0000000-0000-0000-0000-000000000001','A3','Chidi','Three','c0000000-0000-0000-0000-000000000001'),
 ('d0000000-0000-0000-0000-000000000004','b0000000-0000-0000-0000-000000000001','A4','Dara','Four','c0000000-0000-0000-0000-000000000001'),
 ('d0000000-0000-0000-0000-000000000005','b0000000-0000-0000-0000-000000000001','A5','Efe','Five','c0000000-0000-0000-0000-000000000001');
insert into parent_student_links(school_id,parent_user_id,student_id) values
 ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000004','d0000000-0000-0000-0000-000000000001'),
 ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000006','d0000000-0000-0000-0000-000000000002');
insert into subjects(id,school_id,name) values
 ('e0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','Maths'),
 ('e0000000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000001','English');
insert into academic_sessions(id,school_id,name,is_current) values ('f0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','2026/2027',true),
 ('f0000000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000002','S2 session',true);
insert into terms(id,school_id,session_id,name,is_current) values ('f1000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000001','First Term',true);
insert into attendance_records(school_id,student_id,class_id,attendance_date,status) values
 ('b0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001',current_date,'present');
insert into results(school_id,student_id,class_id,subject_id,term_id,ca_score,exam_score,is_published) values
 ('b0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','f1000000-0000-0000-0000-000000000001',30,50,true);
insert into teachers(id,school_id,user_id,full_name) values
 ('90000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000002','Teacher One'),
 ('90000000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000003','Teacher Two');
-- Teacher One: Primary 1, Maths only.  Teacher Two: nothing assigned.
insert into teacher_assignments(school_id,teacher_id,class_id,subject_id) values
 ('b0000000-0000-0000-0000-000000000001','90000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001');

create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u, false); execute 'set role authenticated'; end $$;
create or replace function pg_temp.expect_denied(sql text, label text) returns void language plpgsql as $$
declare ok boolean := false; n bigint; begin
  begin execute sql; get diagnostics n = row_count;
        if lower(left(trim(sql),6)) in ('update','delete') and n = 0 then ok := true; end if;
  exception when others then ok := true; end;
  if not ok then raise exception 'FAIL (should be denied): %', label; end if;
  raise notice 'PASS denied: %', label; end $$;
create or replace function pg_temp.expect_count(sql text, want int, label text) returns void language plpgsql as $$
declare got int; begin execute 'select count(*) from ('||sql||') q' into got;
  if got <> want then raise exception 'FAIL %: got % want %', label, got, want; end if;
  raise notice 'PASS count=%: %', want, label; end $$;
grant execute on all functions in schema pg_temp to public;

-- ===== teacher one
select pg_temp.as_user('a0000000-0000-0000-0000-000000000002');
select pg_temp.expect_count('select 1 from students', 0, 'teacher portal is disabled');
select pg_temp.expect_count('select 1 from teachers', 0, 'teacher cannot read staff records');
select pg_temp.expect_count('select 1 from teacher_assignments', 0, 'teacher cannot read assignments');
select pg_temp.expect_count('select 1 from fee_payments', 0, 'teacher sees no fees');
select pg_temp.expect_count('select 1 from audit_log', 0, 'teacher sees no audit log');
select pg_temp.expect_count('select 1 from school_memberships', 1, 'teacher sees only own membership');
select pg_temp.expect_denied($$insert into attendance_records(school_id,student_id,class_id,attendance_date,status) values ('b0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001',current_date,'present')$$, 'teacher cannot mark attendance');
select pg_temp.expect_denied($$insert into attendance_records(school_id,student_id,class_id,attendance_date,status) values ('b0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000002','c0000000-0000-0000-0000-000000000002',current_date,'present')$$, 'attendance in unassigned class');
select pg_temp.expect_denied($$insert into attendance_records(school_id,student_id,class_id,attendance_date,status) values ('b0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001',current_date+1,'present')$$, 'future-dated attendance');
select pg_temp.expect_denied($$insert into results(school_id,student_id,class_id,subject_id,term_id,ca_score,exam_score) values ('b0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','f1000000-0000-0000-0000-000000000001',30,50)$$, 'teacher cannot enter results');
select pg_temp.expect_denied($$update students set first_name='Hacked'$$, 'teacher editing students');
select pg_temp.expect_denied($$update teacher_assignments set class_id='c0000000-0000-0000-0000-000000000002'$$, 'teacher self-reassigning');
select pg_temp.expect_denied($$select public.is_assigned_teacher('c0000000-0000-0000-0000-000000000001')$$, 'teacher assignment helper is not executable');
select pg_temp.expect_denied($$insert into school_memberships(school_id,user_id,role) values ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000002','admin')$$, 'teacher self-promoting to admin');
reset role;

-- ===== teacher two (nothing assigned)
select pg_temp.as_user('a0000000-0000-0000-0000-000000000003');
select pg_temp.expect_count('select 1 from students', 0, 'unassigned teacher sees no students');
select pg_temp.expect_count('select 1 from teacher_assignments', 0, 'unassigned teacher cannot read assignments');
select pg_temp.expect_count('select 1 from attendance_records', 0, 'unassigned teacher sees no attendance');
reset role;

-- ===== parent one (child d..01)
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
select pg_temp.expect_count('select 1 from students', 1, 'parent sees only own child');
select pg_temp.expect_count('select 1 from attendance_records', 1, 'parent sees child attendance');
select pg_temp.expect_count('select 1 from results', 1, 'parent sees published child results');
select pg_temp.expect_denied($$insert into attendance_records(school_id,student_id,class_id,attendance_date,status) values ('b0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001',current_date-1,'present')$$, 'parent writing attendance');
select pg_temp.expect_denied($$update results set ca_score=40$$, 'parent editing results');
select pg_temp.expect_count('select 1 from school_memberships', 1, 'parent cannot list other members');
reset role;

-- ===== parent two must not see child one's data
select pg_temp.as_user('a0000000-0000-0000-0000-000000000006');
select pg_temp.expect_count('select 1 from attendance_records', 0, 'other parent sees nothing of child one');
select pg_temp.expect_count('select 1 from results', 0, 'other parent sees no results of child one');
reset role;

-- Only published results are visible to the linked parent.
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
update results set is_published = false
where student_id = 'd0000000-0000-0000-0000-000000000001';
reset role;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
select pg_temp.expect_count('select 1 from results', 0, 'parent cannot see unpublished results');
reset role;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
update results set is_published = true
where student_id = 'd0000000-0000-0000-0000-000000000001';
reset role;

-- ===== admin S1
select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
select pg_temp.expect_count('select 1 from students', 5, 'admin sees all own-school students');
insert into fee_structures(school_id,session_id,name,amount) values ('b0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000001','Tuition',150000);
insert into fee_structures(school_id,session_id,class_id,name,amount) values ('b0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000002','Primary 2 levy',10000);
insert into fee_payments(school_id,student_id,session_id,amount,method) values ('b0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000001',50000,'transfer');
\echo PASS admin records fees
select pg_temp.expect_count('select 1 from audit_log where table_name = ''fee_payments''', 1, 'payment is audit-logged');
select pg_temp.expect_denied($$insert into audit_log(table_name,action) values ('x','y')$$, 'admin forging audit log');
select pg_temp.expect_denied($$insert into fee_payments(school_id,student_id,session_id,amount) values ('b0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000002',10)$$, 'payment using another school''s session');
select pg_temp.expect_denied($$insert into fee_payments(school_id,student_id,session_id,amount) values ('b0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','f0000000-0000-0000-0000-000000000001',-5)$$, 'negative payment');
insert into attendance_records(school_id,student_id,class_id,attendance_date,status) values
 ('b0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000003','c0000000-0000-0000-0000-000000000001',current_date,'present');
insert into results(school_id,student_id,class_id,subject_id,term_id,ca_score,exam_score) values
 ('b0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000004','c0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','f1000000-0000-0000-0000-000000000001',30,50);
insert into fee_payments(school_id,student_id,session_id,amount,method) values
 ('b0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000005','f0000000-0000-0000-0000-000000000001',1000,'transfer');
select pg_temp.expect_denied($$delete from students where id='d0000000-0000-0000-0000-000000000003'$$, 'student with attendance cannot be deleted');
select pg_temp.expect_denied($$delete from students where id='d0000000-0000-0000-0000-000000000004'$$, 'student with results cannot be deleted');
select pg_temp.expect_denied($$delete from students where id='d0000000-0000-0000-0000-000000000005'$$, 'student with fees cannot be deleted');
select pg_temp.expect_denied($$update students set school_id='b0000000-0000-0000-0000-000000000002' where id='d0000000-0000-0000-0000-000000000001'$$, 'moving student to another school');
select pg_temp.expect_count('select 1 from profiles', 5, 'admin reads only own-school profiles (not the other school admin)');
select set_current_term('f1000000-0000-0000-0000-000000000001');
\echo PASS set_current_term works
reset role;

-- parent can see fees for own child, not teachers
select pg_temp.as_user('a0000000-0000-0000-0000-000000000004');
select pg_temp.expect_count('select 1 from fee_payments', 1, 'parent sees own child payment');
select pg_temp.expect_count('select 1 from fee_structures', 1, 'parent sees fee structure');
reset role;

-- ===== admin of the OTHER school
select pg_temp.as_user('a0000000-0000-0000-0000-000000000005');
select pg_temp.expect_count('select 1 from students', 0, 'other-school admin sees no students');
select pg_temp.expect_count('select 1 from fee_payments', 0, 'other-school admin sees no payments');
select pg_temp.expect_count('select 1 from results', 0, 'other-school admin sees no results');
select pg_temp.expect_count('select 1 from audit_log', 0, 'other-school admin sees no audit log');
select pg_temp.expect_denied($$insert into classes(school_id,name) values ('b0000000-0000-0000-0000-000000000001','Injected')$$, 'cross-school class insert');
reset role;

-- ===== anonymous
set role anon;
select pg_temp.expect_denied('select * from students', 'anon reading students');
select pg_temp.expect_denied('select * from fee_payments', 'anon reading payments');
reset role;

select pg_temp.as_user('a0000000-0000-0000-0000-000000000001');
delete from students where id='d0000000-0000-0000-0000-000000000002';
select pg_temp.expect_count('select 1 from students where id=''d0000000-0000-0000-0000-000000000002''', 0, 'student without history can be deleted');
select pg_temp.expect_count('select 1 from parent_student_links where student_id=''d0000000-0000-0000-0000-000000000002''', 0, 'deleting student removes parent link');
reset role;
\echo ALL RLS TESTS PASSED
