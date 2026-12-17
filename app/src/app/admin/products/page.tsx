import { requireAdminContext } from "../data";
import { AdminShell } from "../AdminShell";
import { ProductManagement } from "../ProductManagement";
import { readLocalStore } from "@/lib/local-store";
import type { Product, Topping } from "@/lib/products";

type ProductRow = { id: string; name: string; description: string; price: number; promo_price: number | null; category: string; emoji: string; is_active: boolean; toppings: Topping[] | null; is_hero_featured: boolean; hero_promo_label: string; hero_promo_title: string; hero_promo_description: string; hero_promo_image: string };

function mapProduct(row: ProductRow): Product {
  return { id: row.id, name: row.name, description: row.description, price: row.price, promoPrice: row.promo_price, category: row.category, emoji: row.emoji, isActive: row.is_active, isHeroFeatured: row.is_hero_featured, heroPromoLabel: row.hero_promo_label ?? "", heroPromoTitle: row.hero_promo_title ?? "", heroPromoDescription: row.hero_promo_description ?? "", heroPromoImage: row.hero_promo_image ?? "", toppings: Array.isArray(row.toppings) ? row.toppings : [] };
}

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<{ edit?: string; form?: string; notice?: string }> }) {
  const params = await searchParams;
  const { supabase, userEmail } = await requireAdminContext();
  let products: Product[] = [];
  let loadError = false;
  if (!supabase) {
    products = (await readLocalStore()).products;
  } else {
    const result = await supabase.from("products").select("id,name,description,price,promo_price,category,emoji,is_active,toppings,is_hero_featured,hero_promo_label,hero_promo_title,hero_promo_description,hero_promo_image,created_at").order("created_at", { ascending: false });
    loadError = Boolean(result.error);
    products = ((result.data ?? []) as ProductRow[]).map(mapProduct);
  }

  return <AdminShell userEmail={userEmail} active="products">
    <div className="admin-page-heading"><div><h1>Produk</h1><p>Kelola menu yang tampil di katalog pelanggan.</p></div></div>
    <ProductManagement products={products} initialEditId={params.edit} initialOpen={Boolean(params.edit || params.form)} notice={params.notice} formError={params.form} loadError={loadError}/>
  </AdminShell>;
}
