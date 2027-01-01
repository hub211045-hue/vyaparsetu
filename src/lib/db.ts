import { Prisma, PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Shared PrismaClient singleton for Next.js server routes and Server Components.
 * Prevents connection-pool exhaustion across hot reloads in development and warm Lambdas on Vercel.
 */
export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export interface RlsContext {
  profileId: string;
  businessId?: string | null;
  role: "ADMIN" | "WHOLESALER" | "SHOPKEEPER" | "SALES_REP";
}

/**
 * Executes a Prisma transaction under PostgreSQL Row-Level Security (`vyapar_app` role)
 * with transaction-local session context bound for the authenticated user and business.
 */
export async function withRls<T>(
  ctx: RlsContext,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET LOCAL ROLE vyapar_app");
    await tx.$executeRaw`SELECT
      set_config('app.current_profile_id', ${ctx.profileId}, true),
      set_config('app.current_business_id', ${ctx.businessId ?? ""}, true),
      set_config('app.current_role', ${ctx.role}, true)`;
    return fn(tx);
  });
}
