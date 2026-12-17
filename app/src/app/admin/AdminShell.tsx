import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, Box, ClipboardList, FileText, LayoutDashboard, LogOut } from "lucide-react";
import { signOut } from "./signout";

const sections = [
  { id: "overview", href: "/admin", label: "Ringkasan", icon: LayoutDashboard },
  { id: "products", href: "/admin/products", label: "Produk", icon: Box },
  { id: "orders", href: "/admin/orders", label: "Pesanan", icon: ClipboardList },
  { id: "reports", href: "/admin/reports", label: "Laporan bulanan", icon: FileText },
] as const;

type AdminSection = (typeof sections)[number]["id"];

export function AdminShell({ userEmail, active, children }: { userEmail: string; active: AdminSection; children: ReactNode }) {
  return <main className="admin-shell" data-ui="app-screen">
    <header className="admin-topbar">
      <Link href="/" className="brand"><span className="brand-mark">AG</span><span>AYAM GUNTING<small>MALAYSIA · ADMIN</small></span></Link>
      <div className="admin-user"><span>{userEmail}</span><form action={signOut}><button className="text-button" type="submit"><LogOut size={15} aria-hidden="true"/> Keluar</button></form></div>
    </header>
    <div className="admin-layout">
      <aside className="admin-sidebar" aria-label="Navigasi admin">
        <p className="admin-sidebar-title">TOKO</p>
        <nav className="admin-nav">
          {sections.map(({ id, href, label, icon: Icon }) => <Link key={id} href={href} aria-current={active === id ? "page" : undefined}><Icon size={18} aria-hidden="true"/><span>{label}</span></Link>)}
        </nav>
        <Link href="/" className="admin-store-link"><ArrowLeft size={17} aria-hidden="true"/><span>Lihat katalog</span></Link>
      </aside>
      <div className="admin-content">{children}<footer className="admin-footer">Kelompok 9 · Sistem Informasi Penjualan dan Manajemen Produk</footer></div>
    </div>
  </main>;
}
