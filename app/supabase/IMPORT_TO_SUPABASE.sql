-- Ayam Gunting Malaysia MVP schema for Supabase SQL Editor.
-- Review the whole script before importing into the intended project.
-- This combines migrations 0001 through 0005 in order.

-- Initial schema for the Ayam Gunting Malaysia application.
-- Apply with the Supabase SQL editor after reviewing the Sprint 2 data model.

create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  description text not null default '',
  price integer not null check (price >= 0),
  category text not null default 'Menu',
  emoji text not null default '🍗',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references auth.users(id) on delete set null,
  happened_at timestamptz not null default now(),
  status text not null default 'completed' check (status in ('completed', 'cancelled')),
  payment_method text,
  note text not null default '',
  total_amount integer not null default 0 check (total_amount >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.transaction_items (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price integer not null check (unit_price >= 0),
  subtotal integer generated always as (quantity * unit_price) stored
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users where user_id = (select auth.uid())
  );
$$;

alter table public.admin_users enable row level security;
alter table public.products enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_items enable row level security;

create policy "Admins can view admin list" on public.admin_users
  for select to authenticated using (public.is_admin());
create policy "Anyone can view active products" on public.products
  for select to anon, authenticated using (is_active or public.is_admin());
create policy "Admins can insert products" on public.products
  for insert to authenticated with check (public.is_admin());
create policy "Admins can update products" on public.products
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins can delete products" on public.products
  for delete to authenticated using (public.is_admin());
create policy "Admins can view transactions" on public.transactions
  for select to authenticated using (public.is_admin());
create policy "Admins can create transactions" on public.transactions
  for insert to authenticated with check (public.is_admin());
create policy "Admins can update transactions" on public.transactions
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins can view transaction items" on public.transaction_items
  for select to authenticated using (public.is_admin());
create policy "Admins can create transaction items" on public.transaction_items
  for insert to authenticated with check (public.is_admin());

grant usage on schema public to anon, authenticated;
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
grant select, insert, update on public.transactions to authenticated;
grant select, insert on public.transaction_items to authenticated;
grant select on public.admin_users to authenticated;

-- Migration 0002: MVP ordering and operations

-- Support guest pickup orders without exposing customer or transaction data to the public API.

alter table public.transactions
  add column if not exists customer_name text not null default '';

alter table public.transactions
  drop constraint if exists transactions_status_check;
alter table public.transactions
  add constraint transactions_status_check
  check (status in ('pending', 'completed', 'cancelled'));

drop policy if exists "Admins can create transactions" on public.transactions;
drop policy if exists "Admins can update transactions" on public.transactions;
drop policy if exists "Admins can create transaction items" on public.transaction_items;

revoke insert, update on public.transactions from anon, authenticated;
revoke insert, update, delete on public.transaction_items from anon, authenticated;

create index if not exists transactions_happened_at_idx
  on public.transactions (happened_at desc);
create index if not exists transactions_status_happened_at_idx
  on public.transactions (status, happened_at desc);
create index if not exists transaction_items_transaction_id_idx
  on public.transaction_items (transaction_id);

drop function if exists public.record_transaction(jsonb, text);

create or replace function public.place_order(p_items jsonb, p_customer_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_product_id uuid;
  v_quantity integer;
  v_product record;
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

  for v_product_id, v_quantity in
    select (entry->>'product_id')::uuid, (entry->>'quantity')::integer
    from jsonb_array_elements(p_items) as entries(entry)
  loop
    if v_quantity < 1 or v_quantity > 99 then
      raise exception 'Item quantity must be between 1 and 99' using errcode = '22023';
    end if;

    select p.id, p.name, p.price
      into v_product
      from public.products p
      where p.id = v_product_id and p.is_active
      for share;

    if not found then
      raise exception 'Product is unavailable' using errcode = '22023';
    end if;

    v_subtotal := v_product.price::bigint * v_quantity;
    v_total := v_total + v_subtotal;
    if v_total > 2147483647 then
      raise exception 'Order total exceeds supported range' using errcode = '22003';
    end if;

    insert into public.transaction_items
      (transaction_id, product_id, product_name, quantity, unit_price)
    values
      (v_order_id, v_product.id, v_product.name, v_quantity, v_product.price);
  end loop;

  update public.transactions
    set total_amount = v_total::integer
    where id = v_order_id;

  return v_order_id;
end;
$$;

revoke all on function public.place_order(jsonb, text) from public;
grant execute on function public.place_order(jsonb, text) to anon, authenticated;

create or replace function public.set_order_status(p_order_id uuid, p_status text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_status not in ('completed', 'cancelled') then
    raise exception 'Unsupported order status' using errcode = '22023';
  end if;

  update public.transactions
    set status = p_status
    where id = p_order_id and status = 'pending';

  return found;
end;
$$;

revoke all on function public.set_order_status(uuid, text) from public, anon;
grant execute on function public.set_order_status(uuid, text) to authenticated;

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

-- Migration 0004: expose only the data required for the bearer-token receipt page.
create or replace function public.get_order_receipt(p_order_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', orders.id,
    'customer_name', orders.customer_name,
    'status', orders.status,
    'total_amount', orders.total_amount,
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'name', items.product_name,
          'quantity', items.quantity,
          'unit_price', items.unit_price,
          'subtotal', items.subtotal,
          'toppings', items.toppings
        ) order by items.id
      )
      from public.transaction_items as items
      where items.transaction_id = orders.id
    ), '[]'::jsonb)
  )
  from public.transactions as orders
  where orders.id = p_order_id;
$$;

revoke all on function public.get_order_receipt(uuid) from public;
grant execute on function public.get_order_receipt(uuid) to anon, authenticated;

-- Migration 0005: return only product IDs from the public best-seller endpoint.
drop function if exists public.get_best_sellers();

create function public.get_best_sellers()
returns table(product_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select items.product_id
    from public.transaction_items as items
    join public.transactions as sales on sales.id = items.transaction_id
    where sales.status = 'completed' and items.product_id is not null
    group by items.product_id
    order by sum(items.quantity) desc
    limit 3;
$$;

revoke all on function public.get_best_sellers() from public;
grant execute on function public.get_best_sellers() to anon, authenticated;

-- Sample menu for a fresh install; fixed IDs keep this seed safe to re-run.
insert into public.products (id, name, description, price, category, emoji, is_active, toppings)
values
  ('00000000-0000-4000-8000-000000000001', 'Ayam Gunting', 'Ayam renyah berbumbu, dipotong praktis untuk dinikmati.', 15000, 'Favorit', '', true,
   '[{"id":"keju","name":"Keju parut","price":3000},{"id":"nori","name":"Rumput laut (nori)","price":2000},{"id":"bbq","name":"Bubuk BBQ","price":2000}]'::jsonb),
  ('00000000-0000-4000-8000-000000000002', 'Kentang Goreng', 'Kentang goreng keemasan dengan tekstur renyah.', 10000, 'Camilan', '', true,
   '[{"id":"keju","name":"Keju parut","price":3000},{"id":"nori","name":"Rumput laut (nori)","price":2000},{"id":"bbq","name":"Bubuk BBQ","price":2000}]'::jsonb),
  ('00000000-0000-4000-8000-000000000003', 'Chicken Ball', 'Bola ayam gurih untuk teman ngemil.', 12000, 'Camilan', '', true,
   '[{"id":"keju","name":"Keju parut","price":3000},{"id":"nori","name":"Rumput laut (nori)","price":2000},{"id":"bbq","name":"Bubuk BBQ","price":2000}]'::jsonb),
  ('00000000-0000-4000-8000-000000000004', 'Fire Chicken Wings', 'Sayap ayam dengan sensasi bumbu pedas.', 18000, 'Pedas', '', true,
   '[{"id":"keju","name":"Keju parut","price":3000},{"id":"nori","name":"Rumput laut (nori)","price":2000},{"id":"bbq","name":"Bubuk BBQ","price":2000}]'::jsonb)
on conflict (id) do nothing;
