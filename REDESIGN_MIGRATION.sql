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
