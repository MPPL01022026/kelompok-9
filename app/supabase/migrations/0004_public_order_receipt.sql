-- Return the details needed by the customer receipt using the order UUID as a bearer token.
-- Transaction tables remain protected by RLS; no table SELECT grant is added to anon.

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
