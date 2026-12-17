"use client";

import { useEffect, type MouseEvent } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { useCart } from "@/app/CartProvider";

export function OrderReceipt({ id, order }: { id: string; order: { customerName: string; status: string; totalAmount: number; items: { name: string; quantity: number; toppings: string[] }[] } }) {
  const { clear, hydrated } = useCart();
  useEffect(() => { if (hydrated) clear(); }, [clear, hydrated]);
  const statusLabel = order.status === "completed" ? "Pesanan selesai" : order.status === "cancelled" ? "Pesanan dibatalkan" : "Pesanan menunggu diproses";
  function navigateTo(path: string) {
    return (event: MouseEvent<HTMLAnchorElement>) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      clear();
      window.location.assign(path);
    };
  }

  return <main className="order-receipt"><section><span className="receipt-check"><Check size={25}/></span><h1>Terima kasih sudah memesan.</h1><p>{statusLabel}. Tunjukkan kode pesanan ini saat mengambil pesanan di kedai.</p><div className="receipt-order"><p>Atas nama <strong>{order.customerName}</strong></p><ul>{order.items.map((item, index) => <li key={item.name + index}><span>{item.quantity} x {item.name}</span>{item.toppings.length > 0 && <small>Topping: {item.toppings.join(", ")}</small>}</li>)}</ul><strong>Total {new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(order.totalAmount)}</strong></div><div className="receipt-code"><span>Kode pesanan</span><strong>{id.toUpperCase()}</strong></div><div className="receipt-actions"><Link prefetch={false} className="button-primary" href="/#menu" onClick={navigateTo("/#menu")}>Kembali ke menu</Link><Link prefetch={false} className="text-link" href="/" onClick={navigateTo("/")}>Kembali ke beranda</Link></div></section></main>;
}
