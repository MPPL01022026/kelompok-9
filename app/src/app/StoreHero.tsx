import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import type { Product } from "@/lib/products";
import { formatRupiah } from "@/lib/format";

function imageFor(name: string) {
  const label = name.toLocaleLowerCase("id-ID");
  if (label.includes("kentang") || label.includes("fries")) return "/images/menu-fries.jpg";
  if (label.includes("ball") || label.includes("nugget")) return "/images/menu-chicken-ball.jpg";
  if (label.includes("wing") || label.includes("sayap")) return "/images/menu-fire-wings.jpg";
  return "/images/ayam-gunting-hero.jpg";
}

export function StoreHero({ products }: { products: Product[] }) {
  const promos = products
    .filter((product) => product.isHeroFeatured && product.promoPrice !== null && product.promoPrice > 0 && product.promoPrice < product.price);
  const promo = promos[0];

  if (!promo) {
    return (
      <section className="shop-hero">
        <div className="shop-hero-copy">
          <h1>Ayam gunting.</h1>
          <p className="shop-lead">Ayam goreng khas Malaysia.</p>
          <p className="shop-intro">Pilih ayam gunting atau camilan lain, pesan lewat katalog, lalu ambil langsung di kedai.</p>
          <div className="shop-hero-actions">
            <a className="button-primary" href="#menu">Pilih menu <ArrowRight size={17} /></a>
            <Link className="shop-secondary-link" href="/cart">Lihat keranjang <ArrowUpRight size={16} /></Link>
          </div>
          <p className="shop-pickup-note">Pesanan untuk diambil di kedai</p>
        </div>
        <figure className="shop-hero-photo">
          <Image src="/images/ayam-gunting-hero.jpg" alt="Potongan ayam goreng renyah dengan saus" fill priority sizes="(max-width: 760px) 100vw, 54vw" />
        </figure>
      </section>
    );
  }

  const promoPrice = promo.promoPrice!;
  const savings = promo.price - promoPrice;
  const discountPercent = Math.round((savings / promo.price) * 100);

  return (
    <section className="shop-hero promo-hero" aria-labelledby="promo-hero-title">
      <div className="shop-hero-copy promo-hero-copy">
        <p className="promo-hero-kicker">{promo.heroPromoLabel || "Promo akhir tahun"}</p>
        <h1 id="promo-hero-title">{promo.heroPromoTitle || promo.name}</h1>
        <p className="shop-lead">{promo.heroPromoDescription || promo.description}</p>
        <div className="promo-hero-offer" aria-label={`Harga promo ${formatRupiah(promoPrice)}`}>
          <del>{formatRupiah(promo.price)}</del>
          <strong>{formatRupiah(promoPrice)}</strong>
          <span>Hemat {formatRupiah(savings)} ({discountPercent}%)</span>
        </div>
        <p className="promo-hero-note">Harga promo untuk menu. Topping dihitung terpisah.</p>
        <div className="shop-hero-actions">
          <Link className="button-primary" href={`/products/${promo.id}`}>Pesan menu ini <ArrowRight size={17} /></Link>
          <a className="shop-secondary-link" href="#menu">Lihat semua menu <ArrowUpRight size={16} /></a>
        </div>
        <p className="shop-pickup-note">Pesanan untuk diambil di kedai</p>
      </div>
      <figure className="shop-hero-photo promo-hero-photo">
        <Image src={promo.heroPromoImage || imageFor(promo.name)} alt={`Foto ilustrasi ${promo.name}`} fill priority sizes="(max-width: 760px) 100vw, 54vw" />
        <span className="promo-hero-stamp">Hemat {discountPercent}%</span>
      </figure>
    </section>
  );
}
