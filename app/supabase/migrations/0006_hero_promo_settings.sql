-- Let admins choose and customize the single promotion shown in the storefront hero.
alter table public.products
  add column if not exists is_hero_featured boolean not null default false,
  add column if not exists hero_promo_label text not null default '',
  add column if not exists hero_promo_title text not null default '',
  add column if not exists hero_promo_description text not null default '',
  add column if not exists hero_promo_image text not null default '';

create unique index if not exists products_one_hero_promo_idx
  on public.products (is_hero_featured)
  where is_hero_featured;

do $constraints$
begin
  if not exists (select 1 from pg_constraint where conname = 'products_hero_promo_text_check') then
    alter table public.products add constraint products_hero_promo_text_check
      check (length(hero_promo_label) <= 40 and length(hero_promo_title) <= 100 and length(hero_promo_description) <= 240);
  end if;

  if not exists (select 1 from pg_constraint where conname = 'products_hero_promo_image_check') then
    alter table public.products add constraint products_hero_promo_image_check
      check (hero_promo_image in ('', '/images/ayam-gunting-hero.jpg', '/images/menu-fries.jpg', '/images/menu-chicken-ball.jpg', '/images/menu-fire-wings.jpg'));
  end if;
end;
$constraints$;

-- Keep the current most discounted active promotion featured on first rollout.
update public.products set is_hero_featured = false where is_hero_featured;
with hero_candidate as (
  select id
  from public.products
  where is_active and promo_price is not null and promo_price > 0 and promo_price < price
  order by (price - promo_price) desc, created_at asc
  limit 1
)
update public.products as product
set is_hero_featured = true
from hero_candidate
where product.id = hero_candidate.id;

create or replace function public.set_hero_promo(p_product_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_rows integer;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can choose the storefront hero promotion' using errcode = '42501';
  end if;

  if p_product_id is not null and not exists (
    select 1
    from public.products
    where id = p_product_id
      and is_active
      and promo_price is not null
      and promo_price > 0
      and promo_price < price
  ) then
    raise exception 'The hero promotion must be an active product with a valid promo price' using errcode = '22023';
  end if;

  update public.products
  set is_hero_featured = false, updated_at = now()
  where is_hero_featured and (p_product_id is null or id <> p_product_id);

  if p_product_id is not null then
    update public.products
    set is_hero_featured = true, updated_at = now()
    where id = p_product_id;
    get diagnostics updated_rows = row_count;
    if updated_rows <> 1 then
      raise exception 'The hero promotion could not be selected' using errcode = 'P0002';
    end if;
  end if;

  return true;
end;
$$;

revoke all on function public.set_hero_promo(uuid) from public;
grant execute on function public.set_hero_promo(uuid) to authenticated;
