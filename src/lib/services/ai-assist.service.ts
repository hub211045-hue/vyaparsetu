export interface MatchableCatalogProduct {
  id: string;
  name: string;
  brand: string;
  sku?: string | null;
  barcode?: string | null;
  unit: string;
  sellingPrice: number;
  minOrderQty: number;
  wholesalerId: string;
  wholesalerName: string;
}

export interface ParsedParchiLine {
  rawLine: string;
  requestedQty: number;
  matchedProduct: MatchableCatalogProduct | null;
  confidence: number;
  alternatives: MatchableCatalogProduct[];
}

const STOP_WORDS = new Set([
  "box",
  "boxes",
  "carton",
  "cartons",
  "pack",
  "packs",
  "packet",
  "packets",
  "bag",
  "bags",
  "piece",
  "pieces",
  "pcs",
  "kg",
  "kgs",
  "ltr",
  "litre",
  "dozen",
  "case",
  "cases",
  "bhej",
  "bhejo",
  "chahiye",
  "dena",
  "daalo",
  "aur",
  "and",
  "of",
  "ka",
  "ki",
  "ke",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9.\s-]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

/**
 * Parses an Indian Kirana wholesale parchi / Hinglish quick order message
 * (e.g. "10 carton fortune mustard oil, 5 box colgate, 20 bag basmati") into
 * ranked catalogue matches without hallucinating SKUs.
 */
export function parseParchiTextToCartMatches(
  rawText: string,
  catalogue: MatchableCatalogProduct[]
): ParsedParchiLine[] {
  const chunks = rawText
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 40);

  return chunks.map((chunk) => {
    const qtyMatch = chunk.match(/(?:^|\s)(\d{1,5})(?:\s|$|x|\*)/i);
    const parsedQty = qtyMatch ? Math.max(1, Number.parseInt(qtyMatch[1], 10)) : 1;
    const lineTokens = tokenize(chunk.replace(/\b\d{1,5}\b/g, " "));

    const scored = catalogue
      .map((prod) => {
        const hayTokens = tokenize(
          `${prod.name} ${prod.brand} ${prod.sku ?? ""} ${prod.barcode ?? ""}`
        );
        const hayJoined = `${prod.name} ${prod.brand} ${prod.sku ?? ""}`.toLowerCase();
        if (lineTokens.length === 0) return { prod, score: 0 };

        let hits = 0;
        for (const tok of lineTokens) {
          if (hayTokens.includes(tok)) hits += 1.0;
          else if (hayJoined.includes(tok)) hits += 0.65;
        }
        const score = Math.min(1, hits / Math.max(1, lineTokens.length));
        return { prod, score };
      })
      .filter((x) => x.score >= 0.34)
      .sort((a, b) => b.score - a.score);

    const best = scored[0] ?? null;
    const qty = best
      ? Math.max(parsedQty, best.prod.minOrderQty)
      : parsedQty;

    return {
      rawLine: chunk,
      requestedQty: qty,
      matchedProduct: best ? best.prod : null,
      confidence: best ? Math.round(best.score * 100) : 0,
      alternatives: scored.slice(1, 4).map((x) => x.prod),
    };
  });
}

export interface OrderHistorySample {
  productId: string | null;
  productName: string;
  quantity: number;
  createdAt: Date;
}

export interface SmartRestockPrediction {
  productId: string;
  productName: string;
  avgOrderQty: number;
  orderCount: number;
  avgCycleDays: number;
  daysSinceLastOrder: number;
  urgencyScore: number;
  reason: string;
}

/**
 * Predicts upcoming kirana SKU stockouts from historical purchase cadence.
 */
export function computeSmartRestockPredictions(
  samples: OrderHistorySample[],
  now = new Date()
): SmartRestockPrediction[] {
  const grouped = new Map<
    string,
    { name: string; dates: number[]; quantities: number[] }
  >();

  for (const s of samples) {
    if (!s.productId) continue;
    const existing = grouped.get(s.productId) ?? {
      name: s.productName,
      dates: [],
      quantities: [],
    };
    existing.dates.push(s.createdAt.getTime());
    existing.quantities.push(s.quantity);
    grouped.set(s.productId, existing);
  }

  const results: SmartRestockPrediction[] = [];
  const DAY_MS = 24 * 60 * 60 * 1000;

  for (const [productId, data] of grouped.entries()) {
    const sortedDates = [...data.dates].sort((a, b) => a - b);
    const lastTs = sortedDates[sortedDates.length - 1];
    const daysSinceLast = Math.max(
      0,
      Math.round((now.getTime() - lastTs) / DAY_MS)
    );

    let avgCycleDays = 14;
    if (sortedDates.length >= 2) {
      const gaps: number[] = [];
      for (let i = 1; i < sortedDates.length; i++) {
        gaps.push(Math.max(1, (sortedDates[i] - sortedDates[i - 1]) / DAY_MS));
      }
      avgCycleDays = Math.max(
        3,
        Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length)
      );
    }

    const avgOrderQty = Math.max(
      1,
      Math.round(
        data.quantities.reduce((a, b) => a + b, 0) / data.quantities.length
      )
    );

    const ratio = daysSinceLast / avgCycleDays;
    const urgencyScore = Math.min(100, Math.round(ratio * 75));
    const reason =
      sortedDates.length >= 2
        ? `Ordered ${sortedDates.length}x (every ~${avgCycleDays} days) · Last bought ${daysSinceLast}d ago`
        : `Last ordered ${daysSinceLast} days ago · Avg ${avgOrderQty} units`;

    results.push({
      productId,
      productName: data.name,
      avgOrderQty,
      orderCount: sortedDates.length,
      avgCycleDays,
      daysSinceLastOrder: daysSinceLast,
      urgencyScore,
      reason,
    });
  }

  return results.sort((a, b) => b.urgencyScore - a.urgencyScore).slice(0, 8);
}
