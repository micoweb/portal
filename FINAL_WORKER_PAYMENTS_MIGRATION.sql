-- MICOMATE FINAL WORKER PAYMENTS / RECEIPTS / WAYBILL / PAYROLL PRIVACY
-- Run ONLY in the MICOMATE CENTRAL Supabase project after taking a backup.
-- This migration does not alter Books Corner or Tecwise databases.

-- 1) Payment evidence, linked to the exact payroll snapshot.
create table if not exists public.mimo_payroll_payments (
  id uuid primary key default gen_random_uuid(),
  payroll_item_id uuid not null unique references public.mimo_payroll_items(id) on delete restrict,
  employee_id uuid not null references public.mimo_employees(id) on delete restrict,
  amount numeric(12,2) not null check (amount >= 0),
  payment_date date not null default current_date,
  payment_reference text,
  receipt_path text not null,
  recorded_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists mimo_payroll_payments_employee_date_idx
  on public.mimo_payroll_payments(employee_id, payment_date desc);

alter table public.mimo_payroll_payments enable row level security;
drop policy if exists mimo_payroll_payments_admin_all on public.mimo_payroll_payments;
create policy mimo_payroll_payments_admin_all on public.mimo_payroll_payments
  for all to authenticated using (public.mimo_is_admin()) with check (public.mimo_is_admin());
drop policy if exists mimo_payroll_payments_worker_read on public.mimo_payroll_payments;
create policy mimo_payroll_payments_worker_read on public.mimo_payroll_payments
  for select to authenticated using (
    employee_id in (select id from public.mimo_employees where auth_user_id = auth.uid() and active = true)
  );
grant select, insert, update, delete on public.mimo_payroll_payments to authenticated;

-- Private receipt bucket. Workers can read only receipts in their own employee folder.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('payroll-receipts','payroll-receipts',false,8388608,array['application/pdf','image/jpeg','image/png'])
on conflict (id) do update set public=false, file_size_limit=8388608,
  allowed_mime_types=array['application/pdf','image/jpeg','image/png'];

drop policy if exists mimo_payroll_receipt_admin_insert on storage.objects;
create policy mimo_payroll_receipt_admin_insert on storage.objects
  for insert to authenticated with check (bucket_id='payroll-receipts' and public.mimo_is_admin());
drop policy if exists mimo_payroll_receipt_admin_read on storage.objects;
create policy mimo_payroll_receipt_admin_read on storage.objects
  for select to authenticated using (bucket_id='payroll-receipts' and public.mimo_is_admin());
drop policy if exists mimo_payroll_receipt_admin_delete on storage.objects;
create policy mimo_payroll_receipt_admin_delete on storage.objects
  for delete to authenticated using (bucket_id='payroll-receipts' and public.mimo_is_admin());
drop policy if exists mimo_payroll_receipt_worker_read on storage.objects;
create policy mimo_payroll_receipt_worker_read on storage.objects
  for select to authenticated using (
    bucket_id='payroll-receipts'
    and (storage.foldername(name))[1] in (
      select id::text from public.mimo_employees where auth_user_id=auth.uid() and active=true
    )
  );

-- 2) Keep internal profit, commission rate and pending-cost details out of worker-readable payroll data.
create or replace view public.mimo_worker_payroll
with (security_barrier=true) as
select p.id, p.employee_id, p.month_key, p.month_start, p.worked_days, p.order_count,
       p.monthly_base, p.daily_rate, p.order_rate, p.commission_total, p.overtime_total,
       p.overtime_hours, p.bonus, p.deductions, p.gross_pay, p.net_pay, p.status,
       p.paid_at, p.created_at, p.updated_at
from public.mimo_payroll_items p
where p.employee_id in (
  select e.id from public.mimo_employees e where e.auth_user_id=auth.uid() and e.active=true
);
revoke all on public.mimo_worker_payroll from public;
grant select on public.mimo_worker_payroll to authenticated;

-- The underlying payroll table must not be directly selectable by workers.
-- Admins read it through the checked SECURITY DEFINER RPC below; workers use the safe view above.
revoke select on public.mimo_payroll_items from authenticated;
create or replace function public.mimo_admin_payroll_items()
returns jsonb language plpgsql stable security definer set search_path=public,auth as $$
declare result jsonb;
begin
  if auth.uid() is null or not public.mimo_is_admin() then
    raise exception 'Administrator access required';
  end if;
  select coalesce(jsonb_agg(to_jsonb(p) order by p.month_start desc), '[]'::jsonb)
    into result from public.mimo_payroll_items p;
  return result;
end; $$;
revoke all on function public.mimo_admin_payroll_items() from public;
grant execute on function public.mimo_admin_payroll_items() to authenticated;

-- 3) Record the bank payment, attach the receipt, add one finance expense and lock the paysheet atomically.
create or replace function public.mimo_record_payroll_payment(
  p_payroll_item_id uuid,
  p_receipt_path text,
  p_payment_reference text default null,
  p_payment_date date default current_date
) returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare r public.mimo_payroll_items%rowtype; v_employee public.mimo_employees%rowtype;
        v_payment_id uuid; v_expense_id uuid;
begin
  if auth.uid() is null or not public.mimo_is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_receipt_path is null or length(trim(p_receipt_path))=0 then
    raise exception 'Bank receipt is required';
  end if;
  select * into r from public.mimo_payroll_items where id=p_payroll_item_id for update;
  if not found then raise exception 'Payroll record not found'; end if;
  if r.status='Paid' then raise exception 'This payroll has already been paid'; end if;
  select * into v_employee from public.mimo_employees where id=r.employee_id;
  if split_part(p_receipt_path,'/',1) <> v_employee.id::text
     or split_part(p_receipt_path,'/',2) <> r.id::text then
    raise exception 'Receipt path does not match this employee and paysheet';
  end if;
  insert into public.mimo_expenses(expense_date,category,description,amount,website_code,actor)
  values(p_payment_date,'Worker Salary','Salary payment: '||v_employee.full_name||' · '||r.month_key,r.net_pay,null,auth.uid())
  returning id into v_expense_id;
  insert into public.mimo_payroll_payments(payroll_item_id,employee_id,amount,payment_date,payment_reference,receipt_path,recorded_by)
  values(r.id,r.employee_id,r.net_pay,p_payment_date,nullif(trim(p_payment_reference),''),p_receipt_path,auth.uid())
  returning id into v_payment_id;
  update public.mimo_payroll_items set status='Paid',paid_at=(p_payment_date::timestamp at time zone 'UTC'),
    paid_by=auth.uid(),expense_id=v_expense_id,updated_at=now() where id=r.id;
  return jsonb_build_object('ok',true,'payment_id',v_payment_id,'expense_id',v_expense_id,'status','Paid');
end; $$;
revoke all on function public.mimo_record_payroll_payment(uuid,text,text,date) from public;
grant execute on function public.mimo_record_payroll_payment(uuid,text,text,date) to authenticated;

-- 4) Worker can update a waybill only on an order already assigned to their own employee record.
alter table public.mimo_orders add column if not exists waybill_updated_at timestamptz;
alter table public.mimo_orders add column if not exists waybill_entered_by uuid references auth.users(id);
create or replace function public.mimo_worker_set_waybill(p_order_id uuid, p_waybill_number text)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare e public.mimo_employees%rowtype; o public.mimo_orders%rowtype; v_waybill text;
begin
  if auth.uid() is null then raise exception 'Login required'; end if;
  select * into e from public.mimo_employees where auth_user_id=auth.uid() and active=true;
  if not found then raise exception 'Active worker profile not found'; end if;
  v_waybill := nullif(trim(p_waybill_number),'');
  if v_waybill is null then raise exception 'Waybill number is required'; end if;
  select * into o from public.mimo_orders where id=p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if not (o.assigned_employee=e.id or upper(trim(coalesce(o.worker_code,'')))=upper(trim(coalesce(e.worker_code,'')))) then
    raise exception 'You can update waybills only for your assigned orders';
  end if;
  if exists(select 1 from public.mimo_orders x where x.waybill_number=v_waybill and x.id<>p_order_id) then
    raise exception 'This waybill number is already used by another order';
  end if;
  update public.mimo_orders set waybill_number=v_waybill,waybill_updated_at=now(),waybill_entered_by=auth.uid()
    where id=p_order_id;
  return jsonb_build_object('ok',true,'order_id',p_order_id,'waybill_number',v_waybill);
end; $$;
revoke all on function public.mimo_worker_set_waybill(uuid,text) from public;
grant execute on function public.mimo_worker_set_waybill(uuid,text) to authenticated;

-- NOTE: worker-facing app must query mimo_worker_payroll, never mimo_payroll_items.

-- 5) Hide employee commission percentage at the database privilege level.
create or replace view public.mimo_worker_profile
with (security_barrier=true) as
select e.id,e.full_name,e.worker_code,e.phone,e.role,e.monthly_salary,e.active,
       e.auth_user_id,e.created_at,e.daily_rate,e.monthly_order_target,e.business_code
from public.mimo_employees e
where e.auth_user_id=auth.uid() and e.active=true;
revoke all on public.mimo_worker_profile from public;
grant select on public.mimo_worker_profile to authenticated;

revoke select on public.mimo_employees from authenticated;
grant select (id,full_name,worker_code,phone,role,monthly_salary,active,auth_user_id,created_at,daily_rate,monthly_order_target,business_code)
  on public.mimo_employees to authenticated;
create or replace function public.mimo_admin_employees()
returns jsonb language plpgsql stable security definer set search_path=public,auth as $$
declare result jsonb;
begin
  if auth.uid() is null or not public.mimo_is_admin() then raise exception 'Administrator access required'; end if;
  select coalesce(jsonb_agg(to_jsonb(e) order by e.full_name), '[]'::jsonb) into result
  from public.mimo_employees e;
  return result;
end; $$;
revoke all on function public.mimo_admin_employees() from public;
grant execute on function public.mimo_admin_employees() to authenticated;

-- Replace the old no-receipt salary RPC so all paid records must pass through receipt-backed payment.
revoke all on function public.mimo_pay_worker_salary(uuid) from authenticated;

-- Worker can see an order assigned by the dedicated employee relation or its structured worker_code column.
-- It does not depend on text inside the Excel description.
drop policy if exists mimo_worker_order_read on public.mimo_orders;
create policy mimo_worker_order_read on public.mimo_orders for select to authenticated using (
  assigned_employee in (select id from public.mimo_employees where auth_user_id=auth.uid() and active=true)
  or upper(trim(coalesce(worker_code,''))) in (
    select upper(trim(coalesce(worker_code,''))) from public.mimo_employees
    where auth_user_id=auth.uid() and active=true and worker_code is not null
  )
);
-- Permit safe key/status predicates for Admin UPDATE statements without exposing payroll amounts.
grant select (id,status) on public.mimo_payroll_items to authenticated;
