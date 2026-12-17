-- The storefront only needs product IDs to show the best-seller badge.
-- Keep exact unit totals private from anonymous RPC callers.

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
