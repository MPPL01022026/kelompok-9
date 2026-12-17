"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, isProductionDeployment } from "@/lib/supabase/server";
import { isLocalAdmin, saveLocalMonthlyNote, saveLocalProduct, setLocalOrderStatus, setLocalProductAvailability } from "@/lib/local-store";
import type { Topping } from "@/lib/products";

type AdminClient = NonNullable<Awaited<ReturnType<typeof createClient>>>;

async function requireAdmin(): Promise<AdminClient | null> {
  const supabase = await createClient();
  if (!supabase) {
    if (isProductionDeployment()) redirect("/admin/login?error=setup");
    if (await isLocalAdmin()) return null;
    redirect("/admin/login?error=unauthorized");
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/admin/login");
  const { data: admin, error } = await supabase.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  if (error || !admin) redirect("/admin/login?error=unauthorized");
  return supabase;
}

export async function saveProduct(formData: FormData) {
  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const category = String(formData.get("category") ?? "").trim();
  const emoji = "";
  const price = Number(formData.get("price"));
  const rawPromoPrice = String(formData.get("promo_price") ?? "").trim();
  const promoPrice = rawPromoPrice ? Number(rawPromoPrice) : null;
  const isActive = formData.get("is_active") === "on";
  const isHeroFeatured = formData.get("is_hero_featured") === "on";
  const heroPromoLabel = String(formData.get("hero_promo_label") ?? "").trim();
  const heroPromoTitle = String(formData.get("hero_promo_title") ?? "").trim();
  const heroPromoDescription = String(formData.get("hero_promo_description") ?? "").trim();
  const heroPromoImage = String(formData.get("hero_promo_image") ?? "").trim();
  const allowedHeroImages = new Set(["", "/images/ayam-gunting-hero.jpg", "/images/menu-fries.jpg", "/images/menu-chicken-ball.jpg", "/images/menu-fire-wings.jpg"]);
  const rawToppings = String(formData.get("toppings") ?? "").trim();
  const toppingLines = rawToppings ? rawToppings.split(/\r?\n/).map((line) => line.trim()).filter(Boolean) : [];
  const toppingNames = new Set<string>();
  let invalidToppings = toppingLines.length > 10 || rawToppings.length > 500;
  const toppings: Topping[] = [];
  for (const line of toppingLines) {
    const separator = line.lastIndexOf("|");
    const name = separator >= 0 ? line.slice(0, separator).trim() : "";
    const toppingPrice = separator >= 0 ? Number(line.slice(separator + 1).trim()) : NaN;
    const normalizedName = name.toLocaleLowerCase("id-ID");
    if (!name || name.length > 40 || !Number.isSafeInteger(toppingPrice) || toppingPrice <= 0 || toppingNames.has(normalizedName)) {
      invalidToppings = true;
      continue;
    }
    toppingNames.add(normalizedName);
    const toppingId = "top-" + createHash("sha256").update(normalizedName).digest("hex").slice(0, 16);
    toppings.push({ id: toppingId, name, price: toppingPrice });
  }
  if (!name || name.length > 100 || description.length > 500 || !category || category.length > 40 || !Number.isSafeInteger(price) || price <= 0 ||
    (promoPrice !== null && (!Number.isSafeInteger(promoPrice) || promoPrice <= 0 || promoPrice >= price)) || heroPromoLabel.length > 40 || heroPromoTitle.length > 100 || heroPromoDescription.length > 240 || !allowedHeroImages.has(heroPromoImage) ||
    (isHeroFeatured && (!isActive || promoPrice === null)) || invalidToppings) {
    redirect(`/admin/products?form=invalid${id ? `&edit=${encodeURIComponent(id)}` : ""}`);
  }

  const supabase = await requireAdmin();
  const values = { name, description, category, emoji, price, promo_price: promoPrice, toppings, is_active: isActive, hero_promo_label: heroPromoLabel, hero_promo_title: heroPromoTitle, hero_promo_description: heroPromoDescription, hero_promo_image: heroPromoImage };
  if (!supabase) {
    try { await saveLocalProduct({ name, description, category, emoji, price, promoPrice, toppings, isActive: values.is_active, isHeroFeatured, heroPromoLabel, heroPromoTitle, heroPromoDescription, heroPromoImage }, id || undefined); }
    catch { redirect(`/admin/products?form=save-error${id ? `&edit=${encodeURIComponent(id)}` : ""}`); }
    revalidatePath("/"); revalidatePath("/admin"); revalidatePath("/admin/products");
    redirect("/admin/products?notice=product-saved");
  }
  let wasHeroFeatured = false;
  if (id) {
    const { data: existing, error: existingError } = await supabase.from("products").select("is_hero_featured").eq("id", id).maybeSingle();
    if (existingError || !existing) redirect(`/admin/products?form=save-error&edit=${encodeURIComponent(id)}`);
    wasHeroFeatured = existing.is_hero_featured;
  }
  const result = id
    ? await supabase.from("products").update({ ...values, updated_at: new Date().toISOString() }).eq("id", id).select("id").maybeSingle()
    : await supabase.from("products").insert(values).select("id").single();

  if (result.error || !result.data) redirect(`/admin/products?form=save-error${id ? `&edit=${encodeURIComponent(id)}` : ""}`);
  if (isHeroFeatured || wasHeroFeatured) {
    const { error: heroError } = await supabase.rpc("set_hero_promo", { p_product_id: isHeroFeatured ? result.data.id : null });
    if (heroError) redirect(`/admin/products?form=save-error&edit=${encodeURIComponent(result.data.id)}`);
  }
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/products");
  redirect("/admin/products?notice=product-saved");
}

export async function saveMonthlySalesNote(formData: FormData) {
  const month = String(formData.get("month") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || note.length > 5000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(note)) {
    redirect("/admin/reports?month=" + encodeURIComponent(month) + "&notice=note-error");
  }
  const supabase = await requireAdmin();
  if (!supabase) {
    await saveLocalMonthlyNote(month, note);
    revalidatePath("/admin");
    redirect("/admin/reports?month=" + month + "&notice=note-saved");
  }
  const { error } = await supabase.from("monthly_sales_notes").upsert({
    month: month + "-01",
    note,
    updated_at: new Date().toISOString(),
  }, { onConflict: "month" });
  if (error) redirect("/admin/reports?month=" + month + "&notice=note-error");
  revalidatePath("/admin"); revalidatePath("/admin/reports");
  redirect("/admin/reports?month=" + month + "&notice=note-saved");
}

export async function setProductAvailability(formData: FormData) {
  const id = String(formData.get("id") ?? "").trim();
  const active = formData.get("active") === "true";
  if (!id) redirect("/admin/products?notice=invalid-product");
  const supabase = await requireAdmin();
  if (!supabase) {
    const changed = await setLocalProductAvailability(id, active);
    if (!changed) redirect("/admin/products?notice=invalid-product");
    revalidatePath("/"); revalidatePath("/admin"); revalidatePath("/admin/products");
    redirect("/admin/products?notice=product-status");
  }
  if (!active) {
    const { data: product, error: productError } = await supabase.from("products").select("is_hero_featured").eq("id", id).maybeSingle();
    if (productError) redirect("/admin/products?notice=product-error");
    if (product?.is_hero_featured) {
      const { error: heroError } = await supabase.rpc("set_hero_promo", { p_product_id: null });
      if (heroError) redirect("/admin/products?notice=product-error");
    }
  }
  const { error } = await supabase.from("products").update({ is_active: active, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) redirect("/admin/products?notice=product-error");
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/products");
  redirect("/admin/products?notice=product-status");
}

export async function updateOrderStatus(formData: FormData) {
  const orderId = String(formData.get("id") ?? "").trim();
  const status = String(formData.get("status") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(orderId) || !["completed", "cancelled"].includes(status)) redirect("/admin/orders?notice=order-error");
  const supabase = await requireAdmin();
  if (!supabase) {
    const changed = await setLocalOrderStatus(orderId, status as "completed" | "cancelled");
    if (!changed) redirect("/admin/orders?notice=order-error");
    revalidatePath("/admin"); revalidatePath("/admin/orders"); revalidatePath("/admin/reports");
    redirect("/admin/orders?notice=order-updated");
  }
  const { data, error } = await supabase.rpc("set_order_status", { p_order_id: orderId, p_status: status });
  if (error || !data) redirect("/admin/orders?notice=order-error");
  revalidatePath("/admin"); revalidatePath("/admin/orders"); revalidatePath("/admin/reports");
  redirect("/admin/orders?notice=order-updated");
}
