"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type CartItem = { productId: string; productName?: string; quantity: number; toppingIds: string[] };
type CartContextValue = {
  items: CartItem[];
  itemCount: number;
  add: (productId: string, toppingIds?: string[], quantity?: number, productName?: string) => void;
  update: (productId: string, toppingIds: string[], quantity: number) => void;
  replace: (productId: string, oldToppingIds: string[], newToppingIds: string[], quantity: number, productName?: string) => boolean;
  remove: (productId: string, toppingIds?: string[]) => void;
  clear: () => void;
  hydrated: boolean;
};

const STORAGE_KEY = "ayam-gunting-cart-v1";
const MAX_ITEM_QUANTITY = 99;
const MAX_CART_VARIANTS = 30;
const CartContext = createContext<CartContextValue | null>(null);
const variantKey = (productId: string, toppingIds: string[] = []) => productId + ":" + [...toppingIds].sort().join(",");

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
      if (Array.isArray(saved)) {
        const normalizedItems: CartItem[] = saved.flatMap((value): CartItem[] => {
          if (!value || typeof value !== "object") return [];
          const item = value as Record<string, unknown>;
          if (typeof item.productId !== "string" || typeof item.quantity !== "number" || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 999) return [];
          const toppingIds = Array.isArray(item.toppingIds) ? item.toppingIds.filter((id): id is string => typeof id === "string").slice(0, 10) : [];
          return [{ productId: item.productId, productName: typeof item.productName === "string" ? item.productName : undefined, quantity: Math.min(MAX_ITEM_QUANTITY, item.quantity), toppingIds: [...new Set(toppingIds)] }];
        });
        setItems(normalizedItems);
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
    setHydrated(true);
  }, []);

  const clear = useCallback(() => {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* storage can be disabled by the browser */ }
    setItems((current) => current.length ? [] : current);
  }, []);

  useEffect(() => {
    if (hydrated) localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [hydrated, items]);

  const value = useMemo<CartContextValue>(() => ({
    items,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    hydrated,
    add(productId, toppingIds = [], quantity = 1, productName) {
      if (!productId || !Number.isInteger(quantity) || quantity < 1) return;
      const selectedToppings = [...new Set(toppingIds)].sort().slice(0, 10);
      const key = variantKey(productId, selectedToppings);
      setItems((current) => {
        const existing = current.find((item) => variantKey(item.productId, item.toppingIds) === key);
        if (existing) {
          if (existing.quantity + quantity > MAX_ITEM_QUANTITY) return current;
          return current.map((item) => variantKey(item.productId, item.toppingIds) === key ? { ...item, productName: productName ?? item.productName, quantity: existing.quantity + quantity } : item);
        }
        if (current.length >= MAX_CART_VARIANTS || quantity > MAX_ITEM_QUANTITY) return current;
        return [...current, { productId, productName, quantity, toppingIds: selectedToppings }];
      });
    },
    update(productId, toppingIds, quantity) {
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_ITEM_QUANTITY) return;
      const key = variantKey(productId, toppingIds);
      setItems((current) => current.map((item) => variantKey(item.productId, item.toppingIds) === key ? { ...item, quantity } : item));
    },
    replace(productId, oldToppingIds, newToppingIds, quantity, productName) {
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_ITEM_QUANTITY) return false;
      const oldKey = variantKey(productId, oldToppingIds);
      const selectedToppings = [...new Set(newToppingIds)].sort().slice(0, 10);
      const newKey = variantKey(productId, selectedToppings);
      const existingQuantity = items.find((item) => variantKey(item.productId, item.toppingIds) === newKey && newKey !== oldKey)?.quantity ?? 0;
      if (existingQuantity + quantity > MAX_ITEM_QUANTITY) return false;
      setItems((current) => {
        const previousItem = current.find((item) => variantKey(item.productId, item.toppingIds) === oldKey);
        const currentExistingQuantity = current.find((item) => variantKey(item.productId, item.toppingIds) === newKey && newKey !== oldKey)?.quantity ?? 0;
        if (currentExistingQuantity + quantity > MAX_ITEM_QUANTITY) return current;
        const mergedQuantity = quantity + currentExistingQuantity;
        return [
          ...current.filter((item) => {
            const key = variantKey(item.productId, item.toppingIds);
            return key !== oldKey && key !== newKey;
          }),
          { productId, productName: productName ?? previousItem?.productName, quantity: mergedQuantity, toppingIds: selectedToppings },
        ];
      });
      return true;
    },
    remove(productId, toppingIds = []) {
      const key = variantKey(productId, toppingIds);
      setItems((current) => current.filter((item) => variantKey(item.productId, item.toppingIds) !== key));
    },
    clear,
  }), [hydrated, items, clear]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error("useCart must be used within CartProvider");
  return value;
}
