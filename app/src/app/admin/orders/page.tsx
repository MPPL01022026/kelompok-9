import { formatRupiah, type Topping } from "@/lib/products";
import { formatJakartaDateTime } from "@/lib/format";
import { readLocalStore } from "@/lib/local-store";
import { requireAdminContext } from "../data";
import { AdminShell } from "../AdminShell";
import { OrderActions } from "../OrderActions";

type Order = { id: string; customer_name: string; happened_at: string; status: string; total_amount: number };
type OrderItem = { id: string; transaction_id: string; product_name: string; quantity: number; unit_price: number; subtotal: number; toppings: Topping[] };

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const params = await searchParams;
  const { supabase, userEmail } = await requireAdminContext();
  let orders: Order[] = [];
  const groupedItems = new Map<string, OrderItem[]>();
  let loadError = false;

  if (!supabase) {
    const store = await readLocalStore();
    orders = store.orders.slice(0, 50).map((order) => ({ id: order.id, customer_name: order.customerName, happened_at: order.happenedAt, status: order.status, total_amount: order.totalAmount }));
    for (const order of store.orders.slice(0, 50)) groupedItems.set(order.id, order.items.map((item) => ({ id: item.id, transaction_id: order.id, product_name: item.productName, quantity: item.quantity, unit_price: item.unitPrice, subtotal: item.subtotal, toppings: item.toppings ?? [] })));
  } else {
    const result = await supabase.from("transactions").select("id,customer_name,happened_at,status,total_amount").order("happened_at", { ascending: false }).limit(50);
    orders = result.data ?? [];
    loadError = Boolean(result.error);
    const orderIds = orders.map((order) => order.id);
    const itemResult = orderIds.length ? await supabase.from("transaction_items").select("id,transaction_id,product_name,quantity,unit_price,subtotal,toppings").in("transaction_id", orderIds) : { data: [], error: null };
    loadError = loadError || Boolean(itemResult.error);
    for (const item of itemResult.data ?? []) {
      const mapped: OrderItem = { ...item, toppings: (item.toppings ?? []) as Topping[] };
      groupedItems.set(item.transaction_id, [...(groupedItems.get(item.transaction_id) ?? []), mapped]);
    }
  }

  const notices: Record<string, string> = { "order-updated": "Status pesanan berhasil diperbarui.", "order-error": "Status pesanan tidak berubah. Muat ulang halaman dan coba lagi." };
  const pendingCount = orders.filter((order) => order.status === "pending").length;
  return <AdminShell userEmail={userEmail} active="orders">
    <div className="admin-page-heading"><div><h1>Pesanan</h1><p>Periksa pesanan terbaru dan tandai setelah ditangani.</p></div><span className="admin-date">{pendingCount} menunggu</span></div>
    {params.notice && <div className={"admin-alert" + (params.notice === "order-error" ? " is-error" : "")} role="status">{notices[params.notice] ?? "Permintaan tidak dapat diproses."}</div>}
    <section className="admin-panel"><div className="admin-panel-heading"><div><h2>Antrean terbaru</h2><p>Menampilkan hingga 50 pesanan. Waktu menggunakan WIB.</p></div></div>
      {loadError ? <div className="admin-alert is-error" role="alert">Antrean gagal dimuat. Periksa koneksi dan migrasi database.</div> : orders.length ? <div className="transaction-list">{orders.map((order) => <article className="transaction-card" key={order.id}>
        <div className="transaction-heading"><div><div><strong>{order.customer_name || "Nama tidak tersedia"}</strong><small>{formatJakartaDateTime(order.happened_at)} WIB · {order.id.slice(0, 8).toUpperCase()}</small></div><span className={"status-chip" + (order.status === "pending" ? " is-pending" : order.status === "completed" ? " is-active" : " is-cancelled")}>{order.status === "pending" ? "Menunggu" : order.status === "completed" ? "Selesai" : "Dibatalkan"}</span></div><strong>{formatRupiah(order.total_amount)}</strong></div>
        <ul>{(groupedItems.get(order.id) ?? []).map((item) => <li key={item.id}><span>{item.quantity} x {item.product_name} ({formatRupiah(item.unit_price)}){item.toppings.length > 0 && <small className="order-topping-list">Topping: {item.toppings.map((topping) => `${topping.name} (+${formatRupiah(topping.price)})`).join(", ")}</small>}</span><strong>{formatRupiah(item.subtotal)}</strong></li>)}</ul>
        {order.status === "pending" && <OrderActions id={order.id} customerName={order.customer_name}/>}
      </article>)}</div> : <div className="catalog-empty"><h3>Belum ada pesanan</h3><p>Pesanan baru dari katalog pelanggan akan muncul di sini.</p></div>}
    </section>
  </AdminShell>;
}
