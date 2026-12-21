-- Apply after v9_regular_selections. Keep all existing selections.
alter table public.v9_regular_selections
  drop constraint v9_regular_selections_group_id_fkey,
  add constraint v9_regular_selections_group_id_fkey
    foreign key (group_id) references public.v9_schedule_groups(id) on delete restrict;
