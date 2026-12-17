import { notFound } from "next/navigation";
import { OrderReceipt } from "./OrderReceipt";
import { createClient, isProductionDeployment } from "@/lib/supabase/server";
import { getLocalOrder } from "@/lib/local-store";

export default async function OrderReceivedPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  if (supabase) {
    const { data, error } = await supabase.rpc("get_order_receipt", { p_order_id: id });
    if (error || !data) notFound();
    const receipt = data as { customer_name: string; status: string; total_amount: number; items: { name: string; quantity: number; toppings: { name: string }[] }[] };
    return <OrderReceipt id={id} order={{ customerName: receipt.customer_name, status: receipt.status, totalAmount: receipt.total_amount, items: receipt.items.map((item) => ({ name: item.name, quantity: item.quantity, toppings: item.toppings.map((topping) => topping.name) })) }}/>;
  }
  if (isProductionDeployment()) notFound();
  const order = await getLocalOrder(id);
  if (!order) notFound();
  return <OrderReceipt id={id} order={{ customerName: order.customerName, status: order.status, totalAmount: order.totalAmount, items: order.items.map((item) => ({ name: item.productName, quantity: item.quantity, toppings: item.toppings.map((topping) => topping.name) })) }}/>;
}
