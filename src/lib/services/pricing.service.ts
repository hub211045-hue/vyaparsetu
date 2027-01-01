export interface WholesaleSlab {
  minQty: number;
  unitPrice: number;
}

export interface EffectivePricingResult {
  unitPrice: number;
  baseUnitPrice: number;
  appliedSlabMinQty: number | null;
  savingsPerUnit: number;
  freeQty: number;
  effectiveUnitPriceAfterFree: number;
  retailerMarginPerUnit: number | null;
  retailerMarginPercent: number | null;
}

/**
 * Normalizes raw JSON/unknown wholesale slab definitions into sorted ascending minQty tiers.
 */
export function parseWholesaleSlabs(raw: unknown): WholesaleSlab[] {
  if (!Array.isArray(raw)) return [];
  const clean: WholesaleSlab[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const minQty = Number((item as { minQty?: unknown }).minQty);
    const unitPrice = Number((item as { unitPrice?: unknown }).unitPrice);
    if (
      Number.isInteger(minQty) &&
      minQty >= 1 &&
      Number.isFinite(unitPrice) &&
      unitPrice > 0
    ) {
      clean.push({ minQty, unitPrice: Math.round(unitPrice * 100) / 100 });
    }
  }
  const deduped = new Map<number, number>();
  for (const s of clean) deduped.set(s.minQty, s.unitPrice);
  return Array.from(deduped.entries())
    .map(([minQty, unitPrice]) => ({ minQty, unitPrice }))
    .sort((a, b) => a.minQty - b.minQty);
}

/**
 * Evaluates tiered slab unit price, Buy-X-Get-Y free goods, and retailer profit margin vs MRP.
 */
export function calculateEffectivePricing(params: {
  basePrice: number;
  mrp?: number | null;
  quantity: number;
  wholesaleSlabs?: unknown;
  schemeBuyQty?: number | null;
  schemeFreeQty?: number | null;
}): EffectivePricingResult {
  const baseUnitPrice = Math.round(Number(params.basePrice || 0) * 100) / 100;
  const qty = Math.max(1, Math.floor(Number(params.quantity || 1)));
  const slabs = parseWholesaleSlabs(params.wholesaleSlabs);

  let appliedPrice = baseUnitPrice;
  let appliedSlabMinQty: number | null = null;
  for (const slab of slabs) {
    if (qty >= slab.minQty && slab.unitPrice <= appliedPrice) {
      appliedPrice = slab.unitPrice;
      appliedSlabMinQty = slab.minQty;
    }
  }

  const buyQty = params.schemeBuyQty ? Math.floor(Number(params.schemeBuyQty)) : 0;
  const bonusQty = params.schemeFreeQty ? Math.floor(Number(params.schemeFreeQty)) : 0;
  const freeQty =
    buyQty > 0 && bonusQty > 0 && qty >= buyQty
      ? Math.floor(qty / buyQty) * bonusQty
      : 0;

  const totalPaid = appliedPrice * qty;
  const totalReceivedUnits = qty + freeQty;
  const effectiveUnitPriceAfterFree =
    totalReceivedUnits > 0
      ? Math.round((totalPaid / totalReceivedUnits) * 100) / 100
      : appliedPrice;

  const mrpNum = params.mrp ? Number(params.mrp) : null;
  let retailerMarginPerUnit: number | null = null;
  let retailerMarginPercent: number | null = null;
  if (mrpNum && mrpNum > 0) {
    retailerMarginPerUnit =
      Math.round((mrpNum - effectiveUnitPriceAfterFree) * 100) / 100;
    retailerMarginPercent =
      Math.round((retailerMarginPerUnit / mrpNum) * 1000) / 10;
  }

  return {
    unitPrice: appliedPrice,
    baseUnitPrice,
    appliedSlabMinQty,
    savingsPerUnit: Math.max(
      0,
      Math.round((baseUnitPrice - appliedPrice) * 100) / 100
    ),
    freeQty,
    effectiveUnitPriceAfterFree,
    retailerMarginPerUnit,
    retailerMarginPercent,
  };
}
