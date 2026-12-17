import { createClient, isProductionDeployment } from "@/lib/supabase/server";
import { readLocalStore } from "@/lib/local-store";
export { formatRupiah } from "@/lib/format";
export { sampleProducts, standardToppings } from "@/lib/sample-products";

export type Product = {
  id: string;
  name: string;
  description: string;
  price: number;
  promoPrice: number | null;
  category: string;
  emoji: string;
  isActive: boolean;
  isHeroFeatured: boolean;
  heroPromoLabel: string;
  heroPromoTitle: string;
  heroPromoDescription: string;
  heroPromoImage: string;
  toppings: Topping[];
};

export type Topping = { id: string; name: string; price: number };

type ProductRow = {
  id: string;
  name: string;
  description: string;
  price: number;
  promo_price: number | null;
  category: string;
  emoji: string;
  toppings: Topping[] | null;
  is_hero_featured: boolean;
  hero_promo_label: string;
  hero_promo_title: string;
  hero_promo_description: string;
  hero_promo_image: string;
};

function mapProduct(row: ProductRow): Product {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    price: row.price,
    promoPrice: row.promo_price,
    category: row.category,
    emoji: row.emoji,
    isActive: true,
    isHeroFeatured: row.is_hero_featured,
    heroPromoLabel: row.hero_promo_label ?? "",
    heroPromoTitle: row.hero_promo_title ?? "",
    heroPromoDescription: row.hero_promo_description ?? "",
    heroPromoImage: row.hero_promo_image ?? "",
    toppings: Array.isArray(row.toppings) ? row.toppings : [],
  };
}

function bestSellerIds(items: { product_id: string | null; quantity: number }[]) {
  const totals = new Map<string, number>();
  for (const item of items) {
    if (item.product_id) totals.set(item.product_id, (totals.get(item.product_id) ?? 0) + item.quantity);
  }
  return [...totals.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 3)
    .map(([id]) => id);
}

export async function getPublicProducts() {
  const supabase = await createClient();
  if (!supabase) {
    if (isProductionDeployment()) return { products: [], bestSellerIds: [], source: "error" as const };
    const store = await readLocalStore();
    const completedItems = store.orders.filter((order) => order.status === "completed").flatMap((order) =>
      order.items.map((item) => ({ product_id: item.productId, quantity: item.quantity })),
    );
    return {
      products: store.products.filter((product) => product.isActive),
      bestSellerIds: bestSellerIds(completedItems),
      source: "local" as const,
    };
  }

  const [productResult, salesResult] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, description, price, promo_price, category, emoji, toppings, is_hero_featured, hero_promo_label, hero_promo_title, hero_promo_description, hero_promo_image")
      .eq("is_active", true)
      .order("created_at", { ascending: true }),
    supabase.rpc("get_best_sellers"),
  ]);

  if (productResult.error) return { products: [], bestSellerIds: [], source: "error" as const };
  return {
    products: (productResult.data ?? []).map((row) => mapProduct(row)),
    bestSellerIds: salesResult.error ? [] : ((salesResult.data ?? []) as { product_id: string }[]).map((item) => item.product_id),
    source: "database" as const,
  };
}

export async function getPublicProduct(id: string) {
  const supabase = await createClient();
  if (!supabase) {
    if (isProductionDeployment()) return null;
    return (await readLocalStore()).products.find((product) => product.id === id && product.isActive) ?? null;
  }

  const { data, error } = await supabase
    .from("products")
    .select("id, name, description, price, promo_price, category, emoji, toppings, is_hero_featured, hero_promo_label, hero_promo_title, hero_promo_description, hero_promo_image")
    .eq("id", id)
    .eq("is_active", true)
    .maybeSingle();

  if (error) return null;
  return data ? mapProduct(data) : null;
}

