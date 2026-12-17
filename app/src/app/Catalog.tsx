"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { ArrowRight, Check, Search, X } from "lucide-react";
import type { Product } from "@/lib/products";
import { formatRupiah } from "@/lib/format";
import { AddToCartButton } from "./AddToCartButton";
import { ModalDialog } from "./ModalDialog";

export function Catalog({ products, bestSellerIds = [] }: { products: Product[]; bestSellerIds?: string[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Semua");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cartNotice, setCartNotice] = useState("");
  const categories = useMemo(() => ["Semua", ...new Set(products.map((product) => product.category))], [products]);
  const imageFor = (name: string) => {
    const label = name.toLocaleLowerCase("id-ID");
    if (label.includes("kentang") || label.includes("fries")) return "/images/menu-fries.jpg";
    if (label.includes("ball") || label.includes("nugget")) return "/images/menu-chicken-ball.jpg";
    if (label.includes("wing") || label.includes("sayap")) return "/images/menu-fire-wings.jpg";
    if (label.includes("ayam") || label.includes("chicken")) return "/images/ayam-gunting-hero.jpg";
    return null;
  };
  const visible = products.filter((product) => {
    const matchesQuery = `${product.name} ${product.description} ${product.category}`.toLocaleLowerCase("id-ID").includes(query.toLocaleLowerCase("id-ID"));
    return matchesQuery && (category === "Semua" || product.category === category);
  });

  return <>
    <div className="catalog-controls" aria-label="Cari dan saring produk">
      <label className="catalog-search"><Search size={17} aria-hidden="true" /><span className="sr-only">Cari produk</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari nama menu" type="search" /></label>
      <div className="catalog-categories" aria-label="Kategori produk">
        {categories.map((item) => <button key={item} type="button" className={`category-chip${category === item ? " is-selected" : ""}`} aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}
      </div>
    </div>
    {cartNotice && <p className="cart-added-notice" role="status"><Check size={17} aria-hidden="true"/>{cartNotice}</p>}
    {visible.length ? <div className="menu-grid">{visible.map((product) => <article className="product-card" key={product.id}>
      {imageFor(product.name) && <div className="product-photo"><Image src={imageFor(product.name)!} alt={`Foto ilustrasi ${product.name}`} fill sizes="(max-width: 600px) 100vw, (max-width: 1100px) 50vw, 25vw" /></div>}
      {bestSellerIds.includes(product.id) && <span className="product-badge bestseller-badge">Terlaris</span>}
      {product.promoPrice !== null && <span className="product-badge promo-badge">Promo</span>}
      <div className="product-info"><div className="product-row"><h3>{product.name}</h3><span className="price">{product.promoPrice !== null ? <><del>{formatRupiah(product.price)}</del><strong>{formatRupiah(product.promoPrice)}</strong></> : formatRupiah(product.price)}</span></div><p>{product.description}</p>{product.toppings.length > 0 && <small className="card-toppings">Topping tersedia</small>}<button className="product-link" type="button" aria-haspopup="dialog" aria-label={"Lihat detail " + product.name} onClick={() => { setCartNotice(""); setSelectedProduct(product); }}><span>Lihat menu</span><span><ArrowRight size={15} aria-hidden="true" /></span></button></div>
    </article>)}</div> : <div className="catalog-empty" role="status"><h3>{products.length ? "Menu tidak ditemukan" : "Menu belum tersedia"}</h3><p>{products.length ? "Ubah kata pencarian atau pilih kategori lain." : "Silakan periksa kembali nanti."}</p>{(query || category !== "Semua") && <button className="text-button" type="button" onClick={() => { setQuery(""); setCategory("Semua"); }}>Hapus filter</button>}</div>}
    <p className="catalog-count" aria-live="polite">Menampilkan {visible.length} dari {products.length} menu</p>
    <ModalDialog open={Boolean(selectedProduct)} onClose={() => setSelectedProduct(null)} label={selectedProduct ? `Detail ${selectedProduct.name}` : "Detail produk"}>
      {selectedProduct && <section className="product-modal-layout" aria-labelledby="product-modal-title">
        <figure className="product-modal-photo"><Image src={imageFor(selectedProduct.name) ?? "/images/ayam-gunting-hero.jpg"} alt={`Foto ilustrasi ${selectedProduct.name}`} fill sizes="(max-width: 700px) 100vw, 420px"/></figure>
        <div className="product-modal-content"><button className="modal-close product-modal-close" type="button" aria-label="Tutup detail produk" onClick={() => setSelectedProduct(null)}><X size={20}/></button><p className="detail-category">{selectedProduct.category}</p><h2 id="product-modal-title">{selectedProduct.name}</h2><p className="product-modal-description">{selectedProduct.description}</p><p className="detail-price">{selectedProduct.promoPrice !== null ? <><del>{formatRupiah(selectedProduct.price)}</del><strong>{formatRupiah(selectedProduct.promoPrice)}</strong></> : formatRupiah(selectedProduct.price)}</p><AddToCartButton product={selectedProduct} onAdded={(product) => { setCartNotice(`${product.name} ditambahkan ke keranjang.`); setSelectedProduct(null); }}/></div>
      </section>}
    </ModalDialog>
  </>;
}
