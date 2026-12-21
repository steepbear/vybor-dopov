-- Keep the role, branch and document status rules. Bind both fields to the enrollment.
alter policy v9_class_enrollments_insert on public.v9_class_enrollments
with check (
  (select private.my_role()) = 'methodologist'
  and v9_class_enrollments.branch_id = (select private.my_branch_id())
  and exists (
    select 1 from public.v9_class_documents d
    where d.id = v9_class_enrollments.document_id
      and d.branch_id = v9_class_enrollments.branch_id
      and d.year_start = v9_class_enrollments.year_start
      and d.status in ('draft','active')
  )
);
