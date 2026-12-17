import Link from "next/link";
import { ArrowRight, Box, ClipboardList, FileText } from "lucide-react";
import { readLocalStore } from "@/lib/local-store";
import { requireAdminContext } from "./data";
import { AdminShell } from "./AdminShell";

export default async function AdminPage() {
  const { supabase, userEmail } = await requireAdminContext();
  let activeProducts = 0;
  let totalProducts = 0;
  let pendingOrders = 0;
  let loadError = false;

  if (!supabase) {
    const store = await readLocalStore();
    activeProducts = store.products.filter((product) => product.isActive).length;
    totalProducts = store.products.length;
    pendingOrders = store.orders.filter((order) => order.status === "pending").length;
  } else {
    const [products, pending] = await Promise.all([
      supabase.from("products").select("is_active"),
      supabase.from("transactions").select("id", { count: "exact", head: true }).eq("status", "pending"),
    ]);
    loadError = Boolean(products.error || pending.error);
    totalProducts = products.data?.length ?? 0;
    activeProducts = products.data?.filter((product) => product.is_active).length ?? 0;
    pendingOrders = pending.count ?? 0;
  }

  return <AdminShell userEmail={userEmail} active="overview">
    <div className="admin-page-heading"><div><h1>Ringkasan</h1><p>Pilih bagian toko yang ingin dikelola.</p></div></div>
    {loadError && <div className="admin-alert is-error" role="alert">Ringkasan gagal dimuat. Periksa koneksi dan kebijakan database.</div>}
    {!loadError && <div className="admin-stats"><article><span>Produk aktif</span><strong>{activeProducts}</strong></article><article><span>Pesanan menunggu</span><strong>{pendingOrders}</strong></article><article><span>Jumlah produk</span><strong>{totalProducts}</strong></article></div>}
    <div className="admin-page-grid" aria-label="Bagian pengelolaan toko">
      <Link className="admin-shortcut" href="/admin/products"><Box size={21} aria-hidden="true"/><span><strong>Kelola produk</strong><small>Harga, promo, status, dan topping</small></span><ArrowRight size={18} aria-hidden="true"/></Link>
      <Link className="admin-shortcut" href="/admin/orders"><ClipboardList size={21} aria-hidden="true"/><span><strong>Lihat pesanan</strong><small>Periksa antrean dan perbarui status</small></span><ArrowRight size={18} aria-hidden="true"/></Link>
      <Link className="admin-shortcut" href="/admin/reports"><FileText size={21} aria-hidden="true"/><span><strong>Laporan bulanan</strong><small>Omzet, menu terlaris, dan catatan toko</small></span><ArrowRight size={18} aria-hidden="true"/></Link>
    </div>
  </AdminShell>;
}
