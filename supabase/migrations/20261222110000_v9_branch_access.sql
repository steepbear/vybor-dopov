CREATE OR REPLACE FUNCTION private.my_organization_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select o.id from public.profiles p left join public.branches b on b.id=p.branch_id join public.organizations o on o.id=coalesce(p.organization_id,b.organization_id) where p.user_id=(select auth.uid()) and p.is_active and o.is_active
 and (p.role not in ('methodologist','student') or (b.is_active and b.organization_id=o.id))
 and (p.role='organization_admin' or private.organization_licensed(o.id))
$function$;
