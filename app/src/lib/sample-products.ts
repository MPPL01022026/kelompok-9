import type { Product } from "@/lib/products";

export const standardToppings = [
  { id: "keju", name: "Keju parut", price: 3000 },
  { id: "nori", name: "Rumput laut (nori)", price: 2000 },
  { id: "bbq", name: "Bubuk BBQ", price: 2000 },
];

export const sampleProducts: Product[] = [
  { id: "ayam-gunting", name: "Ayam Gunting", description: "Ayam renyah berbumbu, dipotong praktis untuk dinikmati.", price: 15000, promoPrice: null, category: "Favorit", emoji: "", isActive: true, isHeroFeatured: false, heroPromoLabel: "", heroPromoTitle: "", heroPromoDescription: "", heroPromoImage: "", toppings: standardToppings },
  { id: "kentang-goreng", name: "Kentang Goreng", description: "Kentang goreng keemasan dengan tekstur renyah.", price: 10000, promoPrice: null, category: "Camilan", emoji: "", isActive: true, isHeroFeatured: false, heroPromoLabel: "", heroPromoTitle: "", heroPromoDescription: "", heroPromoImage: "", toppings: standardToppings },
  { id: "chicken-ball", name: "Chicken Ball", description: "Bola ayam gurih untuk teman ngemil.", price: 12000, promoPrice: null, category: "Camilan", emoji: "", isActive: true, isHeroFeatured: false, heroPromoLabel: "", heroPromoTitle: "", heroPromoDescription: "", heroPromoImage: "", toppings: standardToppings },
  { id: "fire-chicken-wings", name: "Fire Chicken Wings", description: "Sayap ayam dengan sensasi bumbu pedas.", price: 18000, promoPrice: null, category: "Pedas", emoji: "", isActive: true, isHeroFeatured: false, heroPromoLabel: "", heroPromoTitle: "", heroPromoDescription: "", heroPromoImage: "", toppings: standardToppings },
];
