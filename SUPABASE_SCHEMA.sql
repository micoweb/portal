-- MICOMATE CENTRAL BUSINESS OS — RUN ONLY in the MICOMATE Supabase project.
-- Review the owner UUID below before executing. Never run this in Books Corner or Tecwise.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default 'MICOMATE User',
  role text not null default 'worker' check (role in ('admin','worker')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.profiles add column if not exists active boolean not null default true;
-- Existing MICOMATE owner profile promotion. Verify this UUID is still the owner before running.
insert into public.profiles(id,full_name,role) values
('f75aa5ec-2279-46fb-a68f-feee01fbaf4a','MICOMATE Administrator','admin')
on conflict(id) do update set role='admin',active=true;

create or replace function public.mimo_is_staff() returns boolean
language sql stable security definer set search_path=public,auth as $$
 select exists(select 1 from public.profiles where id=auth.uid() and active=true);
$$;
create or replace function public.mimo_is_admin() returns boolean
language sql stable security definer set search_path=public,auth as $$
 select exists(select 1 from public.profiles where id=auth.uid() and active=true and role='admin');
$$;
revoke all on function public.mimo_is_staff() from public;
revoke all on function public.mimo_is_admin() from public;
grant execute on function public.mimo_is_staff() to authenticated;
grant execute on function public.mimo_is_admin() to authenticated;

create table if not exists public.mimo_websites(id uuid primary key default gen_random_uuid(),name text not null,code text unique not null,domain text not null,created_at timestamptz not null default now());
insert into public.mimo_websites(name,code,domain) values('Books Corner','BC','bookscorner.lk'),('Tecwise','TW','tecwise.lk') on conflict(code) do nothing;

create table if not exists public.mimo_employees(
 id uuid primary key default gen_random_uuid(),full_name text not null,worker_code text unique,phone text,role text not null default 'Worker',monthly_salary numeric(12,2) not null default 0,active boolean not null default true,auth_user_id uuid unique references auth.users(id) on delete set null,created_at timestamptz not null default now()
);
alter table public.mimo_employees add column if not exists auth_user_id uuid unique references auth.users(id) on delete set null;

create table if not exists public.mimo_products(id uuid primary key default gen_random_uuid(),sku text unique,name text not null,category text,image_url text,unit text not null default 'pcs',stock integer not null default 0 check(stock>=0),reorder_level integer not null default 5,unit_cost numeric(12,2) not null default 0,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create table if not exists public.mimo_package_recipes(id uuid primary key default gen_random_uuid(),name text not null,code text unique,description text,selling_price numeric(12,2) not null default 0,active boolean not null default true,created_at timestamptz not null default now());
alter table public.mimo_package_recipes add column if not exists image_url text;

-- Books Corner MICOMATE stock ledger (separate from storefront products).
create table if not exists public.bc_stock_items(
 id uuid primary key default gen_random_uuid(),sku text unique,name text not null,category text,description text,cost_price numeric(12,2) not null default 0,selling_price numeric(12,2) not null default 0,quantity integer not null default 0 check(quantity>=0),min_stock integer not null default 5,image_url text,is_active boolean not null default true,created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create table if not exists public.bc_stock_movements(
 id uuid primary key default gen_random_uuid(),item_id uuid not null references public.bc_stock_items(id),movement_type text not null check(movement_type in('opening','restock','sale','adjustment','damage','return','out_of_stock')),quantity_change integer not null,quantity_before integer not null,quantity_after integer not null,unit_cost numeric(12,2) not null default 0,note text,reference_no text,created_by uuid references auth.users(id),created_at timestamptz not null default now()
);

create table if not exists public.mimo_recipe_items(id uuid primary key default gen_random_uuid(),recipe_id uuid not null references public.mimo_package_recipes(id) on delete cascade,product_id uuid references public.mimo_products(id),quantity integer not null check(quantity>0));
alter table public.mimo_recipe_items alter column product_id drop not null;
alter table public.mimo_recipe_items add column if not exists stock_item_id uuid references public.bc_stock_items(id) on delete restrict;
create unique index if not exists mimo_recipe_stock_item_unique on public.mimo_recipe_items(recipe_id,stock_item_id) where stock_item_id is not null;

create table if not exists public.mimo_orders(
 id uuid primary key default gen_random_uuid(),source text not null default 'Manual' check(source in('Books Corner','Tecwise','Manual')),waybill_number text unique,order_no text,customer_name text,customer_phone text,customer_secondary_phone text,customer_address text,customer_email text,cod numeric(12,2) not null default 0,destination_city text,weight numeric(10,3),description text,remark text,worker_code text,recipe_id uuid references public.mimo_package_recipes(id),assigned_employee uuid references public.mimo_employees(id),stock_deducted boolean not null default false,created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index if not exists mimo_orders_assigned_employee_idx on public.mimo_orders(assigned_employee);
create table if not exists public.mimo_inventory_movements(id uuid primary key default gen_random_uuid(),product_id uuid not null references public.mimo_products(id),movement_type text not null,quantity integer not null check(quantity>0),reference text,notes text,actor uuid references auth.users(id),created_at timestamptz not null default now());
-- Older installations constrained movement_type before PURCHASE was introduced.
do $$ declare c record; begin
 for c in select conname from pg_constraint where conrelid='public.mimo_inventory_movements'::regclass and contype='c' and pg_get_constraintdef(oid) ilike '%movement_type%' loop
  execute format('alter table public.mimo_inventory_movements drop constraint %I',c.conname);
 end loop;
 alter table public.mimo_inventory_movements add constraint mimo_inventory_movements_type_check check(movement_type in('IN','OUT','ADJUST','RETURN','PURCHASE'));
end $$;
create table if not exists public.mimo_attendance(id uuid primary key default gen_random_uuid(),employee_id uuid not null references public.mimo_employees(id) on delete cascade,work_date date not null default current_date,check_in timestamptz,check_out timestamptz,status text not null default 'Present',notes text,created_at timestamptz not null default now(),unique(employee_id,work_date));
create table if not exists public.mimo_expenses(id uuid primary key default gen_random_uuid(),expense_date date not null default current_date,category text not null,description text,amount numeric(12,2) not null check(amount>=0),website_code text,actor uuid references auth.users(id),created_at timestamptz not null default now());
create table if not exists public.mimo_returns(id uuid primary key default gen_random_uuid(),waybill_number text,product_id uuid references public.mimo_products(id),quantity integer not null default 1 check(quantity>0),reason text,restocked boolean not null default false,created_at timestamptz not null default now(),actor uuid references auth.users(id));
create table if not exists public.mimo_audit_logs(id uuid primary key default gen_random_uuid(),actor uuid references auth.users(id),action text not null,entity text,entity_id text,details jsonb not null default '{}'::jsonb,created_at timestamptz not null default now());

-- Compatibility: old assignments can no longer deduct inventory. Keep RPC name for older clients.
create or replace function public.mimo_assign_package(p_order_id uuid,p_recipe_id uuid,p_employee_id uuid default null)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare r public.mimo_package_recipes;
begin
 if not public.mimo_is_admin() then raise exception 'Not authorised'; end if;
 select * into r from public.mimo_package_recipes where id=p_recipe_id and active=true;
 if not found then raise exception 'Active package recipe not found'; end if;
 update public.mimo_orders set recipe_id=p_recipe_id,assigned_employee=p_employee_id,stock_deducted=false,updated_at=now() where id=p_order_id;
 if not found then raise exception 'Order not found'; end if;
 insert into public.mimo_audit_logs(actor,action,entity,entity_id,details) values(auth.uid(),'ASSIGN_PACKAGE','order',p_order_id::text,jsonb_build_object('recipe_id',p_recipe_id,'employee_id',p_employee_id,'stock_deducted',false));
 return jsonb_build_object('success',true,'recipe',r.name,'stock_deducted',false);
end; $$;
revoke all on function public.mimo_assign_package(uuid,uuid,uuid) from public;
grant execute on function public.mimo_assign_package(uuid,uuid,uuid) to authenticated;

-- Admin-only writes; workers can read only their assigned orders and own employee row.
-- Remove earlier policies on these MICOMATE operational tables so old permissive policies cannot override this access model.
do $$ declare t text; pol record; begin
 foreach t in array array['mimo_websites','mimo_employees','mimo_products','mimo_package_recipes','mimo_recipe_items','mimo_orders','mimo_inventory_movements','mimo_attendance','mimo_expenses','mimo_returns','mimo_audit_logs','bc_stock_items','bc_stock_movements'] loop
  execute format('alter table public.%I enable row level security',t);
  for pol in select policyname from pg_policies where schemaname='public' and tablename=t loop
   execute format('drop policy %I on public.%I',pol.policyname,t);
  end loop;
  execute format('create policy mimo_admin_all on public.%I for all to authenticated using (public.mimo_is_admin()) with check (public.mimo_is_admin())',t);
 end loop;
end $$;
drop policy if exists mimo_worker_employee_read on public.mimo_employees;
create policy mimo_worker_employee_read on public.mimo_employees for select to authenticated using(auth_user_id=auth.uid());
drop policy if exists mimo_worker_order_read on public.mimo_orders;
create policy mimo_worker_order_read on public.mimo_orders for select to authenticated using(assigned_employee in(select id from public.mimo_employees where auth_user_id=auth.uid() and active=true));
drop policy if exists mimo_staff_recipe_read on public.mimo_package_recipes;
create policy mimo_staff_recipe_read on public.mimo_package_recipes for select to authenticated using(public.mimo_is_staff());
drop policy if exists mimo_staff_recipe_items_read on public.mimo_recipe_items;
create policy mimo_staff_recipe_items_read on public.mimo_recipe_items for select to authenticated using(public.mimo_is_staff());
alter table public.profiles enable row level security;
do $$ declare pol record; begin
 for pol in select policyname from pg_policies where schemaname='public' and tablename='profiles' loop
  execute format('drop policy %I on public.profiles',pol.policyname);
 end loop;
end $$;
create policy mimo_profile_read on public.profiles for select to authenticated using(id=auth.uid() or public.mimo_is_admin());
create policy mimo_profile_admin_update on public.profiles for update to authenticated using(public.mimo_is_admin()) with check(public.mimo_is_admin());

grant usage on schema public to authenticated;
grant select,update on public.profiles to authenticated;
grant select,insert,update,delete on public.mimo_websites,public.mimo_employees,public.mimo_products,public.mimo_package_recipes,public.mimo_recipe_items,public.mimo_orders,public.mimo_inventory_movements,public.mimo_attendance,public.mimo_expenses,public.mimo_returns,public.mimo_audit_logs,public.bc_stock_items,public.bc_stock_movements to authenticated;

-- Recipe images and stock images. Public read; authenticated admin writes only.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('recipe-images','recipe-images',true,2097152,array['image/jpeg','image/png','image/webp']),
('stock-images','stock-images',true,1048576,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true;
-- Remove older bucket-specific policies for these buckets before applying admin-only writes.
do $$ declare pol record; begin
 for pol in select policyname from pg_policies where schemaname='storage' and tablename='objects' and ((coalesce(qual,'')||coalesce(with_check,'')) ilike '%stock-images%' or (coalesce(qual,'')||coalesce(with_check,'')) ilike '%recipe-images%') loop
  execute format('drop policy %I on storage.objects',pol.policyname);
 end loop;
end $$;
drop policy if exists mimo_recipe_image_read on storage.objects;
create policy mimo_recipe_image_read on storage.objects for select using(bucket_id in('recipe-images','stock-images'));
drop policy if exists mimo_recipe_image_admin_insert on storage.objects;
create policy mimo_recipe_image_admin_insert on storage.objects for insert to authenticated with check(bucket_id in('recipe-images','stock-images') and public.mimo_is_admin());
drop policy if exists mimo_recipe_image_admin_update on storage.objects;
create policy mimo_recipe_image_admin_update on storage.objects for update to authenticated using(bucket_id in('recipe-images','stock-images') and public.mimo_is_admin()) with check(bucket_id in('recipe-images','stock-images') and public.mimo_is_admin());
drop policy if exists mimo_recipe_image_admin_delete on storage.objects;
create policy mimo_recipe_image_admin_delete on storage.objects for delete to authenticated using(bucket_id in('recipe-images','stock-images') and public.mimo_is_admin());


-- Return parcel charge accounting (also available as standalone REDESIGN_MIGRATION.sql)

-- MICOMATE redesign migration: return courier charges are automatically recorded as expenses.
-- Run ONLY in the MICOMATE CENTRAL Supabase project after backing up the database.
alter table public.mimo_returns
  add column if not exists return_charge numeric(12,2) not null default 0
  check (return_charge >= 0);

create or replace function public.mimo_record_return_charge_expense()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_website_code text;
begin
  if coalesce(new.return_charge, 0) > 0 then
    select case
      when source = 'Books Corner' then 'BC'
      when source = 'Tecwise' then 'TW'
      else null
    end
    into v_website_code
    from public.mimo_orders
    where waybill_number = new.waybill_number
    limit 1;

    insert into public.mimo_expenses
      (expense_date, category, description, amount, website_code, actor)
    values
      (current_date, 'Return Parcel Charge',
       'Return courier charge · Waybill ' || coalesce(new.waybill_number, 'N/A') || ' · Return ID ' || new.id::text,
       new.return_charge, v_website_code, new.actor);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_mimo_return_charge_expense on public.mimo_returns;
create trigger trg_mimo_return_charge_expense
after insert on public.mimo_returns
for each row execute function public.mimo_record_return_charge_expense();


-- Apply PAYROLL_MIGRATION.sql after the base schema.


-- MICOMATE COMPLETE BUSINESS OS - FINAL PAYROLL / OVERTIME / PROFIT COMMISSION
-- Run ONLY in the MICOMATE CENTRAL Supabase project after taking a backup.
-- Do not run in Books Corner or Tecwise databases.

-- Employee-specific salary rules.
alter table public.mimo_employees add column if not exists daily_rate numeric(12,2) not null default 0 check (daily_rate >= 0);
alter table public.mimo_employees add column if not exists commission_rate numeric(5,2) not null default 0 check (commission_rate between 0 and 100);
alter table public.mimo_employees add column if not exists monthly_order_target integer not null default 0 check (monthly_order_target >= 0);
alter table public.mimo_employees add column if not exists business_code text not null default 'Both' check (business_code in ('BC','TW','Both'));

-- Delivery cost defaults are configured separately for each business.
create table if not exists public.mimo_business_settings (
  business_code text primary key check (business_code in ('BC','TW')),
  delivery_charge numeric(12,2) not null default 0 check (delivery_charge >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
insert into public.mimo_business_settings(business_code,delivery_charge)
values ('BC',0),('TW',0) on conflict (business_code) do nothing;

-- Optional order-level overrides. NULL delivery_cost means use business default.
alter table public.mimo_orders add column if not exists delivery_cost numeric(12,2) check (delivery_cost is null or delivery_cost >= 0);
alter table public.mimo_orders add column if not exists other_direct_costs numeric(12,2) not null default 0 check (other_direct_costs >= 0);

-- Overtime can be hourly or fixed-session. Only Approved rows enter payroll.
create table if not exists public.mimo_overtime (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.mimo_employees(id) on delete restrict,
  overtime_date date not null,
  start_time time not null,
  end_time time not null,
  hours numeric(8,2) not null check (hours > 0),
  pay_method text not null check (pay_method in ('hourly','fixed')),
  rate numeric(12,2) not null check (rate >= 0),
  amount numeric(12,2) not null check (amount >= 0),
  description text,
  status text not null default 'Pending' check (status in ('Pending','Approved','Rejected')),
  created_by uuid references auth.users(id),
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);
create index if not exists mimo_overtime_employee_date_idx on public.mimo_overtime(employee_id,overtime_date);

-- Payroll snapshot. Once Paid, the snapshot is immutable through the payment RPC.
create table if not exists public.mimo_payroll_items (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.mimo_employees(id) on delete restrict,
  month_key text not null check (month_key ~ '^\d{4}-\d{2}$'),
  month_start date not null,
  worked_days integer not null default 0 check (worked_days >= 0),
  order_count integer not null default 0 check (order_count >= 0),
  monthly_base numeric(12,2) not null default 0 check (monthly_base >= 0),
  daily_rate numeric(12,2) not null default 0 check (daily_rate >= 0),
  order_rate numeric(12,2) not null default 0 check (order_rate >= 0),
  actual_profit numeric(12,2) not null default 0,
  commission_rate numeric(5,2) not null default 0 check (commission_rate between 0 and 100),
  commission_total numeric(12,2) not null default 0 check (commission_total >= 0),
  overtime_total numeric(12,2) not null default 0 check (overtime_total >= 0),
  overtime_hours numeric(8,2) not null default 0 check (overtime_hours >= 0),
  profit_pending_count integer not null default 0 check (profit_pending_count >= 0),
  bonus numeric(12,2) not null default 0 check (bonus >= 0),
  deductions numeric(12,2) not null default 0 check (deductions >= 0),
  gross_pay numeric(12,2) not null default 0 check (gross_pay >= 0),
  net_pay numeric(12,2) not null default 0 check (net_pay >= 0),
  status text not null default 'Unpaid' check (status in ('Unpaid','Paid')),
  paid_at timestamptz,
  paid_by uuid references auth.users(id),
  expense_id uuid references public.mimo_expenses(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(employee_id,month_key),
  check (net_pay = gross_pay - deductions)
);
-- Upgrade existing payroll table safely.
alter table public.mimo_payroll_items add column if not exists actual_profit numeric(12,2) not null default 0;
alter table public.mimo_payroll_items add column if not exists commission_rate numeric(5,2) not null default 0;
alter table public.mimo_payroll_items add column if not exists commission_total numeric(12,2) not null default 0;
alter table public.mimo_payroll_items add column if not exists overtime_total numeric(12,2) not null default 0;
alter table public.mimo_payroll_items add column if not exists overtime_hours numeric(8,2) not null default 0;
alter table public.mimo_payroll_items add column if not exists profit_pending_count integer not null default 0;
create index if not exists mimo_payroll_month_idx on public.mimo_payroll_items(month_key);
create index if not exists mimo_payroll_employee_idx on public.mimo_payroll_items(employee_id);

-- Central delivery settings and payroll are admin-managed; workers can read their own payroll/overtime/attendance.
alter table public.mimo_business_settings enable row level security;
drop policy if exists mimo_business_settings_admin_all on public.mimo_business_settings;
create policy mimo_business_settings_admin_all on public.mimo_business_settings for all to authenticated using (public.mimo_is_admin()) with check (public.mimo_is_admin());

do $$ declare t text; begin
  foreach t in array array['mimo_overtime','mimo_payroll_items'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('drop policy if exists %I on public.%I','mimo_'||t||'_admin_all',t);
    execute format('create policy %I on public.%I for all to authenticated using (public.mimo_is_admin()) with check (public.mimo_is_admin())','mimo_'||t||'_admin_all',t);
  end loop;
end $$;
drop policy if exists mimo_worker_overtime_read on public.mimo_overtime;
create policy mimo_worker_overtime_read on public.mimo_overtime for select to authenticated using (employee_id in (select id from public.mimo_employees where auth_user_id=auth.uid() and active=true));
drop policy if exists mimo_worker_payroll_read on public.mimo_payroll_items;
create policy mimo_worker_payroll_read on public.mimo_payroll_items for select to authenticated using (employee_id in (select id from public.mimo_employees where auth_user_id=auth.uid() and active=true));
drop policy if exists mimo_worker_attendance_read on public.mimo_attendance;
create policy mimo_worker_attendance_read on public.mimo_attendance for select to authenticated using (employee_id in (select id from public.mimo_employees where auth_user_id=auth.uid() and active=true));
grant select,insert,update,delete on public.mimo_overtime,public.mimo_payroll_items,public.mimo_business_settings to authenticated;
grant select on public.mimo_attendance to authenticated;

-- Atomic and idempotent salary payment: one finance expense per payroll record.
create or replace function public.mimo_pay_worker_salary(p_payroll_item_id uuid)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare r public.mimo_payroll_items%rowtype; v_expense_id uuid; v_name text;
begin
  if auth.uid() is null or not public.mimo_is_admin() then raise exception 'Administrator access required'; end if;
  select * into r from public.mimo_payroll_items where id=p_payroll_item_id for update;
  if not found then raise exception 'Payroll record not found'; end if;
  if r.status='Paid' then return jsonb_build_object('ok',true,'already_paid',true,'expense_id',r.expense_id); end if;
  select full_name into v_name from public.mimo_employees where id=r.employee_id;
  insert into public.mimo_expenses(expense_date,category,description,amount,website_code,actor)
  values(current_date,'Worker Salary','Salary payment: '||coalesce(v_name,'Worker')||' · '||r.month_key,r.net_pay,null,auth.uid())
  returning id into v_expense_id;
  update public.mimo_payroll_items set status='Paid',paid_at=now(),paid_by=auth.uid(),expense_id=v_expense_id,updated_at=now() where id=r.id;
  return jsonb_build_object('ok',true,'expense_id',v_expense_id);
end; $$;
revoke all on function public.mimo_pay_worker_salary(uuid) from public;
grant execute on function public.mimo_pay_worker_salary(uuid) to authenticated;

-- Workers can only read their own linked employee profile and assigned orders; never write payroll/attendance.
drop policy if exists mimo_business_settings_staff_read on public.mimo_business_settings;
create policy mimo_business_settings_staff_read on public.mimo_business_settings for select to authenticated using (public.mimo_is_staff());
