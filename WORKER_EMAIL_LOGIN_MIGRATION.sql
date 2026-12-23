-- MICOMATE CENTRAL ONLY: Email + Password worker login.
-- Back up first. Do NOT run this in Books Corner or Tecwise projects.

begin;

-- Store the worker's login email separately from the contact phone number.
alter table public.mimo_employees
  add column if not exists email text;

update public.mimo_employees
set email = lower(btrim(email))
where email is not null;

-- A normalized unique index prevents one login email being assigned to multiple employees.
do $$
begin
  if exists (
    select 1
    from public.mimo_employees
    where email is not null and btrim(email) <> ''
    group by lower(btrim(email))
    having count(*) > 1
  ) then
    raise exception 'Duplicate worker emails already exist in public.mimo_employees. Resolve duplicates before applying this migration.';
  end if;
end $$;

create unique index if not exists mimo_employees_email_normalized_uidx
  on public.mimo_employees (lower(btrim(email)))
  where email is not null and btrim(email) <> '';

-- Edge Function uses the server-only service_role key. These are the minimum
-- table privileges required for admin-profile verification, employee lookup/link,
-- and worker-profile upsert. RLS remains enabled for normal client roles.
grant usage on schema public to service_role;
grant select, insert, update on table public.profiles to service_role;
grant select, update on table public.mimo_employees to service_role;

commit;

-- Verify after running:
-- select column_name from information_schema.columns
-- where table_schema='public' and table_name='mimo_employees' and column_name='email';
-- select grantee, table_name, privilege_type from information_schema.role_table_grants
-- where table_schema='public' and grantee='service_role'
--   and table_name in ('profiles','mimo_employees') order by table_name, privilege_type;
