import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ ok: true, db: "connected", app: "VyaparSetu" });
  } catch (error) {
    console.error("Health check error:", error);
    return NextResponse.json({ ok: false, db: "error" }, { status: 500 });
  }
}
