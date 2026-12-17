"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Minus, Plus, Trash2 } from "lucide-react";
import { useCart } from "../CartProvider";
import type { Product } from "@/lib/products";
import { formatRupiah } from "@/lib/format";
import { placeOrder } from "./actions";
import { PlaceOrderButton } from "./PlaceOrderButton";

const orderErrors: Record<string, string> = {
  name: "Masukkan nama pemesan, antara 2 sampai 80 karakter.",
  items: "Keranjang tidak valid. Periksa jumlah setiap menu.",
  setup: "Pemesanan memerlukan koneksi basis data. Silakan hubungi toko.",
  submit: "Pesanan belum tersimpan. Periksa ketersediaan menu dan coba lagi.",
};

export function CartView({ products, unavailable, canOrder, error }: { products: Product[]; unavailable: boolean; canOrder: boolean; error?: string }) {
  const { items, hydrated, update, replace, remove } = useCart();
  const [repairError, setRepairError] = useState("");
  if (!hydrated) return <div className="cart-skeleton" aria-busy="true" aria-label="Memuat keranjang"><span/><span/><span/></div>;
  if (!items.length) return <div className="catalog-empty cart-empty"><h2>Keranjang masih kosong</h2><p>Pilih produk dari katalog untuk memulai pesanan.</p><Link className="button-primary" href="/#menu">Jelajahi menu <ArrowRight size={15}/></Link></div>;

  const lines = items.flatMap((item) => {
    const product = products.find((candidate) => candidate.id === item.productId);
    if (!product) return [];
    const toppings = item.toppingIds.map((id) => product.toppings.find((topping) => topping.id === id)).filter((topping) => topping !== undefined);
    if (toppings.length !== item.toppingIds.length) return [];
    const unitPrice = (product.promoPrice ?? product.price) + toppings.reduce((sum, topping) => sum + topping.price, 0);
    return [{ item, product, toppings, unitPrice }];
  });
  const unavailableItems: { item: (typeof items)[number]; product?: Product; validToppingIds: string[] }[] = [];
  if (!unavailable) items.forEach((item) => {
    const product = products.find((candidate) => candidate.id === item.productId);
    if (!product) {
      unavailableItems.push({ item, validToppingIds: [] });
      return;
    }
    const validToppingIds = item.toppingIds.filter((id) => product.toppings.some((topping) => topping.id === id));
    if (validToppingIds.length !== item.toppingIds.length) unavailableItems.push({ item, product, validToppingIds });
  });
  const subtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.item.quantity, 0);
  const checkoutDescription = [error && "checkout-error", unavailable && "catalog-unavailable", unavailableItems.length > 0 && "checkout-blocker", items.length > 30 && "cart-limit"].filter(Boolean).join(" ") || undefined;

  return <div className="cart-layout"><section className="cart-lines" aria-label="Produk dalam keranjang">
    {lines.map(({ item, product, toppings, unitPrice }) => <article className="cart-item" key={item.productId + item.toppingIds.join("-")}>
      <div className="cart-item-info"><h2>{product.name}</h2><p>{formatRupiah(product.promoPrice ?? product.price)} per produk</p>{toppings.length > 0 && <small className="cart-item-toppings">Topping: {toppings.map((topping) => topping.name + " (+" + formatRupiah(topping.price) + ")").join(", ")}</small>}</div>
      <div className="quantity-stepper" aria-label={"Jumlah " + product.name}><button type="button" aria-label={"Kurangi " + product.name} disabled={item.quantity <= 1} onClick={() => update(item.productId, item.toppingIds, item.quantity - 1)}><Minus size={15}/></button><output aria-live="polite">{item.quantity}</output><button type="button" aria-label={"Tambah " + product.name} disabled={item.quantity >= 99} onClick={() => update(item.productId, item.toppingIds, item.quantity + 1)}><Plus size={15}/></button></div>
      <strong className="cart-line-total">{formatRupiah(unitPrice * item.quantity)}</strong>
      <button className="remove-item" type="button" aria-label={"Hapus " + product.name + " dari keranjang"} onClick={() => remove(item.productId, item.toppingIds)}><Trash2 size={16}/></button>
    </article>)}
    {unavailableItems.map(({ item, product, validToppingIds }) => <article className="cart-unavailable" key={item.productId + item.toppingIds.join("-")}>
      <div><strong>{product?.name ?? item.productName ?? "Menu lama"}</strong><p>{product ? "Pilihan topping pada menu ini sudah berubah." : "Menu ini sudah tidak tersedia."}</p></div>
      <div className="cart-unavailable-actions">
        {product && <button className="text-button" type="button" onClick={() => setRepairError(replace(item.productId, item.toppingIds, validToppingIds, item.quantity, product.name) ? "" : "Jumlah menu ini akan melebihi batas 99 setelah topping diperbarui. Kurangi atau hapus salah satu item sejenis terlebih dahulu.")}>Lanjutkan dengan topping yang tersedia</button>}
        <button className="text-button" type="button" onClick={() => remove(item.productId, item.toppingIds)}>Hapus item</button>
      </div>
    </article>)}
    {unavailable && <article className="cart-unavailable" role="status"><strong>Menu belum dapat diperiksa.</strong><p>Keranjang tetap tersimpan. Muat ulang setelah koneksi kembali.</p></article>}
    {repairError && <p className="checkout-blocker" role="alert">{repairError}</p>}
    <Link className="text-button back-to-menu" href="/#menu"><ArrowRight size={14}/> Tambah menu lain</Link>
  </section><aside className="cart-summary"><h2>Ringkasan</h2><p><span>Subtotal</span><strong>{formatRupiah(subtotal)}</strong></p><small>Harga promo dan topping dihitung kembali saat pesanan dikirim.</small><div className="pickup-note"><strong>Pengambilan di kedai</strong><span>Tunjukkan kode pesanan saat mengambil pesanan.</span></div><form id="checkout" action={placeOrder} className="checkout-form"><input type="hidden" name="items" value={JSON.stringify(items.map(({ productId, quantity, toppingIds }) => ({ productId, quantity, toppingIds })))}/><label className="field-label" htmlFor="customer-name">Nama pemesan</label><input className="field" id="customer-name" name="customer_name" autoComplete="name" minLength={2} maxLength={80} required placeholder="Nama lengkap" aria-describedby={checkoutDescription}/>{error && <p className="checkout-error" id="checkout-error" role="alert">{orderErrors[error] ?? "Pesanan tidak dapat diproses."}</p>}{unavailable && <p className="checkout-blocker" id="catalog-unavailable" role="alert">Daftar menu belum dapat dimuat, jadi pesanan belum bisa dikirim. Keranjang tidak dihapus.</p>}{unavailableItems.length > 0 && <p className="checkout-blocker" id="checkout-blocker" role="alert">{unavailableItems.length} item perlu diperbarui atau dihapus sebelum pesanan dapat dikirim. Gunakan tombol pada item di sebelah kiri.</p>}{items.length > 30 && <p className="checkout-blocker" id="cart-limit" role="alert">Keranjang berisi lebih dari 30 pilihan menu. Hapus beberapa item agar pesanan dapat dikirim.</p>}<PlaceOrderButton disabled={!canOrder || unavailable || unavailableItems.length > 0 || items.length > 30 || !lines.length}/><small>Nama hanya digunakan untuk mengenali pesanan saat pengambilan.</small></form></aside></div>;
}
