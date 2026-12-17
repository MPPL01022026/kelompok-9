"use client";

import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { formatRupiah } from "@/lib/format";
import type { Product } from "@/lib/products";
import { standardToppings } from "@/lib/sample-products";
import { ModalDialog } from "@/app/ModalDialog";
import { saveProduct, setProductAvailability } from "./actions";
import { ProductSubmitButton } from "./ProductSubmitButton";

export function ProductManagement({ products, initialEditId, initialOpen, notice, formError, loadError = false }: { products: Product[]; initialEditId?: string; initialOpen?: boolean; notice?: string; formError?: string; loadError?: boolean }) {
  const [open, setOpen] = useState(Boolean(initialOpen));
  const [editing, setEditing] = useState<Product | null>(() => products.find((product) => product.id === initialEditId) ?? null);
  const [formVersion, setFormVersion] = useState(0);
  const toppingsDefault = standardToppings.map((topping) => `${topping.name} | ${topping.price}`).join("\n");

  useEffect(() => {
    if (notice === "product-saved" || notice === "product-status") {
      setOpen(false);
      setEditing(null);
      return;
    }
    if (!formError && !initialEditId) return;
    setEditing(products.find((product) => product.id === initialEditId) ?? null);
    setOpen(true);
  }, [formError, initialEditId, notice, products]);

  function openNewProduct() {
    setEditing(null);
    setFormVersion((version) => version + 1);
    setOpen(true);
  }

  function openProduct(product: Product) {
    setEditing(product);
    setFormVersion((version) => version + 1);
    setOpen(true);
  }

  const noticeText: Record<string, string> = {
    "product-saved": "Perubahan produk telah disimpan.",
    "product-status": "Status ketersediaan produk telah diperbarui.",
    "product-error": "Status produk tidak dapat diperbarui. Coba lagi.",
  };

  return <>
    {notice && <div className={"admin-alert" + (notice.endsWith("error") ? " is-error" : "")} role="status">{noticeText[notice] ?? "Permintaan tidak dapat diproses."}</div>}
    <section className="admin-panel">
      <div className="admin-panel-heading"><div><h2>Daftar produk</h2><p>Ubah harga, promo, pilihan topping, atau ketersediaan menu.</p></div><button className="button-primary" type="button" disabled={loadError} onClick={openNewProduct}><Plus size={17} aria-hidden="true"/> Tambah produk</button></div>
      {formError && <div className="admin-alert is-error" role="alert">{formError === "invalid" ? "Periksa nama, kategori, dan harga. Promo hero harus memakai produk aktif dengan harga promo; topping gunakan format Nama | Harga." : "Produk gagal disimpan. Periksa isian dan koneksi basis data."}</div>}
      {loadError && <div className="admin-alert is-error" role="alert">Daftar produk tidak dapat dimuat. Muat ulang sebelum membuat perubahan.</div>}
      {!loadError && (products.length ? <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th scope="col">Produk</th><th scope="col">Kategori</th><th scope="col">Harga</th><th scope="col">Hero</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Tindakan</span></th></tr></thead><tbody>
        {products.map((product) => <tr key={product.id}>
          <td><strong>{product.name}</strong><small>{product.description || "Tanpa deskripsi"}</small>{product.toppings.length > 0 && <small>Topping: {product.toppings.map((topping) => topping.name).join(", ")}</small>}</td>
          <td>{product.category}</td>
          <td>{product.promoPrice !== null ? <span className="admin-price-promo"><del>{formatRupiah(product.price)}</del><strong>{formatRupiah(product.promoPrice)}</strong></span> : formatRupiah(product.price)}</td>
          <td>{product.isHeroFeatured ? <span className="status-chip is-active">Promo utama</span> : "—"}</td>
          <td><span className={"status-chip" + (product.isActive ? " is-active" : "")}>{product.isActive ? "Aktif" : "Nonaktif"}</span></td>
          <td className="table-actions"><button className="text-button" type="button" aria-haspopup="dialog" onClick={() => openProduct(product)}>Ubah</button><form action={setProductAvailability}><input type="hidden" name="id" value={product.id}/><input type="hidden" name="active" value={String(!product.isActive)}/><button className="text-button" type="submit">{product.isActive ? "Nonaktifkan" : "Aktifkan"}</button></form></td>
        </tr>)}
      </tbody></table></div> : <div className="catalog-empty"><h3>Belum ada produk</h3><p>Tambahkan menu pertama agar pelanggan dapat mulai memesan.</p><button type="button" className="button-primary" onClick={openNewProduct}><Plus size={17} aria-hidden="true"/> Tambah produk</button></div>)}
    </section>

    <ModalDialog open={open} onClose={() => setOpen(false)} label={editing ? `Ubah ${editing.name}` : "Tambah produk"}>
      <section className="modal-card" aria-labelledby="product-modal-title">
        <header className="modal-heading"><div><h2 id="product-modal-title">{editing ? "Ubah produk" : "Tambah produk"}</h2><p>Isi informasi menu, harga, dan topping yang tersedia.</p></div><button className="modal-close" type="button" aria-label="Tutup formulir" onClick={() => setOpen(false)}><X size={20}/></button></header>
        <form key={formVersion} className="admin-form product-form" action={saveProduct}>
          {editing && <input type="hidden" name="id" value={editing.id}/>}
          <label className="field-label" htmlFor="product-name">Nama produk</label><input className="field" id="product-name" name="name" maxLength={100} required defaultValue={editing?.name ?? ""}/>
          <label className="field-label" htmlFor="product-category">Kategori</label><input className="field" id="product-category" name="category" maxLength={40} required defaultValue={editing?.category ?? "Menu"}/>
          <label className="field-label" htmlFor="product-description">Deskripsi</label><textarea className="field" id="product-description" name="description" maxLength={500} rows={3} defaultValue={editing?.description ?? ""}/>
          <div className="modal-field-row"><div><label className="field-label" htmlFor="product-price">Harga normal (rupiah)</label><input className="field" id="product-price" name="price" type="number" min="1" step="1" inputMode="numeric" required defaultValue={editing?.price ?? ""}/></div><div><label className="field-label" htmlFor="product-promo-price">Harga promo (opsional)</label><input className="field" id="product-promo-price" name="promo_price" type="number" min="1" step="1" inputMode="numeric" defaultValue={editing?.promoPrice ?? ""}/></div></div>
          <small>Kosongkan harga promo jika menu dijual dengan harga normal.</small>
          <label className="checkbox-field"><input name="is_hero_featured" type="checkbox" defaultChecked={editing?.isHeroFeatured ?? false}/> Tampilkan sebagai promo utama di hero</label>
          <small>Centang hanya untuk satu produk aktif yang memiliki harga promo. Pilihan baru menggantikan promo hero sebelumnya.</small>
          <label className="field-label" htmlFor="hero-promo-label">Label promo</label><input className="field" id="hero-promo-label" name="hero_promo_label" maxLength={40} defaultValue={editing?.heroPromoLabel ?? ""} placeholder="Promo akhir tahun"/>
          <label className="field-label" htmlFor="hero-promo-title">Judul banner (opsional)</label><input className="field" id="hero-promo-title" name="hero_promo_title" maxLength={100} defaultValue={editing?.heroPromoTitle ?? ""} placeholder={editing?.name ?? "Contoh: Promo akhir tahun"}/>
          <label className="field-label" htmlFor="hero-promo-description">Teks banner (opsional)</label><textarea className="field" id="hero-promo-description" name="hero_promo_description" maxLength={240} rows={2} defaultValue={editing?.heroPromoDescription ?? ""} placeholder={editing?.description ?? "Tulis penjelasan singkat promo"}/>
          <label className="field-label" htmlFor="hero-promo-image">Foto banner</label><select className="field" id="hero-promo-image" name="hero_promo_image" defaultValue={editing?.heroPromoImage ?? ""}><option value="">Foto otomatis sesuai menu</option><option value="/images/ayam-gunting-hero.jpg">Ayam Gunting</option><option value="/images/menu-fries.jpg">Kentang Goreng</option><option value="/images/menu-chicken-ball.jpg">Chicken Ball</option><option value="/images/menu-fire-wings.jpg">Fire Chicken Wings</option></select>
          <label className="field-label" htmlFor="product-toppings">Pilihan topping</label><textarea className="field" id="product-toppings" name="toppings" maxLength={500} rows={5} defaultValue={editing ? editing.toppings.map((topping) => `${topping.name} | ${topping.price}`).join("\n") : toppingsDefault} placeholder={"Keju parut | 3000\nRumput laut (nori) | 2000"}/><small>Secara default semua menu memakai topping standar. Ubah atau kosongkan bila pilihan berbeda. Satu topping per baris: Nama | Harga. Maksimal 10.</small>
          <label className="checkbox-field"><input name="is_active" type="checkbox" defaultChecked={editing?.isActive ?? true}/> Tampilkan sebagai produk aktif</label>
          <div className="form-actions"><ProductSubmitButton editing={Boolean(editing)}/><button className="button-secondary" type="button" onClick={() => setOpen(false)}>Batal</button></div>
        </form>
      </section>
    </ModalDialog>
  </>;
}
