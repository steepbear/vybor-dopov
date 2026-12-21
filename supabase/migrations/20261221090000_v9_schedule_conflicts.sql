CREATE OR REPLACE FUNCTION public.v9_save_schedule_group(p_document_id uuid, p_elective_id uuid, p_name text, p_kind text, p_grade_targets smallint[], p_slots jsonb, p_group_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare d record; v_group_id uuid; v_count integer;
begin
  select id,branch_id,status,selection_deadline into d
  from public.v9_schedule_documents where id = p_document_id for update;
  if not found or (select private.my_role()) is distinct from 'methodologist'
     or (select private.my_branch_id()) is distinct from d.branch_id then
    raise exception 'Документ не найден или нет прав';
  end if;
  if d.status = 'finished' then
    raise exception 'Изменение расписания заблокировано';
  end if;
  if p_kind not in ('regular','olympiad')
     or p_name is null or char_length(btrim(p_name)) not between 1 and 60
     or not exists(select 1 from public.v9_electives e where e.id = p_elective_id and e.branch_id = d.branch_id)
     or p_grade_targets is null or not (p_grade_targets <@ array[1,2,3,4]::smallint[])
     or array_position(p_grade_targets,null) is not null then
    raise exception 'Некорректное направление, тип, название или параллели';
  end if;
  if p_slots is null or jsonb_typeof(p_slots) <> 'array'
     or jsonb_array_length(p_slots) not between 1 and 10 then
    raise exception 'Укажите от 1 до 10 занятий';
  end if;
  select count(*) into v_count from (
    select distinct x.weekday,x.slot_id
    from jsonb_to_recordset(p_slots) as x(weekday smallint,slot_id smallint)
    join public.time_slots t on t.id=x.slot_id
    where x.weekday between 1 and 5
  ) valid;
  if v_count <> jsonb_array_length(p_slots) then
    raise exception 'Есть повторяющиеся или недопустимые занятия';
  end if;
  if p_group_id is null then
    insert into public.v9_schedule_groups(document_id,branch_id,elective_id,group_name,kind,grade_targets)
    values(d.id,d.branch_id,p_elective_id,btrim(p_name),p_kind,p_grade_targets)
    returning id into v_group_id;
  else
    update public.v9_schedule_groups
    set elective_id=p_elective_id,group_name=btrim(p_name),kind=p_kind,grade_targets=p_grade_targets
    where id=p_group_id and document_id=d.id
    returning id into v_group_id;
    if v_group_id is null then raise exception 'Группа не найдена в документе'; end if;
    -- A rename does not rewrite the timetable.
    if (select count(*) from public.v9_schedule_sessions where group_id=v_group_id)=v_count
       and not exists (
         select x.weekday,x.slot_id from jsonb_to_recordset(p_slots) x(weekday smallint,slot_id smallint)
         except select weekday,slot_id from public.v9_schedule_sessions where group_id=v_group_id
       ) then return v_group_id; end if;
    delete from public.v9_schedule_sessions where group_id=v_group_id;
  end if;
  insert into public.v9_schedule_sessions(group_id,weekday,slot_id,time_from,time_to)
  select v_group_id,x.weekday,x.slot_id,t.time_from,t.time_to
  from jsonb_to_recordset(p_slots) as x(weekday smallint,slot_id smallint)
  join public.time_slots t on t.id=x.slot_id;
  return v_group_id;
end;
$function$
;
-- Lock the same document as student saves. Check all changed slots together.
create or replace function private.v9_check_schedule_conflicts()
returns trigger language plpgsql set search_path='' as $body$
declare conflicts jsonb;
begin
  perform d.id from public.v9_schedule_documents d
  where exists (select 1 from changed_slots x join public.v9_schedule_groups g on g.id=x.group_id where g.document_id=d.id)
  order by d.id for update;

  with members as (
    select group_id,student_id from public.v9_regular_selections
    union
    select group_id,student_id from public.v9_olympiad_assignments where confirmed_at is not null
  ), hits as (
    select distinct a.student_id,s.group_id,s.weekday,s.time_from,s.time_to
    from changed_slots x
    join public.v9_schedule_groups g on g.id=x.group_id
    join members a on a.group_id=g.id
    join members b on b.student_id=a.student_id and b.group_id<>g.id
    join public.v9_schedule_groups h on h.id=b.group_id and h.document_id=g.document_id
    join public.v9_schedule_sessions s on s.group_id=h.id and s.weekday=x.weekday
      and x.time_from<s.time_to and s.time_from<x.time_to
  )
  select jsonb_agg(hits) into conflicts from hits;
  if conflicts is not null then
    raise exception using errcode='P9002',message='Невозможно сохранить расписание. Обнаружены пересечения занятий.',detail=conflicts::text;
  end if;
  return null;
end;
$body$;
create trigger v9_conflicts_insert after insert on public.v9_schedule_sessions
referencing new table as changed_slots for each statement execute function private.v9_check_schedule_conflicts();
create trigger v9_conflicts_update after update on public.v9_schedule_sessions
referencing new table as changed_slots for each statement execute function private.v9_check_schedule_conflicts();
