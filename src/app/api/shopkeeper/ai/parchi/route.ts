import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseParchiTextToCartMatches } from "@/lib/services/ai-assist.service";
import { parchiParseSchema, parseBody } from "@/lib/validators";

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = parseBody(parchiParseSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const connections = await prisma.shopkeeperWholesalerConnection.findMany({
      where: {
        shopkeeperId: business.id,
        status: "ACCEPTED",
        ...(parsed.data.wholesalerId
          ? { wholesalerId: parsed.data.wholesalerId }
          : {}),
      },
      select: { wholesalerId: true },
    });

    const wIds = connections.map((c) => c.wholesalerId);
    if (wIds.length === 0) {
      return NextResponse.json(
        { error: "Connect with at least one wholesaler first" },
        { status: 400 }
      );
    }

    const products = await prisma.product.findMany({
      where: { wholesalerId: { in: wIds }, isActive: true },
      include: {
        wholesaler: { select: { id: true, businessName: true } },
      },
      take: 500,
    });

    const matches = parseParchiTextToCartMatches(
      parsed.data.text,
      products.map((p) => ({
        id: p.id,
        name: p.name,
        brand: p.brand,
        sku: p.sku,
        barcode: p.barcode,
        unit: p.unit,
        sellingPrice: Number(p.sellingPrice),
        minOrderQty: p.minOrderQty,
        wholesalerId: p.wholesaler.id,
        wholesalerName: p.wholesaler.businessName,
      }))
    );

    return NextResponse.json({
      matches,
      matchedCount: matches.filter((m) => m.matchedProduct !== null).length,
      totalLines: matches.length,
    });
  } catch (error) {
    console.error("AI Parchi parse error:", error);
    return NextResponse.json({ error: "Failed to parse order list" }, { status: 500 });
  }
}
