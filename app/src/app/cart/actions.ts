"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, isProductionDeployment } from "@/lib/supabase/server";
import { createLocalOrder } from "@/lib/local-store";

export async function placeOrder(formData: FormData) {
  const customerName = String(formData.get("customer_name") ?? "").trim();
  if (customerName.length < 2 || customerName.length > 80 || /[\u0000-\u001f\u007f]/.test(customerName)) redirect("/cart?error=name#checkout");

  let rawItems: unknown;
  try {
    rawItems = JSON.parse(String(formData.get("items") ?? ""));
  } catch {
    redirect("/cart?error=items#checkout");
  }
  if (!Array.isArray(rawItems) || rawItems.length < 1 || rawItems.length > 30) redirect("/cart?error=items#checkout");

  const quantities = new Map<string, { productId: string; quantity: number; toppingIds: string[] }>();
  for (const row of rawItems) {
    if (!row || typeof row !== "object" || !("productId" in row) || !("quantity" in row)) redirect("/cart?error=items#checkout");
    const productId = String(row.productId);
    const quantity = Number(row.quantity);
    if (!/^[0-9a-f-]{36}$/i.test(productId) && !/^[a-z0-9-]{2,80}$/i.test(productId)) redirect("/cart?error=items#checkout");
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) redirect("/cart?error=items#checkout");
    const rawToppingIds = "toppingIds" in row ? row.toppingIds : [];
    if (!Array.isArray(rawToppingIds) || rawToppingIds.length > 10 || rawToppingIds.some((id) => typeof id !== "string" || (!/^[0-9a-f-]{36}$/i.test(id) && !/^[a-z0-9-]{2,80}$/i.test(id)))) redirect("/cart?error=items#checkout");
    const toppingIds = [...new Set(rawToppingIds as string[])].sort();
    if (toppingIds.length !== rawToppingIds.length) redirect("/cart?error=items#checkout");
    const key = JSON.stringify([productId, toppingIds]);
    const existing = quantities.get(key);
    const combinedQuantity = (existing?.quantity ?? 0) + quantity;
    if (combinedQuantity > 99) redirect("/cart?error=items#checkout");
    quantities.set(key, { productId, quantity: combinedQuantity, toppingIds });
  }

  const supabase = await createClient();
  if (!supabase) {
    if (isProductionDeployment()) redirect("/cart?error=setup#checkout");
    let id: string;
    try {
      id = await createLocalOrder(customerName, [...quantities.values()]);
    } catch { redirect("/cart?error=submit#checkout"); }
    revalidatePath("/admin");
    redirect(`/orders/received/${id}`);
  }
  const items = [...quantities.values()].map(({ productId, quantity, toppingIds }) => ({ product_id: productId, quantity, topping_ids: toppingIds }));
  const { data, error } = await supabase.rpc("place_order", { p_items: items, p_customer_name: customerName });
  if (error || !data) redirect("/cart?error=submit#checkout");
  revalidatePath("/admin");
  redirect(`/orders/received/${data}`);
}
