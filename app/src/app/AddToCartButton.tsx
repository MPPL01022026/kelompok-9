"use client";

import { useState } from "react";
import { ShoppingBag } from "lucide-react";
import { useCart } from "./CartProvider";
import type { Product } from "@/lib/products";
import { formatRupiah } from "@/lib/format";

export function AddToCartButton({ product, onAdded }: { product: Product; onAdded?: (product: Product) => void }) {
  const { add, items } = useCart();
  const [added, setAdded] = useState(false);
  const [selectedToppingIds, setSelectedToppingIds] = useState<string[]>([]);
  const selectedKey = [...selectedToppingIds].sort().join(",");
  const existingVariant = items.find((item) => item.productId === product.id && [...item.toppingIds].sort().join(",") === selectedKey);
  const limitMessage = existingVariant && existingVariant.quantity >= 99
    ? "Jumlah pilihan menu ini sudah mencapai batas 99."
    : !existingVariant && items.length >= 30
      ? "Keranjang sudah mencapai batas 30 pilihan menu. Hapus satu item untuk menambah menu lain."
      : "";
  const basePrice = product.promoPrice ?? product.price;
  const selectedToppings = product.toppings.filter((topping) => selectedToppingIds.includes(topping.id));
  const total = basePrice + selectedToppings.reduce((sum, topping) => sum + topping.price, 0);
  return <div className="add-to-cart-wrap">
    {product.toppings.length > 0 && <fieldset className="topping-options"><legend>Tambahan topping</legend>{product.toppings.map((topping) => <label key={topping.id}><input type="checkbox" checked={selectedToppingIds.includes(topping.id)} onChange={(event) => setSelectedToppingIds((current) => event.target.checked ? [...current, topping.id] : current.filter((id) => id !== topping.id))}/><span>{topping.name}</span><strong>+{formatRupiah(topping.price)}</strong></label>)}</fieldset>}
    <button className="button-primary" type="button" disabled={Boolean(limitMessage)} onClick={() => { add(product.id, selectedToppingIds, 1, product.name); setAdded(true); onAdded?.(product); }}><ShoppingBag size={15} aria-hidden="true"/> Tambah · {formatRupiah(total)}</button>
    {limitMessage && <p className="added-feedback" role="status">{limitMessage}</p>}
    {added && <p className="added-feedback" role="status">{product.name} ditambahkan ke keranjang.</p>}
  </div>;
}
