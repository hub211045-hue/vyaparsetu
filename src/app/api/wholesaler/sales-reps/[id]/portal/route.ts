import { NextRequest, NextResponse } from "next/server";
import { hashPassword, requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseBody, salesRepPortalEnableSchema } from "@/lib/validators";

/**
 * Allows a Wholesaler to provision or update login credentials for one of their Sales Reps (`SALES_REP` role).
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = parseBody(salesRepPortalEnableSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const rep = await prisma.salesRepresentative.findFirst({
      where: { id, wholesalerId: business.id },
      include: { profile: true },
    });
    if (!rep) {
      return NextResponse.json({ error: "Sales representative not found" }, { status: 404 });
    }

    const { email, password } = parsed.data;
    const passwordHash = await hashPassword(password);

    const conflict = await prisma.profile.findUnique({ where: { email } });
    if (conflict && conflict.id !== rep.profileId) {
      return NextResponse.json(
        { error: "Another account already uses this email address" },
        { status: 409 }
      );
    }

    const updatedRep = await prisma.$transaction(async (tx) => {
      let profileId = rep.profileId;
      if (profileId) {
        await tx.profile.update({
          where: { id: profileId },
          data: {
            email,
            passwordHash,
            fullName: rep.fullName,
            phone: rep.phone,
            status: "ACTIVE",
          },
        });
      } else {
        const createdProfile = await tx.profile.create({
          data: {
            email,
            passwordHash,
            fullName: rep.fullName,
            phone: rep.phone,
            role: "SALES_REP",
            status: "ACTIVE",
            isVerified: true,
          },
        });
        profileId = createdProfile.id;
      }

      return tx.salesRepresentative.update({
        where: { id: rep.id },
        data: { profileId, email },
        select: {
          id: true,
          fullName: true,
          phone: true,
          email: true,
          employeeCode: true,
          territory: true,
          profileId: true,
        },
      });
    });

    return NextResponse.json({
      ok: true,
      salesRep: updatedRep,
      loginUrl: "/login",
    });
  } catch (error) {
    console.error("Provision sales rep portal error:", error);
    return NextResponse.json(
      { error: "Failed to configure sales representative login" },
      { status: 500 }
    );
  }
}
