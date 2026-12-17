-- Promotions, configurable toppings, monthly sales notes, and sales snapshots.

alter table public.products
  add column if not exists promo_price integer,
  add column if not exists toppings jsonb not null default '[]'::jsonb;

alter table public.products
  drop constraint if exists products_promo_price_check;
alter table public.products
  add constraint products_promo_price_check
  check (promo_price is null or (promo_price > 0 and promo_price < price));

alter table public.products
  drop constraint if exists products_toppings_array_check;
alter table public.products
  add constraint products_toppings_array_check
  check (jsonb_typeof(toppings) = 'array');

alter table public.transaction_items
  add column if not exists toppings jsonb not null default '[]'::jsonb;

alter table public.transaction_items
  drop constraint if exists transaction_items_toppings_array_check;
alter table public.transaction_items
  add constraint transaction_items_toppings_array_check
  check (jsonb_typeof(toppings) = 'array');

create table if not exists public.monthly_sales_notes (
  month date primary key check (month = date_trunc('month', month)::date),
  note text not null default '' check (char_length(note) <= 5000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.monthly_sales_notes enable row level security;
drop policy if exists "Admins can view monthly sales notes" on public.monthly_sales_notes;
drop policy if exists "Admins can create monthly sales notes" on public.monthly_sales_notes;
drop policy if exists "Admins can update monthly sales notes" on public.monthly_sales_notes;
create policy "Admins can view monthly sales notes" on public.monthly_sales_notes
  for select to authenticated using (public.is_admin());
create policy "Admins can create monthly sales notes" on public.monthly_sales_notes
  for insert to authenticated with check (public.is_admin());
create policy "Admins can update monthly sales notes" on public.monthly_sales_notes
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

grant select, insert, update on public.monthly_sales_notes to authenticated;

create index if not exists transaction_items_product_id_idx
  on public.transaction_items (product_id);

create or replace function public.get_best_sellers()
returns table(product_id uuid, sold_quantity bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select items.product_id, sum(items.quantity)::bigint as sold_quantity
    from public.transaction_items as items
    join public.transactions as sales on sales.id = items.transaction_id
    where sales.status = 'completed' and items.product_id is not null
    group by items.product_id
    order by sold_quantity desc
    limit 3;
$$;

revoke all on function public.get_best_sellers() from public;
grant execute on function public.get_best_sellers() to anon, authenticated;

create or replace function public.place_order(p_items jsonb, p_customer_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_entry jsonb;
  v_product_id uuid;
  v_quantity integer;
  v_product record;
  v_topping_ids jsonb;
  v_selected_toppings jsonb;
  v_topping_count integer;
  v_extra_total bigint;
  v_base_price bigint;
  v_unit_price bigint;
  v_total bigint := 0;
  v_subtotal bigint;
  v_name text := trim(coalesce(p_customer_name, ''));
begin
  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) < 1
     or jsonb_array_length(p_items) > 30 then
    raise exception 'Order must contain between 1 and 30 items' using errcode = '22023';
  end if;

  if length(v_name) < 2 or length(v_name) > 80 or v_name ~ '[[:cntrl:]]' then
    raise exception 'Customer name must contain 2 to 80 printable characters' using errcode = '22023';
  end if;

  insert into public.transactions (created_by, customer_name, note, status, total_amount)
  values ((select auth.uid()), v_name, '', 'pending', 0)
  returning id into v_order_id;

  for v_entry in
    select entry from jsonb_array_elements(p_items) as entries(entry)
  loop
    v_product_id := (v_entry->>'product_id')::uuid;
    v_quantity := (v_entry->>'quantity')::integer;
    if v_quantity < 1 or v_quantity > 99 then
      raise exception 'Item quantity must be between 1 and 99' using errcode = '22023';
    end if;

    select p.id, p.name, p.price, p.promo_price, p.toppings
      into v_product
      from public.products p
      where p.id = v_product_id and p.is_active
      for share;

    if not found then
      raise exception 'Product is unavailable' using errcode = '22023';
    end if;

    v_topping_ids := coalesce(v_entry->'topping_ids', '[]'::jsonb);
    if jsonb_typeof(v_topping_ids) is distinct from 'array' then
      raise exception 'Topping choices are invalid' using errcode = '22023';
    end if;
    if jsonb_array_length(v_topping_ids) > 10 then
      raise exception 'Topping choices are invalid' using errcode = '22023';
    end if;
    if jsonb_array_length(v_topping_ids) <> (
      select count(distinct value) from jsonb_array_elements_text(v_topping_ids) as ids(value)
    ) then
      raise exception 'Topping choices must be unique' using errcode = '22023';
    end if;

    select coalesce(
        jsonb_agg(jsonb_build_object('id', option->>'id', 'name', option->>'name', 'price', (option->>'price')::integer)),
        '[]'::jsonb
      )
      into v_selected_toppings
      from jsonb_array_elements(v_product.toppings) as options(option)
      where option->>'id' in (select jsonb_array_elements_text(v_topping_ids));

    v_topping_count := jsonb_array_length(v_selected_toppings);
    if v_topping_count <> jsonb_array_length(v_topping_ids) then
      raise exception 'A selected topping is unavailable' using errcode = '22023';
    end if;

    select coalesce(sum((option->>'price')::bigint), 0)
      into v_extra_total
      from jsonb_array_elements(v_selected_toppings) as options(option);

    v_base_price := coalesce(v_product.promo_price, v_product.price);
    v_unit_price := v_base_price + v_extra_total;
    v_subtotal := v_unit_price * v_quantity;
    v_total := v_total + v_subtotal;
    if v_total > 2147483647 then
      raise exception 'Order total exceeds supported range' using errcode = '22003';
    end if;

    insert into public.transaction_items
      (transaction_id, product_id, product_name, quantity, unit_price, toppings)
    values
      (v_order_id, v_product.id, v_product.name, v_quantity, v_unit_price::integer, v_selected_toppings);
  end loop;

  update public.transactions
    set total_amount = v_total::integer
    where id = v_order_id;

  return v_order_id;
end;
$$;

revoke all on function public.place_order(jsonb, text) from public;
grant execute on function public.place_order(jsonb, text) to anon, authenticated;
