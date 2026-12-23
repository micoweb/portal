-- MICOMATE CUSTOM WORKER PAYROLL MIGRATION
-- Run on the CENTRAL MICOMATE Supabase project only. Take a backup first.
alter table public.mimo_employees add column if not exists daily_rate numeric(12,2) not null default 0 check(daily_rate>=0);
alter table public.mimo_employees add column if not exists order_rate numeric(12,2) not null default 0 check(order_rate>=0);
alter table public.mimo_employees add column if not exists monthly_salary numeric(12,2) not null default 0;

create table if not exists public.mimo_payroll_items(
 id uuid primary key default gen_random_uuid(),
 employee_id uuid not null references public.mimo_employees(id) on delete restrict,
 month_key text not null check(month_key ~ '^\d{4}-\d{2}$'),
 month_start date not null,
 worked_days integer not null default 0 check(worked_days>=0),
 order_count integer not null default 0 check(order_count>=0),
 monthly_base numeric(12,2) not null default 0 check(monthly_base>=0),
 daily_rate numeric(12,2) not null default 0 check(daily_rate>=0),
 order_rate numeric(12,2) not null default 0 check(order_rate>=0),
 bonus numeric(12,2) not null default 0 check(bonus>=0),
 deductions numeric(12,2) not null default 0 check(deductions>=0),
 gross_pay numeric(12,2) not null default 0 check(gross_pay>=0),
 net_pay numeric(12,2) not null default 0 check(net_pay>=0),
 status text not null default 'Unpaid' check(status in('Unpaid','Paid')),
 paid_at timestamptz,
 paid_by uuid references auth.users(id),
 expense_id uuid references public.mimo_expenses(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(employee_id,month_key),
 check(net_pay = gross_pay - deductions)
);
create index if not exists mimo_payroll_month_idx on public.mimo_payroll_items(month_key);
create index if not exists mimo_payroll_employee_idx on public.mimo_payroll_items(employee_id);

alter table public.mimo_payroll_items enable row level security;
drop policy if exists mimo_payroll_admin_all on public.mimo_payroll_items;
create policy mimo_payroll_admin_all on public.mimo_payroll_items for all to authenticated using(public.mimo_is_admin()) with check(public.mimo_is_admin());
grant select,insert,update,delete on public.mimo_payroll_items to authenticated;

create or replace function public.mimo_pay_worker_salary(p_payroll_item_id uuid)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare r public.mimo_payroll_items%rowtype; v_expense_id uuid;
begin
 if auth.uid() is null or not public.mimo_is_admin() then raise exception 'Administrator access required'; end if;
 select * into r from public.mimo_payroll_items where id=p_payroll_item_id for update;
 if not found then raise exception 'Payroll record not found'; end if;
 if r.status='Paid' then return jsonb_build_object('ok',true,'already_paid',true,'expense_id',r.expense_id); end if;
 insert into public.mimo_expenses(expense_date,category,description,amount,website_code,actor)
 values(current_date,'Worker Salary', 'Salary: '||(select full_name from public.mimo_employees where id=r.employee_id)||' · '||r.month_key, r.net_pay, null, auth.uid()) returning id into v_expense_id;
 update public.mimo_payroll_items set status='Paid',paid_at=now(),paid_by=auth.uid(),expense_id=v_expense_id,updated_at=now() where id=r.id;
 return jsonb_build_object('ok',true,'expense_id',v_expense_id);
end; $$;
grant execute on function public.mimo_pay_worker_salary(uuid) to authenticated;
