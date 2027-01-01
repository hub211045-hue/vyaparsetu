"use client";

import React, { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from "react";
import {
  calculateEffectivePricing,
  type WholesaleSlab,
} from "@/lib/services/pricing.service";
import { computeGstForLine } from "@/lib/services/gst.service";

export interface CartItem {
  productId: string;
  name: string;
  brand: string;
  unit: string;
  imageUrl?: string | null;
  sellingPrice: number;
  mrp?: number | null;
  hsnCode?: string | null;
  gstRate?: number;
  barcode?: string | null;
  wholesaleSlabs?: WholesaleSlab[];
  schemeBuyQty?: number | null;
  schemeFreeQty?: number | null;
  minOrderQty: number;
  quantity: number;
  wholesalerId: string;
  wholesalerName: string;
  wholesalerState?: string | null;
}

export interface PricedCartItem extends CartItem {
  effectiveUnitPrice: number;
  freeQty: number;
  taxableAmount: number;
  gstAmount: number;
  lineTotal: number;
  appliedSlabMinQty: number | null;
  savingsTotal: number;
}

const STORAGE_KEY = "vyaparsetu_b2b_cart_v1";
const EMPTY_CART: CartItem[] = [];
const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedParsed: CartItem[] = EMPTY_CART;

function readStore(): CartItem[] {
  if (typeof window === "undefined") return EMPTY_CART;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedParsed;
    cachedRaw = raw;
    if (!raw) {
      cachedParsed = EMPTY_CART;
      return cachedParsed;
    }
    const parsed = JSON.parse(raw);
    cachedParsed = Array.isArray(parsed) ? (parsed as CartItem[]) : EMPTY_CART;
    return cachedParsed;
  } catch {
    return EMPTY_CART;
  }
}

function writeStore(next: CartItem[]) {
  if (typeof window === "undefined") return;
  const raw = JSON.stringify(next);
  cachedRaw = raw;
  cachedParsed = next;
  window.localStorage.setItem(STORAGE_KEY, raw);
  listeners.forEach((fn) => fn());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) listener();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

interface CartContextValue {
  items: CartItem[];
  totalItems: number;
  totalValue: number;
  groupedByWholesaler: Array<{
    wholesalerId: string;
    wholesalerName: string;
    wholesalerState?: string | null;
    taxableSubtotal: number;
    gstTotal: number;
    subtotal: number;
    savingsTotal: number;
    items: PricedCartItem[];
  }>;
  addItem: (item: Omit<CartItem, "quantity">, qty?: number) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clearWholesaler: (wholesalerId: string) => void;
  clearAll: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const items = useSyncExternalStore(subscribe, readStore, () => EMPTY_CART);

  const addItem = useCallback((item: Omit<CartItem, "quantity">, qty?: number) => {
    const current = readStore();
    const desiredQty = Math.max(qty ?? item.minOrderQty, item.minOrderQty);
    const idx = current.findIndex((i) => i.productId === item.productId);
    if (idx >= 0) {
      const next = [...current];
      next[idx] = {
        ...next[idx],
        quantity: next[idx].quantity + desiredQty,
      };
      writeStore(next);
    } else {
      writeStore([...current, { ...item, quantity: desiredQty }]);
    }
  }, []);

  const updateQuantity = useCallback((productId: string, quantity: number) => {
    const current = readStore();
    const target = current.find((i) => i.productId === productId);
    if (!target) return;
    if (quantity <= 0) {
      writeStore(current.filter((i) => i.productId !== productId));
      return;
    }
    const clamped = Math.max(quantity, target.minOrderQty);
    writeStore(
      current.map((i) =>
        i.productId === productId ? { ...i, quantity: clamped } : i
      )
    );
  }, []);

  const removeItem = useCallback((productId: string) => {
    writeStore(readStore().filter((i) => i.productId !== productId));
  }, []);

  const clearWholesaler = useCallback((wholesalerId: string) => {
    writeStore(readStore().filter((i) => i.wholesalerId !== wholesalerId));
  }, []);

  const clearAll = useCallback(() => {
    writeStore([]);
  }, []);

  const value = useMemo<CartContextValue>(() => {
    const map = new Map<
      string,
      {
        wholesalerId: string;
        wholesalerName: string;
        wholesalerState?: string | null;
        taxableSubtotal: number;
        gstTotal: number;
        subtotal: number;
        savingsTotal: number;
        items: PricedCartItem[];
      }
    >();
    let totalItems = 0;
    let totalValue = 0;

    for (const item of items) {
      totalItems += item.quantity;
      const pricing = calculateEffectivePricing({
        basePrice: item.sellingPrice,
        mrp: item.mrp ?? null,
        quantity: item.quantity,
        wholesaleSlabs: item.wholesaleSlabs,
        schemeBuyQty: item.schemeBuyQty,
        schemeFreeQty: item.schemeFreeQty,
      });
      const gstCalc = computeGstForLine({
        unitPrice: pricing.unitPrice,
        quantity: item.quantity,
        gstRate: item.gstRate ?? 0,
        hsnCode: item.hsnCode,
      });
      const savingsTotal = Math.round(pricing.savingsPerUnit * item.quantity * 100) / 100;
      totalValue += gstCalc.lineTotal;

      const pricedItem: PricedCartItem = {
        ...item,
        effectiveUnitPrice: pricing.unitPrice,
        freeQty: pricing.freeQty,
        taxableAmount: gstCalc.taxableAmount,
        gstAmount: gstCalc.gstAmount,
        lineTotal: gstCalc.lineTotal,
        appliedSlabMinQty: pricing.appliedSlabMinQty,
        savingsTotal,
      };

      const group = map.get(item.wholesalerId) ?? {
        wholesalerId: item.wholesalerId,
        wholesalerName: item.wholesalerName,
        wholesalerState: item.wholesalerState ?? null,
        taxableSubtotal: 0,
        gstTotal: 0,
        subtotal: 0,
        savingsTotal: 0,
        items: [],
      };
      group.taxableSubtotal = Math.round((group.taxableSubtotal + gstCalc.taxableAmount) * 100) / 100;
      group.gstTotal = Math.round((group.gstTotal + gstCalc.gstAmount) * 100) / 100;
      group.subtotal = Math.round((group.subtotal + gstCalc.lineTotal) * 100) / 100;
      group.savingsTotal = Math.round((group.savingsTotal + savingsTotal) * 100) / 100;
      group.items.push(pricedItem);
      map.set(item.wholesalerId, group);
    }

    return {
      items,
      totalItems,
      totalValue: Math.round(totalValue * 100) / 100,
      groupedByWholesaler: Array.from(map.values()),
      addItem,
      updateQuantity,
      removeItem,
      clearWholesaler,
      clearAll,
    };
  }, [items, addItem, updateQuantity, removeItem, clearWholesaler, clearAll]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}
