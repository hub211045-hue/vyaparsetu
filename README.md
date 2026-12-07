# VyaparSetu

**Connecting Wholesalers and Retailers Digitally.**

VyaparSetu is a full-stack B2B wholesale–retail business management and order collection platform that digitizes physical distributor visits, stock requirement collection, new product launches, promotional offers, live dispatch tracking, GST invoicing, and Digital Khata management.

## Tech Stack

- **Framework:** Next.js 16 (App Router, React 19, TypeScript)
- **Styling & UI:** Tailwind CSS v4, Lucide Icons, Recharts
- **Database & ORM:** PostgreSQL + Prisma ORM + PostgreSQL Row-Level Security (`vyapar_app`)
- **Authentication & Sessions:** WebCrypto PBKDF2-SHA256 password hashing, HTTP-only signed JWT cookies (`jose`), PostgreSQL-backed `user_sessions` tracking & revocation, and Next.js `proxy.ts` route protection
- **Validation:** Zod schema validation with standardized typed API responses

## Architecture Highlights

- `src/lib/auth-token.ts` & `src/lib/auth.ts`: Password hashing, cookie/JWT token signing, and DB-verified role/session guards.
- `src/lib/services/`: Focused domain services for orders (`order.service.ts`), Digital Khata (`khata.service.ts`), and persistent login sessions (`session.service.ts`).
- `src/lib/api-response.ts` & `src/lib/api-client.ts`: Standardized server validation/error formatting and client-side typed request helpers.
- `src/lib/db.ts`: Shared `PrismaClient` singleton and `withRls()` tenant-isolated PostgreSQL transactions.

## Environment Variables

Copy `.env.example` to `.env`:

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:PORT/vyaparsetu?schema=public"
DIRECT_URL="postgresql://USER:PASSWORD@HOST:PORT/vyaparsetu?schema=public"
AUTH_SECRET="replace-with-a-strong-random-32-plus-char-secret"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

## Setup & Commands

```bash
npm install
npx prisma generate
npx prisma migrate deploy
npm run db:seed
npm run dev
```

Verification & Build Checks:

```bash
npx next typegen
npx tsc --noEmit
npm run lint
npm run build
```

## Repository & Deployment

- **GitHub Repository:** `https://github.com/hub211045-hue/vyaparsetu`
- **Production URL:** `https://www.vyaparsetu.site`

Live accounts registered through `/register` and signed in via `/login` are persisted directly in PostgreSQL (`profiles`, `businesses`, and `user_sessions`).
