import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "../src/lib/auth-token";
import { checkRateLimit } from "../src/lib/rate-limit";
import { generateCode, normalizeImageUrl } from "../src/lib/utils";
import {
  createOrderSchema,
  orderItemInputSchema,
  productSchema,
  registerSchema,
} from "../src/lib/validators";

async function runSecurityRegressionSuite() {
  // 1. Password hashing & legacy PBKDF2 backwards-compatibility
  const newHash = await hashPassword("StrongPass@2026");
  assert.ok(newHash.startsWith("pbkdf2$120000$"), "Expected 120k PBKDF2 hash");
  assert.equal(await verifyPassword("StrongPass@2026", newHash), true);
  assert.equal(await verifyPassword("WrongPassword", newHash), false);

  // 2. JWT signing, algorithm & claim verification
  const token = await signSessionToken({
    sid: "sess_test_1",
    sub: "user_test_1",
    role: "SHOPKEEPER",
    email: "shop@example.com",
    fullName: "Test Shopkeeper",
    businessId: "biz_1",
    businessName: "Test Kirana",
    businessType: "SHOPKEEPER",
  });
  const verified = await verifySessionToken(token);
  assert.ok(verified && verified.sub === "user_test_1" && verified.role === "SHOPKEEPER");

  const unsignedHeader = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
  const forgedPayload = Buffer.from(
    JSON.stringify({ sid: "s1", sub: "u1", role: "ADMIN", iss: "vyaparsetu", aud: "vyaparsetu-web" })
  ).toString("base64url");
  assert.equal(await verifySessionToken(`${unsignedHeader}.${forgedPayload}.`), null);

  // 3. URL & XSS scheme filtering
  assert.equal(normalizeImageUrl("javascript:alert(1)"), null);
  assert.equal(normalizeImageUrl("data:text/html,<script>alert(1)</script>"), null);
  assert.equal(normalizeImageUrl("//evil.example/a.png"), null);
  assert.equal(normalizeImageUrl("/products/rice-basmati.jpg"), "/products/rice-basmati.jpg");
  assert.equal(
    normalizeImageUrl("https://www.google.com/imgres?imgurl=https%3A%2F%2Fcdn.example.com%2Fimg.jpg"),
    "https://cdn.example.com/img.jpg"
  );

  // 4. Schema validation: privilege escalation, negative/excessive quantity, bad URLs
  assert.equal(
    registerSchema.safeParse({
      role: "ADMIN",
      fullName: "Attacker",
      email: "a@example.com",
      phone: "9876543210",
      password: "Password123",
      businessName: "Admin Biz",
      address: "123 Market",
      city: "Indore",
      state: "MP",
      pincode: "452001",
    }).success,
    false
  );
  assert.equal(orderItemInputSchema.safeParse({ productId: "p1", quantity: -5 }).success, false);
  assert.equal(orderItemInputSchema.safeParse({ productId: "p1", quantity: 0 }).success, false);
  assert.equal(orderItemInputSchema.safeParse({ productId: "p1", quantity: 999999 }).success, false);
  assert.equal(
    productSchema.safeParse({
      name: "Test Oil",
      brand: "Brand",
      categoryId: "cat1",
      sellingPrice: 100,
      imageUrl: "javascript:alert(1)",
    }).success,
    false
  );
  assert.equal(
    createOrderSchema.safeParse({
      wholesalerId: "w1",
      items: Array.from({ length: 51 }, (_, i) => ({ productId: `p${i}`, quantity: 1 })),
    }).success,
    false
  );

  // 5. Rate limiter enforcement
  const mockReq = new NextRequest("http://localhost:3000/api/auth/login", {
    headers: { "x-forwarded-for": "203.0.113.99" },
  });
  for (let i = 0; i < 3; i += 1) {
    assert.equal(
      checkRateLimit(mockReq, { key: "test-suite", limit: 3, windowMs: 60_000 }).allowed,
      true
    );
  }
  const blocked = checkRateLimit(mockReq, { key: "test-suite", limit: 3, windowMs: 60_000 });
  assert.equal(blocked.allowed, false);
  if (!blocked.allowed) {
    assert.equal(blocked.response.status, 429);
  }

  // 6. Code generator sanity
  const code = generateCode("ORD");
  assert.match(code, /^ORD-\d{6}-[A-Z0-9]{4}$/);

  console.log("All VyaparSetu security regression checks passed.");
}

runSecurityRegressionSuite().catch((err) => {
  console.error("Security regression suite failed:", err);
  process.exit(1);
});
