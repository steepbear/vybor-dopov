-- Compare the proposed scope helper to the role matrix without real accounts.
with fixtures as (
 select role,account_on,org_on,branch_on,licensed
 from (values ('methodologist'),('student'),('organization_admin')) roles(role)
 cross join (values(true),(false)) a(account_on)
 cross join (values(true),(false)) o(org_on)
 cross join (values(true),(false)) b(branch_on)
 cross join (values(true),(false)) l(licensed)
), checks as (
 select f.*, (select id from lateral (
  with profiles as (select 1 user_id,f.role,f.account_on is_active,
   case when f.role='organization_admin' then 10 end organization_id,
   case when f.role<>'organization_admin' then 20 end branch_id),
  branches as (select 20 id,10 organization_id,f.branch_on is_active),
  organizations as (select 10 id,f.org_on is_active)
 
 select o.id from profiles p left join branches b on b.id=p.branch_id join organizations o on o.id=coalesce(p.organization_id,b.organization_id) where p.user_id=1 and p.is_active and o.is_active
 and (p.role not in ('methodologist','student') or (b.is_active and b.organization_id=o.id))
 and (p.role='organization_admin' or f.licensed)

 ) scope) is not null actual,
 (account_on and org_on and (role='organization_admin' or (branch_on and licensed))) expected
 from fixtures f
)
select count(*) cases,count(*) filter(where actual<>expected) mismatches from checks;
