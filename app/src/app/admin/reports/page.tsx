import { formatJakartaDateTime, formatRupiah } from "@/lib/format";
import { readLocalStore } from "@/lib/local-store";
import { requireAdminContext } from "../data";
import { AdminShell } from "../AdminShell";
import { DailySalesChart, type DailySalesSeries } from "../DailySalesChart";
import { saveMonthlySalesNote } from "../actions";
import { createClient } from "@/lib/supabase/server";

type BestSeller = { name: string; quantity: number };
type ChartProduct = { id: string; name: string };
type ChartItem = { transactionId: string; productId: string | null; productName: string; quantity: number };
type SupabaseClientType = NonNullable<Awaited<ReturnType<typeof createClient>>>;
const PAGE_SIZE = 1000;

async function fetchMonthlySales(supabase: SupabaseClientType, range: { start: string; end: string }) {
  const rows: { id: string; total_amount: number; happened_at: string }[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await supabase.from("transactions").select("id,total_amount,happened_at").eq("status", "completed").gte("happened_at", range.start).lt("happened_at", range.end).order("happened_at", { ascending: true }).order("id", { ascending: true }).range(offset, offset + PAGE_SIZE - 1);
    if (page.error) return { rows: [] as typeof rows, hasError: true };
    const pageRows = page.data ?? [];
    rows.push(...pageRows);
    if (pageRows.length < PAGE_SIZE) return { rows, hasError: false };
  }
}

async function fetchSalesItems(supabase: SupabaseClientType, orderIds: string[]) {
  const rows: { transaction_id: string; product_id: string | null; product_name: string; quantity: number }[] = [];
  const batchSize = 100;
  for (let batchOffset = 0; batchOffset < orderIds.length; batchOffset += batchSize) {
    const batchIds = orderIds.slice(batchOffset, batchOffset + batchSize);
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const page = await supabase.from("transaction_items").select("transaction_id,product_id,product_name,quantity").in("transaction_id", batchIds).order("transaction_id", { ascending: true }).order("id", { ascending: true }).range(offset, offset + PAGE_SIZE - 1);
      if (page.error) return { rows: [] as typeof rows, hasError: true };
      const pageRows = page.data ?? [];
      rows.push(...pageRows);
      if (pageRows.length < PAGE_SIZE) break;
    }
  }
  return { rows, hasError: false };
}

function jakartaMonthOf(value: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit" }).formatToParts(new Date(value));
  return (parts.find((part) => part.type === "year")?.value ?? "") + "-" + (parts.find((part) => part.type === "month")?.value ?? "");
}

function monthRange(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const offset = 7 * 60 * 60 * 1000;
  return { start: new Date(Date.UTC(year, monthNumber - 1, 1) - offset).toISOString(), end: new Date(Date.UTC(year, monthNumber, 1) - offset).toISOString() };
}

function jakartaDayKey(value: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(value));
  return `${parts.find((part) => part.type === "year")?.value ?? ""}-${parts.find((part) => part.type === "month")?.value ?? ""}-${parts.find((part) => part.type === "day")?.value ?? ""}`;
}

function buildDailySalesSeries(products: ChartProduct[], items: ChartItem[], orderTimes: Map<string, string>, month: string, dayCount: number): DailySalesSeries[] {
  const series: DailySalesSeries[] = products.map((product) => ({ id: product.id, name: product.name, quantities: Array.from({ length: dayCount }, () => 0) }));
  const indexById = new Map(series.map((item, index) => [item.id, index]));
  const indexByName = new Map(series.map((item, index) => [item.name.trim().toLocaleLowerCase("id-ID"), index]));

  for (const item of items) {
    const happenedAt = orderTimes.get(item.transactionId);
    if (!happenedAt) continue;
    const date = jakartaDayKey(happenedAt);
    if (!date.startsWith(month + "-")) continue;
    const day = Number(date.slice(-2));
    if (!Number.isInteger(day) || day < 1 || day > dayCount) continue;

    let seriesIndex = item.productId ? indexById.get(item.productId) : undefined;
    if (seriesIndex === undefined) seriesIndex = indexByName.get(item.productName.trim().toLocaleLowerCase("id-ID"));
    if (seriesIndex === undefined) {
      seriesIndex = series.length;
      const id = item.productId ?? `historical-${seriesIndex}-${item.productName}`;
      series.push({ id, name: item.productName, quantities: Array.from({ length: dayCount }, () => 0) });
      indexById.set(id, seriesIndex);
      indexByName.set(item.productName.trim().toLocaleLowerCase("id-ID"), seriesIndex);
    }
    series[seriesIndex].quantities[day - 1] += item.quantity;
  }
  return series;
}

function rankProducts(items: { name: string; quantity: number }[]): BestSeller[] {
  const totals = new Map<string, number>();
  for (const item of items) totals.set(item.name, (totals.get(item.name) ?? 0) + item.quantity);
  return [...totals.entries()].map(([name, quantity]) => ({ name, quantity })).sort((left, right) => right.quantity - left.quantity).slice(0, 5);
}

export default async function AdminReportsPage({ searchParams }: { searchParams: Promise<{ month?: string; notice?: string }> }) {
  const params = await searchParams;
  const { supabase, userEmail } = await requireAdminContext();
  const currentMonth = jakartaMonthOf(new Date().toISOString());
  const selectedMonth = params.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month) ? params.month : currentMonth;
  const range = monthRange(selectedMonth);
  const monthLabel = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(selectedMonth + "-01T00:00:00+07:00"));
  let monthlyNote = "";
  let monthlyRevenue = 0;
  let monthlyOrderCount = 0;
  let monthlyBestSellers: BestSeller[] = [];
  let chartProducts: ChartProduct[] = [];
  let chartItems: ChartItem[] = [];
  let chartOrderTimes = new Map<string, string>();
  let loadError = false;
  let noteLoadError = false;

  if (!supabase) {
    const store = await readLocalStore();
    const sales = store.orders.filter((order) => order.status === "completed" && jakartaMonthOf(order.happenedAt) === selectedMonth);
    chartProducts = store.products.map((product) => ({ id: product.id, name: product.name }));
    chartOrderTimes = new Map(sales.map((order) => [order.id, order.happenedAt]));
    chartItems = sales.flatMap((order) => order.items.map((item) => ({ transactionId: order.id, productId: item.productId, productName: item.productName, quantity: item.quantity })));
    monthlyOrderCount = sales.length;
    monthlyRevenue = sales.reduce((sum, order) => sum + order.totalAmount, 0);
    monthlyBestSellers = rankProducts(sales.flatMap((order) => order.items.map((item) => ({ name: item.productName, quantity: item.quantity }))));
    monthlyNote = store.monthlyNotes.find((note) => note.month === selectedMonth)?.note ?? "";
  } else {
    const [salesResult, noteResult, productsResult] = await Promise.all([
      fetchMonthlySales(supabase, range),
      supabase.from("monthly_sales_notes").select("note").eq("month", selectedMonth + "-01").maybeSingle(),
      supabase.from("products").select("id,name").order("created_at", { ascending: true }),
    ]);
    loadError = Boolean(salesResult.hasError || noteResult.error || productsResult.error);
    noteLoadError = Boolean(noteResult.error);
    const sales = salesResult.rows;
    chartProducts = productsResult.data ?? [];
    chartOrderTimes = new Map(sales.map((order) => [order.id, order.happened_at]));
    monthlyOrderCount = sales.length;
    monthlyRevenue = sales.reduce((sum, order) => sum + order.total_amount, 0);
    monthlyNote = noteResult.data?.note ?? "";
    const items = sales.length ? await fetchSalesItems(supabase, sales.map((order) => order.id)) : { rows: [], hasError: false };
    loadError = loadError || items.hasError;
    monthlyBestSellers = rankProducts(items.rows.map((item) => ({ name: item.product_name, quantity: item.quantity })));
    chartItems = items.rows.map((item) => ({ transactionId: item.transaction_id, productId: item.product_id, productName: item.product_name, quantity: item.quantity }));
  }

  const [selectedYear, selectedMonthNumber] = selectedMonth.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(selectedYear, selectedMonthNumber, 0)).getUTCDate();
  const dailySales = buildDailySalesSeries(chartProducts, chartItems, chartOrderTimes, selectedMonth, daysInMonth);
  const dailyChartMonthLabel = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(selectedMonth + "-01T00:00:00+07:00"));
  const notices: Record<string, string> = { "note-saved": "Catatan bulan ini berhasil disimpan.", "note-error": "Catatan tidak dapat disimpan. Periksa periode dan isi catatan." };
  return <AdminShell userEmail={userEmail} active="reports">
    <div className="admin-page-heading"><div><h1>Laporan bulanan</h1><p>Ringkasan penjualan selesai dan catatan operasional.</p></div><span className="admin-date">{formatJakartaDateTime(new Date().toISOString())} WIB</span></div>
    {params.notice && <div className={"admin-alert" + (params.notice === "note-error" ? " is-error" : "")} role="status">{notices[params.notice] ?? "Permintaan tidak dapat diproses."}</div>}
    <section className="admin-panel">
      <div className="admin-panel-heading"><div><h2>Penjualan {monthLabel}</h2><p>Omzet dihitung dari pesanan yang telah ditandai selesai.</p></div></div>
      {loadError && <div className="admin-alert is-error" role="alert">Laporan tidak dapat dimuat. Pastikan migrasi laporan sudah tersedia.</div>}
      <form className="month-selector" method="get" action="/admin/reports"><label className="field-label" htmlFor="sales-month">Pilih bulan</label><input className="field" id="sales-month" type="month" name="month" required defaultValue={selectedMonth}/><button className="button-secondary" type="submit">Tampilkan laporan</button></form>
      <div className="monthly-sales-stats"><article><span>Pesanan selesai</span><strong>{monthlyOrderCount}</strong></article><article><span>Total penjualan</span><strong>{formatRupiah(monthlyRevenue)}</strong></article></div>
      <DailySalesChart monthLabel={dailyChartMonthLabel} dayCount={daysInMonth} series={dailySales}/>
      <div className="monthly-best-sellers"><h3>Menu terlaris bulan ini</h3>{monthlyBestSellers.length ? <ol>{monthlyBestSellers.map((product) => <li key={product.name}><span>{product.name}</span><strong>{product.quantity} terjual</strong></li>)}</ol> : <p>Belum ada penjualan selesai pada bulan ini.</p>}</div>
      {noteLoadError ? <div className="admin-alert is-error" role="alert">Catatan bulan ini belum dapat dimuat. Muat ulang sebelum mengubahnya agar catatan tersimpan tidak tertimpa.</div> : <form className="admin-form monthly-note-form" action={saveMonthlySalesNote}><input type="hidden" name="month" value={selectedMonth}/><label className="field-label" htmlFor="monthly-sales-note">Catatan toko · {monthLabel}</label><textarea className="field" id="monthly-sales-note" name="note" maxLength={5000} rows={5} defaultValue={monthlyNote} placeholder="Catat stok, evaluasi promo, atau hal penting lainnya."/><small>Catatan hanya dapat dilihat dan diubah oleh admin toko.</small><button className="button-primary" type="submit">Simpan catatan</button></form>}
    </section>
  </AdminShell>;
}
