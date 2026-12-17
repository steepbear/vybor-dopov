create table public.v9_regular_selections (
 student_id uuid not null references public.students(id) on delete cascade,
 group_id uuid not null references public.v9_schedule_groups(id) on delete cascade,
 branch_id uuid not null references public.branches(id),
 year_start smallint not null,
 created_at timestamptz not null default now(),
 primary key(student_id,group_id)
);
alter table public.v9_regular_selections enable row level security;
revoke all on public.v9_regular_selections from public,anon,authenticated;
grant select on public.v9_regular_selections to authenticated;
create policy v9_regular_read on public.v9_regular_selections for select to authenticated using (
 branch_id=(select private.my_branch_id()) and ((select private.my_role())='methodologist' or ((select private.my_role())='student' and student_id=(select private.my_student_id()))));
create trigger v9_audit_regular_selections after insert or delete or update on public.v9_regular_selections for each row execute function private.audit_row();

create function private.v9_student_workspace_impl(p_groups uuid[],p_document_id uuid,p_expected uuid[]) returns jsonb
language plpgsql security definer set search_path='' as $$
declare sid uuid; bid uuid; y record; c record; d record; selected_ids uuid[]; allowed_ids uuid[]; result_groups jsonb; can_edit boolean; msg text;
begin
 if auth.uid() is null or private.my_role() is distinct from 'student' then raise exception 'Нет доступа' using errcode='42501'; end if;
 sid:=private.my_student_id(); bid:=private.my_branch_id();
 if sid is null or bid is null then raise exception 'Учётная запись ученика не найдена'; end if;
 -- Serialize with academic-year operations and simultaneous saves.
 select ay.* into y from public.v9_academic_years ay where ay.branch_id=bid and ay.status='active' for update;
 if not found then return jsonb_build_object('editable',false,'groups','[]'::jsonb,'selected','[]'::jsonb,'message','Нет активного учебного года.'); end if;
 perform 1 from public.students s where s.id=sid and s.branch_id=bid and s.user_id=auth.uid() for update;
 if not found then raise exception 'Учётная запись ученика не найдена'; end if;
 select cd.* into c from public.v9_class_enrollments ce join public.v9_class_documents cd on cd.id=ce.document_id and cd.branch_id=ce.branch_id and cd.year_start=ce.year_start where ce.student_id=sid and ce.branch_id=bid and ce.year_start=y.year_start;
 if not found then return jsonb_build_object('editable',false,'year_start',y.year_start,'groups','[]'::jsonb,'selected','[]'::jsonb,'message','Вы ещё не распределены в класс. Обратитесь к методологу.'); end if;
 select sd.* into d from public.v9_schedule_documents sd where sd.branch_id=bid and sd.year_start=y.year_start and sd.status='active' for update;
 if not found then return jsonb_build_object('editable',false,'year_start',y.year_start,'grade',c.grade,'class_letter',c.class_letter,'groups','[]'::jsonb,'selected','[]'::jsonb,'message','Расписание пока не опубликовано.'); end if;
 can_edit:=(clock_timestamp() at time zone 'Europe/Moscow')::date<=d.selection_deadline;
 select coalesce(array_agg(g.id order by g.id),'{}'::uuid[]) into allowed_ids from public.v9_schedule_groups g where g.document_id=d.id and g.branch_id=bid and (cardinality(g.grade_targets)=0 or c.grade=any(g.grade_targets)) and exists(select 1 from public.v9_schedule_sessions s where s.group_id=g.id) and (g.kind='regular' or (g.kind='olympiad' and exists(select 1 from public.v9_olympiad_assignments a where a.group_id=g.id and a.student_id=sid and a.branch_id=bid and a.year_start=y.year_start)));
 select coalesce(array_agg(id order by id),'{}'::uuid[]) into selected_ids from (select s.group_id id from public.v9_regular_selections s where s.student_id=sid and s.branch_id=bid and s.year_start=y.year_start and s.group_id=any(allowed_ids) union select a.group_id from public.v9_olympiad_assignments a where a.student_id=sid and a.branch_id=bid and a.year_start=y.year_start and a.confirmed_at is not null and a.group_id=any(allowed_ids)) q;
 if p_groups is not null then
 if not can_edit or p_document_id is distinct from d.id then raise exception 'Выбор закрыт или расписание изменилось. Обновите страницу'; end if;
 if p_expected is null or not (p_expected @> selected_ids and selected_ids @> p_expected) then raise exception 'Выбор изменился. Обновите страницу'; end if;
 if array_position(p_groups,null) is not null or not (p_groups <@ allowed_ids) then raise exception 'Группа недоступна'; end if;
 if exists(select 1 from public.v9_schedule_sessions a join public.v9_schedule_sessions b on a.group_id<b.group_id and a.weekday=b.weekday and a.time_from<b.time_to and b.time_from<a.time_to where a.group_id=any(p_groups) and b.group_id=any(p_groups)) then raise exception 'Выбранные занятия пересекаются'; end if;
 delete from public.v9_regular_selections s where s.student_id=sid and s.branch_id=bid and s.year_start=y.year_start and not(s.group_id=any(p_groups));
 insert into public.v9_regular_selections(student_id,group_id,branch_id,year_start) select sid,g.id,bid,y.year_start from public.v9_schedule_groups g where g.id=any(p_groups) and g.kind='regular' on conflict do nothing;
 update public.v9_olympiad_assignments a set confirmed_at=case when a.group_id=any(p_groups) then clock_timestamp() else null end where a.student_id=sid and a.branch_id=bid and a.year_start=y.year_start and a.group_id=any(allowed_ids) and (a.confirmed_at is not null) is distinct from (a.group_id=any(p_groups));
 select coalesce(array_agg(distinct x order by x),'{}'::uuid[]) into selected_ids from unnest(p_groups) x;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',g.id,'name',e.name,'group_name',g.group_name,'kind',g.kind,'sessions',(select coalesce(jsonb_agg(jsonb_build_object('weekday',s.weekday,'time_from',s.time_from,'time_to',s.time_to) order by s.weekday,s.time_from),'[]'::jsonb) from public.v9_schedule_sessions s where s.group_id=g.id)) order by e.name,g.group_name),'[]'::jsonb) into result_groups from public.v9_schedule_groups g join public.v9_electives e on e.id=g.elective_id and e.branch_id=bid where g.id=any(allowed_ids);
 return jsonb_build_object('editable',can_edit,'document_id',d.id,'year_start',y.year_start,'grade',c.grade,'class_letter',c.class_letter,'deadline',d.selection_deadline,'groups',result_groups,'selected',to_jsonb(selected_ids),'message',case when not can_edit then 'Срок выбора завершён. Расписание доступно для просмотра.' else null end);
end $$;
revoke all on function private.v9_student_workspace_impl(uuid[],uuid,uuid[]) from public,anon,authenticated;
grant execute on function private.v9_student_workspace_impl(uuid[],uuid,uuid[]) to authenticated;
create function public.v9_student_workspace(p_groups uuid[] default null,p_document_id uuid default null,p_expected uuid[] default null) returns jsonb language sql security invoker set search_path='' as $$ select private.v9_student_workspace_impl(p_groups,p_document_id,p_expected) $$;
revoke all on function public.v9_student_workspace(uuid[],uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.v9_student_workspace(uuid[],uuid,uuid[]) to authenticated;