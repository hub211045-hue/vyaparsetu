export const VALID_GST_RATES = [0, 5, 12, 18, 28] as const;

export interface GstLineInput {
  unitPrice: number;
  quantity: number;
  gstRate?: number | null;
  hsnCode?: string | null;
}

export interface GstLineComputation {
  taxableAmount: number;
  gstRate: number;
  gstAmount: number;
  lineTotal: number;
}

export interface OrderTaxSummary {
  isIntraState: boolean;
  taxableSubtotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  taxTotal: number;
  grandTotal: number;
}

export function roundMoney(val: number): number {
  return Math.round(val * 100) / 100;
}

export function normalizeStateName(state?: string | null): string {
  return String(state ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Computes GST for a single wholesale line item (wholesale unit price is taxable value).
 */
export function computeGstForLine(line: GstLineInput): GstLineComputation {
  const rate = Math.max(0, Math.min(28, Number(line.gstRate ?? 0)));
  const taxableAmount = roundMoney(Number(line.unitPrice) * Number(line.quantity));
  const gstAmount = roundMoney((taxableAmount * rate) / 100);
  const lineTotal = roundMoney(taxableAmount + gstAmount);
  return { taxableAmount, gstRate: rate, gstAmount, lineTotal };
}

/**
 * Splits order-level GST into CGST+SGST for intra-state supply or IGST for inter-state supply.
 */
export function computeOrderTaxSummary(params: {
  wholesalerState?: string | null;
  shopkeeperState?: string | null;
  lines: GstLineComputation[];
}): OrderTaxSummary {
  const wState = normalizeStateName(params.wholesalerState);
  const sState = normalizeStateName(params.shopkeeperState);
  const isIntraState = Boolean(wState && sState && wState === sState);

  const taxableSubtotal = roundMoney(
    params.lines.reduce((acc, l) => acc + l.taxableAmount, 0)
  );
  const taxTotal = roundMoney(
    params.lines.reduce((acc, l) => acc + l.gstAmount, 0)
  );

  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  if (taxTotal > 0) {
    if (isIntraState) {
      cgstTotal = roundMoney(taxTotal / 2);
      sgstTotal = roundMoney(taxTotal - cgstTotal);
    } else {
      igstTotal = taxTotal;
    }
  }

  const grandTotal = roundMoney(taxableSubtotal + taxTotal);
  return {
    isIntraState,
    taxableSubtotal,
    cgstTotal,
    sgstTotal,
    igstTotal,
    taxTotal,
    grandTotal,
  };
}

export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}
