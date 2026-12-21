-- Synthetic fixture only. Run in a fresh session. No production rows or user sessions.
-- Role and branch are constants. The predicate is evaluated separately from foreign keys.
begin;
create temp table v9_class_documents(id int,branch_id int,year_start int,status text,unique(id,branch_id,year_start));
create temp table students(id int,branch_id int,unique(id,branch_id));
create temp table v9_class_enrollments(document_id int,branch_id int,year_start int,student_id int,foreign key(document_id,branch_id,year_start) references pg_temp.v9_class_documents(id,branch_id,year_start),foreign key(student_id,branch_id) references pg_temp.students(id,branch_id));
insert into pg_temp.v9_class_documents values(1,11,2026,'active'),(2,12,2026,'active'),(3,21,2026,'active'),(4,11,2025,'active');
insert into pg_temp.students values(1,11),(2,12),(3,21);
alter table pg_temp.v9_class_enrollments enable row level security;
create policy v9_class_enrollments_insert on pg_temp.v9_class_enrollments for insert with check (false);
-- Keep the role, branch and document status rules. Bind both fields to the enrollment.
alter policy v9_class_enrollments_insert on pg_temp.v9_class_enrollments
with check (
  (select 'methodologist'::text) = 'methodologist'
  and v9_class_enrollments.branch_id = (select 11)
  and exists (
    select 1 from pg_temp.v9_class_documents d
    where d.id = v9_class_enrollments.document_id
      and d.branch_id = v9_class_enrollments.branch_id
      and d.year_start = v9_class_enrollments.year_start
      and d.status in ('draft','active')
  )
);

do $$ declare predicate text; accepted int[]; begin
 select pol.polname into predicate from pg_policy pol where pol.polrelid='pg_temp.v9_class_enrollments'::regclass;
 if predicate is distinct from 'v9_class_enrollments_insert' then raise exception 'policy missing'; end if;
 select pg_get_expr(polwithcheck,polrelid) into predicate from pg_policy where polrelid='pg_temp.v9_class_enrollments'::regclass;
 execute 'select array_agg(document_id) from (values (1,11,2026),(2,11,2026),(3,11,2026),(4,11,2026),(2,12,2026)) as v9_class_enrollments(document_id,branch_id,year_start) where '||predicate into accepted;
 if accepted is distinct from array[1] then raise exception 'unexpected policy result %',accepted; end if;
for i in 2..4 loop
 begin insert into pg_temp.v9_class_enrollments values(i,11,2026,1);raise exception 'document';exception when foreign_key_violation then null;end;
end loop;
for i in 2..3 loop
 begin insert into pg_temp.v9_class_enrollments values(1,11,2026,i);raise exception 'student';exception when foreign_key_violation then null;end;
end loop;
insert into pg_temp.v9_class_enrollments values(1,11,2026,1);
end $$;
select count(*) accepted from pg_temp.v9_class_enrollments;
rollback;
