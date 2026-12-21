create or replace function private.v9_protect_group_members()
returns trigger language plpgsql set search_path='' as $guard$
declare
  blocked jsonb;
  changed boolean := new.kind is distinct from old.kind or new.elective_id is distinct from old.elective_id;
  removed smallint[];
begin
  select array_agg(n) into removed from unnest(array[1,2,3,4]::smallint[]) n
    where (cardinality(old.grade_targets)=0 or n=any(old.grade_targets))
      and cardinality(new.grade_targets)>0 and not n=any(new.grade_targets);
  if not changed and removed is null then return new; end if;
  with members as (
    select student_id from public.v9_regular_selections where group_id=old.id
    union
    select student_id from public.v9_olympiad_assignments where group_id=old.id
  )
  select jsonb_agg(distinct m.student_id) into blocked
  from members m
  join public.v9_schedule_documents d on d.id=old.document_id
  left join public.v9_class_enrollments e on e.student_id=m.student_id and e.branch_id=d.branch_id and e.year_start=d.year_start
  left join public.v9_class_documents c on c.id=e.document_id
  where changed or c.grade is null or c.grade=any(removed);
  if blocked is not null then
    raise exception using errcode='P9003',message='Изменение группы затрагивает участников.',detail=blocked::text;
  end if;
  return new;
end;
$guard$;
create trigger v9_protect_group_members before update of kind,elective_id,grade_targets
on public.v9_schedule_groups for each row execute function private.v9_protect_group_members();

-- Hold the group until the assignment is committed so a concurrent edit sees it.
CREATE OR REPLACE FUNCTION private.v9_guard_olympiad_assignment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a record; g record; y record; gr smallint;
begin
 if tg_op='DELETE' then a:=old; else a:=new; end if;
 if auth.uid() is null or private.my_role() is distinct from 'methodologist' or private.my_branch_id() is distinct from a.branch_id then raise exception 'Нет прав'; end if;
 select * into y from public.v9_academic_years where branch_id=a.branch_id and year_start=a.year_start for update;
 if not found or y.status<>'active' then raise exception 'Учебный год не активен'; end if;
 if tg_op='DELETE' then return old; end if;
 select sg.kind,sg.grade_targets into g from public.v9_schedule_groups sg join public.v9_schedule_documents d on d.id=sg.document_id where sg.id=a.group_id and sg.branch_id=a.branch_id and d.branch_id=a.branch_id and d.year_start=a.year_start and d.status='active' for share of sg;
 if not found or g.kind<>'olympiad' then raise exception 'Группа олимпиады не найдена'; end if;
 select d.grade into gr from public.v9_class_enrollments e join public.v9_class_documents d on d.id=e.document_id join public.students s on s.id=e.student_id join public.profiles p on p.user_id=s.user_id where e.student_id=a.student_id and e.branch_id=a.branch_id and e.year_start=a.year_start and p.is_active and p.role='student' and p.branch_id=a.branch_id;
 if not found or (cardinality(g.grade_targets)>0 and not gr=any(g.grade_targets)) then raise exception 'Ученик не соответствует параллели или не имеет активного доступа'; end if;
 if exists(select 1 from public.v9_olympiad_assignments o join public.v9_schedule_sessions s on s.group_id=o.group_id join public.v9_schedule_sessions t on t.group_id=a.group_id and t.weekday=s.weekday and t.time_from<s.time_to and s.time_from<t.time_to where o.student_id=a.student_id and o.branch_id=a.branch_id and o.year_start=a.year_start) then raise exception 'Пересечение с другой назначенной олимпиадой'; end if;
 new.assigned_at=now();new.confirmed_at=null;return new;
end $function$
;
