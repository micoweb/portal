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
