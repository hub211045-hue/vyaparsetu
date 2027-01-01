import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import {
  hashPassword,
  signGoogleOnboardingToken,
  signGoogleTxToken,
  signMfaChallengeToken,
  getHomeRouteForRole,
  signSessionToken,
  verifyGoogleOnboardingToken,
  verifyGoogleTxToken,
  verifyMfaChallengeToken,
  verifyPassword,
  verifySessionToken,
} from "../src/lib/auth-token";
import { checkRateLimit } from "../src/lib/rate-limit";
import {
  buildGoogleMapsPlaceUrl,
  calculateDistanceKm,
  evaluateDeliveryServiceability,
  parseServiceablePincodes,
  sanitizePincodeInput,
} from "../src/lib/location-utils";
import { sanitizeSafeRedirect } from "../src/lib/services/google-oauth.service";
import { normalizePhoneNumber } from "../src/lib/services/messaging.service";
import {
  computeSmartRestockPredictions,
  parseParchiTextToCartMatches,
} from "../src/lib/services/ai-assist.service";
import {
  decryptDeliveryOtp,
  generateEncryptedDeliveryOtp,
  verifyDeliveryOtp,
} from "../src/lib/services/delivery-otp.service";
import {
  computeGstForLine,
  computeOrderTaxSummary,
  sanitizeCsvCell,
} from "../src/lib/services/gst.service";
import {
  calculateEffectivePricing,
  parseWholesaleSlabs,
} from "../src/lib/services/pricing.service";
import {
  consumeBackupCode,
  createTotpEnrollment,
  decryptTotpSecret,
  generateBackupCodes,
  verifyTotpCode,
} from "../src/lib/services/totp.service";
import { generateCode, normalizeImageUrl } from "../src/lib/utils";
import {
  createOrderSchema,
  orderItemInputSchema,
  productSchema,
  registerSchema,
} from "../src/lib/validators";

function decodeBase32ForTest(secret: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of secret) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function generateTestTotp(secret: string, nowMs = Date.now()): string {
  const counter = Math.floor(nowMs / 1000 / 30);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter), 0);
  const hmac = createHmac("sha1", decodeBase32ForTest(secret)).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const bin =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(bin % 1_000_000).padStart(6, "0");
}

async function runSecurityRegressionSuite() {
  // 1. Password hashing & verification
  const newHash = await hashPassword("StrongPass@2026");
  assert.ok(newHash.startsWith("pbkdf2$120000$"), "Expected 120k PBKDF2 hash");
  assert.equal(await verifyPassword("StrongPass@2026", newHash), true);
  assert.equal(await verifyPassword("WrongPassword", newHash), false);

  // 2. JWT signing, algorithm/claim pinning, & MFA challenge isolation
  const sessionToken = await signSessionToken({
    sid: "sess_test_1",
    sub: "user_test_1",
    role: "SHOPKEEPER",
    email: "shop@example.com",
    fullName: "Test Shopkeeper",
    businessId: "biz_1",
    businessName: "Test Kirana",
    businessType: "SHOPKEEPER",
  });
  const verifiedSession = await verifySessionToken(sessionToken);
  assert.ok(verifiedSession && verifiedSession.sub === "user_test_1");
  assert.equal(await verifyMfaChallengeToken(sessionToken), null);

  const challengeToken = await signMfaChallengeToken("user_test_1");
  const verifiedChallenge = await verifyMfaChallengeToken(challengeToken);
  assert.ok(verifiedChallenge && verifiedChallenge.sub === "user_test_1");
  assert.equal(await verifySessionToken(challengeToken), null);

  const googleTxToken = await signGoogleTxToken({
    state: "state123",
    nonce: "nonce123",
    codeVerifier: "verifier123",
    nextPath: "/shopkeeper",
  });
  const verifiedGoogleTx = await verifyGoogleTxToken(googleTxToken);
  assert.ok(verifiedGoogleTx && verifiedGoogleTx.state === "state123");
  assert.equal(await verifySessionToken(googleTxToken), null);

  const googleOnboardingToken = await signGoogleOnboardingToken({
    sub: "google_sub_1",
    email: "Partner@Gmail.COM",
    name: "Partner Name",
  });
  const verifiedOnboarding = await verifyGoogleOnboardingToken(googleOnboardingToken);
  assert.ok(verifiedOnboarding && verifiedOnboarding.email === "partner@gmail.com");
  assert.equal(await verifySessionToken(googleOnboardingToken), null);

  assert.equal(sanitizeSafeRedirect("//evil.com"), "");
  assert.equal(sanitizeSafeRedirect("/\\evil.com"), "");
  assert.equal(sanitizeSafeRedirect("https://evil.com"), "");
  assert.equal(sanitizeSafeRedirect("/shopkeeper/orders"), "/shopkeeper/orders");

  const unsignedHeader = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
  const forgedPayload = Buffer.from(
    JSON.stringify({ sid: "s1", sub: "u1", role: "ADMIN", iss: "vyaparsetu", aud: "vyaparsetu-web" })
  ).toString("base64url");
  assert.equal(await verifySessionToken(`${unsignedHeader}.${forgedPayload}.`), null);

  // 3. Google Authenticator (RFC 6238 TOTP), AES-256-GCM encryption & backup codes
  const enrollment = await createTotpEnrollment("merchant@vyaparsetu.site");
  assert.ok(enrollment.qrDataUrl.startsWith("data:image/png;base64,"));
  assert.equal(decryptTotpSecret(enrollment.encryptedSecret), enrollment.secret);
  const nowMs = Date.now();
  const validTotp = generateTestTotp(enrollment.secret, nowMs);
  const wrongTotp = String((Number(validTotp) + 1) % 1_000_000).padStart(6, "0");
  assert.equal(verifyTotpCode(enrollment.secret, validTotp, nowMs), true);
  assert.equal(verifyTotpCode(enrollment.secret, wrongTotp, nowMs), false);
  assert.equal(verifyTotpCode(enrollment.secret, wrongTotp, 0), false);

  const backups = generateBackupCodes(8);
  assert.equal(backups.plainCodes.length, 8);
  const firstUse = consumeBackupCode(backups.hashes, backups.plainCodes[0]);
  assert.equal(firstUse.matched, true);
  assert.equal(firstUse.remainingHashes.length, 7);
  const replayUse = consumeBackupCode(firstUse.remainingHashes, backups.plainCodes[0]);
  assert.equal(replayUse.matched, false);

  // 4. Phone number normalization
  assert.equal(normalizePhoneNumber("9876543210"), "+919876543210");
  assert.equal(normalizePhoneNumber("+91 98765-43210"), "+919876543210");
  assert.equal(normalizePhoneNumber("12345"), null);

  // 5. URL & XSS scheme filtering
  assert.equal(normalizeImageUrl("javascript:alert(1)"), null);
  assert.equal(normalizeImageUrl("data:text/html,<script>alert(1)</script>"), null);
  assert.equal(normalizeImageUrl("//evil.example/a.png"), null);
  assert.equal(normalizeImageUrl("/products/rice-basmati.jpg"), "/products/rice-basmati.jpg");
  assert.equal(
    normalizeImageUrl("https://www.google.com/imgres?imgurl=https%3A%2F%2Fcdn.example.com%2Fimg.jpg"),
    "https://cdn.example.com/img.jpg"
  );

  // 6. Schema validation: privilege escalation, negative/excessive quantity, bad URLs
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

  // 7. Rate limiter enforcement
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

  // 8. Code generator & Location/Pincode helpers sanity
  const code = generateCode("ORD");
  assert.match(code, /^ORD-\d{6}-[A-Z0-9]{4}$/);

  assert.equal(sanitizePincodeInput("452-007ab"), "452007");
  const parsedPins = parseServiceablePincodes("452001, 452007; 123 452001");
  assert.deepEqual(parsedPins.valid, ["452001", "452007"]);
  assert.deepEqual(parsedPins.invalid, ["123"]);

  const dist = calculateDistanceKm(
    { latitude: 22.7091, longitude: 75.8673 },
    { latitude: 22.7244, longitude: 75.8839 }
  );
  assert.ok(dist !== null && dist > 1 && dist < 5);

  const servMatch = evaluateDeliveryServiceability(
    { pincode: "452007", city: "Indore", serviceablePincodes: ["452001", "452010"], deliveryRadiusKm: 25 },
    { pincode: "452001", city: "Indore" }
  );
  assert.equal(servMatch.serviceable, true);
  const servMiss = evaluateDeliveryServiceability(
    { pincode: "452007", city: "Indore", serviceablePincodes: ["452001"], deliveryRadiusKm: 25, latitude: 22.7091, longitude: 75.8673 },
    { pincode: "411037", city: "Pune", latitude: 18.4875, longitude: 73.8697 }
  );
  assert.equal(servMiss.serviceable, false);
  assert.ok(buildGoogleMapsPlaceUrl({ latitude: 22.7091, longitude: 75.8673 }).includes("22.709100"));

  // 9. VyaparSetu Pro Suite: Slabs/Schemes, GST Split, CSV Formula Sanitization, Delivery OTP, AI Parchi & Restock, SALES_REP
  const sortedSlabs = parseWholesaleSlabs([
    { minQty: 10, unitPrice: 90 },
    { minQty: 5, unitPrice: 95 },
  ]);
  assert.deepEqual(sortedSlabs, [
    { minQty: 5, unitPrice: 95 },
    { minQty: 10, unitPrice: 90 },
  ]);

  const promoPricing = calculateEffectivePricing({
    basePrice: 100,
    mrp: 150,
    quantity: 10,
    wholesaleSlabs: sortedSlabs,
    schemeBuyQty: 10,
    schemeFreeQty: 2,
  });
  assert.equal(promoPricing.unitPrice, 90);
  assert.equal(promoPricing.appliedSlabMinQty, 10);
  assert.equal(promoPricing.freeQty, 2);
  assert.equal(promoPricing.effectiveUnitPriceAfterFree, 75);
  assert.equal(promoPricing.retailerMarginPercent, 50);

  const gstLine = computeGstForLine({
    unitPrice: 100,
    quantity: 5,
    gstRate: 18,
    hsnCode: "2106",
  });
  assert.equal(gstLine.taxableAmount, 500);
  assert.equal(gstLine.gstAmount, 90);
  assert.equal(gstLine.lineTotal, 590);

  const intraSummary = computeOrderTaxSummary({
    wholesalerState: "Maharashtra",
    shopkeeperState: "maharashtra",
    lines: [gstLine],
  });
  assert.equal(intraSummary.isIntraState, true);
  assert.equal(intraSummary.cgstTotal, 45);
  assert.equal(intraSummary.sgstTotal, 45);
  assert.equal(intraSummary.igstTotal, 0);
  assert.equal(intraSummary.grandTotal, 590);

  const interSummary = computeOrderTaxSummary({
    wholesalerState: "Maharashtra",
    shopkeeperState: "Madhya Pradesh",
    lines: [gstLine],
  });
  assert.equal(interSummary.isIntraState, false);
  assert.equal(interSummary.cgstTotal, 0);
  assert.equal(interSummary.sgstTotal, 0);
  assert.equal(interSummary.igstTotal, 90);

  assert.equal(sanitizeCsvCell("=CMD('calc')"), `"'=CMD('calc')"`);

  const delivOtp = generateEncryptedDeliveryOtp("ord_verify_1");
  assert.match(delivOtp.otp, /^\d{4}$/);
  assert.equal(decryptDeliveryOtp(delivOtp.otpEnc), delivOtp.otp);
  assert.equal(verifyDeliveryOtp("ord_verify_1", delivOtp.otpHash, delivOtp.otp), true);
  assert.equal(verifyDeliveryOtp("ord_other", delivOtp.otpHash, delivOtp.otp), false);
  const wrongDelivOtp = delivOtp.otp === "0000" ? "0001" : "0000";
  assert.equal(verifyDeliveryOtp("ord_verify_1", delivOtp.otpHash, wrongDelivOtp), false);
  assert.equal(verifyDeliveryOtp("ord_verify_1", delivOtp.otpHash, "abcd"), false);

  const parchiMatches = parseParchiTextToCartMatches(
    "10 box fortune mustard oil\n5 colgate strong teeth",
    [
      {
        id: "p_oil",
        name: "Fortune Kachi Ghani Mustard Oil 1L",
        brand: "Fortune",
        sku: "OIL-01",
        unit: "box",
        sellingPrice: 1800,
        minOrderQty: 2,
        wholesalerId: "w1",
        wholesalerName: "Test Wholesale",
      },
      {
        id: "p_paste",
        name: "Colgate Strong Teeth 200g",
        brand: "Colgate",
        sku: "COL-200",
        unit: "box",
        sellingPrice: 1100,
        minOrderQty: 1,
        wholesalerId: "w1",
        wholesalerName: "Test Wholesale",
      },
    ]
  );
  assert.equal(parchiMatches.length, 2);
  assert.equal(parchiMatches[0].matchedProduct?.id, "p_oil");
  assert.equal(parchiMatches[0].requestedQty, 10);
  assert.equal(parchiMatches[1].matchedProduct?.id, "p_paste");
  assert.equal(parchiMatches[1].requestedQty, 5);

  const fixedNow = new Date("2027-01-15T00:00:00Z");
  const restockPreds = computeSmartRestockPredictions(
    [
      {
        productId: "p_oil",
        productName: "Fortune Mustard Oil",
        quantity: 6,
        createdAt: new Date("2026-12-20T00:00:00Z"),
      },
      {
        productId: "p_oil",
        productName: "Fortune Mustard Oil",
        quantity: 8,
        createdAt: new Date("2026-12-30T00:00:00Z"),
      },
      {
        productId: "p_paste",
        productName: "Colgate 200g",
        quantity: 4,
        createdAt: new Date("2027-01-14T00:00:00Z"),
      },
    ],
    fixedNow
  );
  assert.equal(restockPreds[0].productId, "p_oil");
  assert.equal(restockPreds[0].avgOrderQty, 7);
  assert.equal(restockPreds[0].avgCycleDays, 10);

  const repSession = await signSessionToken({
    sid: "sess_rep_1",
    sub: "user_rep_1",
    role: "SALES_REP",
    email: "rep@example.com",
    fullName: "Field Rep One",
    businessId: "biz_w1",
    businessName: "Wholesale Hub",
    businessType: "WHOLESALER",
  });
  const verifiedRep = await verifySessionToken(repSession);
  assert.equal(verifiedRep?.role, "SALES_REP");
  assert.equal(getHomeRouteForRole("SALES_REP"), "/sales-rep");

  console.log("All VyaparSetu security, MFA, Pro Suite & location regression checks passed.");
}

runSecurityRegressionSuite().catch((err) => {
  console.error("Security regression suite failed:", err);
  process.exit(1);
});
