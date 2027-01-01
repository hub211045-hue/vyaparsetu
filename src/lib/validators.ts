import { z } from "zod";

const emptyToUndefined = (v: unknown) => (v === "" || v === null ? undefined : v);

const MAX_QTY = 100000;
const MAX_MONEY = 100000000;

const isSafeUrlOrPath = (v: string) => {
  if (v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\")) return true;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
};

const optStr = (max = 500) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

const optSafeUrl = (max = 600) =>
  z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .max(max)
      .refine(isSafeUrlOrPath, "Must be a valid http(s) URL or relative path")
      .optional()
  );

const pincodeSchema = z
  .string()
  .trim()
  .regex(/^[1-9]\d{5}$/, "Enter a valid 6-digit Indian pincode");

const optCoordinate = (min: number, max: number) =>
  z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().min(min).max(max).nullable().optional()
  );

const optDeliveryRadiusKm = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
  z.number().int().min(1, "Radius must be at least 1 km").max(3000, "Max 3000 km").nullable().optional()
);

const optServiceablePincodes = z.preprocess(
  (v) => {
    if (v === undefined || v === null) return undefined;
    if (Array.isArray(v)) {
      return Array.from(new Set(v.map((item) => String(item).trim()).filter(Boolean)));
    }
    if (typeof v === "string") {
      return Array.from(
        new Set(
          v
            .split(/[\s,;]+/)
            .map((item) => item.trim())
            .filter(Boolean)
        )
      );
    }
    return v;
  },
  z
    .array(pincodeSchema)
    .max(100, "Maximum 100 serviceable pincodes supported")
    .optional()
);

export const registerSchema = z
  .object({
    role: z.enum(["WHOLESALER", "SHOPKEEPER"]),
    fullName: z.string().trim().min(2, "Full name is required").max(120),
    email: z.string().trim().email("Valid email address is required").toLowerCase(),
    phone: z.string().trim().min(8, "Valid phone number is required").max(20),
    password: z.string().max(100).optional(),
    googleOnboarding: z.boolean().optional().default(false),
    businessName: z.string().trim().min(2, "Business name is required").max(160),
    gstNumber: optStr(30),
    licenseNumber: optStr(50),
    description: optStr(1000),
    address: z.string().trim().min(3, "Business address is required").max(300),
    locality: optStr(120),
    city: z.string().trim().min(2, "City is required").max(80),
    state: z.string().trim().min(2, "State is required").max(80),
    pincode: pincodeSchema,
    latitude: optCoordinate(-90, 90),
    longitude: optCoordinate(-180, 180),
    deliveryRadiusKm: optDeliveryRadiusKm,
    serviceablePincodes: optServiceablePincodes,
  })
  .superRefine((val, ctx) => {
    if (!val.googleOnboarding && (!val.password || val.password.length < 6)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["password"],
        message: "Password must be at least 6 characters",
      });
    }
  });

export const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(8).max(20).optional(),
  avatarUrl: optSafeUrl(500),
  businessName: z.string().trim().min(2).max(160).optional(),
  gstNumber: optStr(30),
  licenseNumber: optStr(50),
  description: optStr(1000),
  address: z.string().trim().min(3).max(300).optional(),
  locality: optStr(120),
  city: z.string().trim().min(2).max(80).optional(),
  state: z.string().trim().min(2).max(80).optional(),
  pincode: pincodeSchema.optional(),
  latitude: optCoordinate(-90, 90),
  longitude: optCoordinate(-180, 180),
  deliveryRadiusKm: optDeliveryRadiusKm,
  serviceablePincodes: optServiceablePincodes,
  minimumOrderValue: z.preprocess(
    emptyToUndefined,
    z.coerce.number().min(0).max(MAX_MONEY).optional()
  ),
  upiId: optStr(120),
  upiDisplayName: optStr(120),
});

export const wholesaleSlabSchema = z.object({
  minQty: z.coerce.number().int().min(1).max(MAX_QTY),
  unitPrice: z.coerce.number().positive().max(MAX_MONEY),
});

export const productSchema = z.object({
  name: z.string().trim().min(2, "Product name is required").max(160),
  brand: z.string().trim().min(1, "Brand is required").max(100),
  categoryId: z.string().trim().min(1, "Category is required"),
  catalogGroup: optStr(80),
  sku: optStr(60),
  description: optStr(2000),
  imageUrl: optSafeUrl(600),
  sellingPrice: z.coerce.number().positive("Wholesale price must be positive").max(MAX_MONEY),
  mrp: z.preprocess(emptyToUndefined, z.coerce.number().positive().max(MAX_MONEY).optional()),
  hsnCode: optStr(20),
  gstRate: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? 0 : Number(v)),
    z.coerce.number().min(0).max(28)
  ),
  barcode: optStr(64),
  wholesaleSlabs: z.array(wholesaleSlabSchema).max(10).optional(),
  schemeBuyQty: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).max(MAX_QTY).nullable().optional()
  ),
  schemeFreeQty: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).max(MAX_QTY).nullable().optional()
  ),
  unit: z.string().trim().min(1).max(40).default("piece"),
  minOrderQty: z.coerce.number().int().min(1).max(MAX_QTY).default(1),
  quantityAvailable: z.coerce.number().int().min(0).max(MAX_QTY).default(0),
  lowStockThreshold: z.coerce.number().int().min(0).max(MAX_QTY).default(10),
  isNewArrival: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
  isAvailable: z.boolean().optional(),
});

export const productPatchSchema = productSchema.partial();

export const inventoryPatchSchema = z.object({
  quantityAvailable: z.coerce.number().int().min(0).max(MAX_QTY).optional(),
  lowStockThreshold: z.coerce.number().int().min(0).max(MAX_QTY).optional(),
  isAvailable: z.boolean().optional(),
});

export const connectionRequestSchema = z.object({
  targetBusinessId: z.string().trim().min(1, "Business ID is required"),
  notes: optStr(400),
});

export const connectionActionSchema = z.object({
  status: z.enum(["ACCEPTED", "REJECTED", "BLOCKED", "PENDING"]),
  notes: optStr(400),
});

export const orderItemInputSchema = z.object({
  productId: z.string().trim().min(1),
  quantity: z.coerce.number().int().min(1).max(MAX_QTY),
});

export const createOrderSchema = z.object({
  wholesalerId: z.string().trim().min(1, "Wholesaler is required"),
  paymentMethod: z.enum(["CREDIT", "CASH", "UPI", "BANK_TRANSFER"]).default("CREDIT"),
  deliveryAddress: optStr(400),
  notes: optStr(1000),
  items: z
    .array(orderItemInputSchema)
    .min(1, "Add at least one item")
    .max(50, "Maximum 50 line items per order"),
});

export const wholesalerOrderPatchSchema = z.object({
  status: z
    .enum(["ACCEPTED", "REJECTED", "PROCESSING", "DISPATCHED", "DELIVERED", "CANCELLED"])
    .optional(),
  paymentStatus: z.enum(["UNPAID", "PARTIAL", "PAID"]).optional(),
  rejectionReason: optStr(500),
  trackingNumber: optStr(80),
  transporterName: optStr(120),
  vehicleNumber: optStr(60),
  driverPhone: optStr(30),
  estimatedDeliveryDate: optStr(40),
  deliveryNote: optStr(500),
  location: optStr(120),
  deliveryOtp: optStr(10),
  deliveryProofUrl: optSafeUrl(600),
});

export const shopkeeperOrderPatchSchema = z.object({
  action: z.enum(["CANCEL", "REORDER"]),
  paymentMethod: z.enum(["CREDIT", "CASH", "UPI", "BANK_TRANSFER"]).optional(),
  notes: optStr(500),
});

export const offerCreateSchema = z.object({
  productId: optStr(80),
  title: z.string().trim().min(3, "Offer title is required").max(180),
  description: optStr(1200),
  offerType: z.enum(["NEW_ARRIVAL", "DISCOUNT", "BULK_DEAL", "ANNOUNCEMENT"]).default("DISCOUNT"),
  originalPrice: z.preprocess(emptyToUndefined, z.coerce.number().positive().max(MAX_MONEY).optional()),
  offerPrice: z.preprocess(emptyToUndefined, z.coerce.number().positive().max(MAX_MONEY).optional()),
  discountPercent: z.preprocess(emptyToUndefined, z.coerce.number().min(0).max(95).optional()),
  minQuantity: z.coerce.number().int().min(1).max(MAX_QTY).default(1),
  validFrom: optStr(40),
  validUntil: z.string().trim().min(4, "Valid until date is required"),
  targetAllConnected: z.boolean().default(true),
  recipientIds: z.array(z.string().trim().min(1)).max(200).optional(),
});

export const offerRespondSchema = z.object({
  responseStatus: z.enum(["ACCEPTED", "REJECTED"]),
  requestedQuantity: z.coerce.number().int().min(1).max(MAX_QTY).optional(),
  paymentMethod: z.enum(["CREDIT", "CASH", "UPI", "BANK_TRANSFER"]).default("CREDIT"),
  notes: optStr(500),
});

export const restockCreateSchema = z.object({
  wholesalerId: z.string().trim().min(1, "Wholesaler is required"),
  productId: optStr(80),
  customProductName: optStr(180),
  customDescription: optStr(800),
  unit: z.string().trim().min(1).max(40).default("piece"),
  requestedQty: z.coerce.number().int().min(1, "Quantity must be at least 1").max(MAX_QTY),
  notes: optStr(600),
});

export const restockActionSchema = z.object({
  action: z.enum(["QUOTE", "REJECT"]),
  availableQty: z.preprocess(emptyToUndefined, z.coerce.number().int().min(0).max(MAX_QTY).optional()),
  quotedUnitPrice: z.preprocess(emptyToUndefined, z.coerce.number().positive().max(MAX_MONEY).optional()),
  wholesalerResponse: optStr(600),
});

export const restockConfirmSchema = z.object({
  quantity: z.coerce.number().int().min(1).max(MAX_QTY).optional(),
  paymentMethod: z.enum(["CREDIT", "CASH", "UPI", "BANK_TRANSFER"]).default("CREDIT"),
  notes: optStr(500),
});

export const salesRepSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(8).max(20),
  email: z.preprocess(emptyToUndefined, z.string().trim().email().optional()),
  employeeCode: optStr(40),
  territory: optStr(120),
  isActive: z.boolean().optional().default(true),
});

export const assignmentSchema = z.object({
  salesRepId: z.string().trim().min(1),
  shopkeeperId: z.string().trim().min(1),
  visitDay: optStr(40),
  notes: optStr(400),
});

export const visitSchema = z.object({
  salesRepId: z.string().trim().min(1),
  shopkeeperId: z.string().trim().min(1),
  visitDate: optStr(40),
  status: z.enum(["SCHEDULED", "COMPLETED", "MISSED", "FOLLOW_UP_NEEDED"]).default("COMPLETED"),
  purpose: z.string().trim().min(2).max(200),
  notes: optStr(800),
  followUpDate: optStr(40),
  paymentMethod: z.enum(["CREDIT", "CASH", "UPI", "BANK_TRANSFER"]).optional().default("CREDIT"),
  collectOrderItems: z.array(orderItemInputSchema).optional(),
});

export const khataTransactionSchema = z.object({
  shopkeeperId: z.string().trim().min(1),
  type: z.enum(["DEBIT", "CREDIT", "ADJUSTMENT"]),
  amount: z.coerce.number().positive("Amount must be greater than zero").max(MAX_MONEY),
  paymentMode: z.enum(["CREDIT", "CASH", "UPI", "BANK_TRANSFER"]).default("CASH"),
  referenceNo: optStr(80),
  description: z.string().trim().min(2, "Description is required").max(400),
  orderId: optStr(80),
});

export const complaintCreateSchema = z.object({
  reportedBusinessId: optStr(80),
  subject: z.string().trim().min(3).max(200),
  category: z.string().trim().min(2).max(60).default("GENERAL"),
  description: z.string().trim().min(5).max(2000),
});

export const complaintPatchSchema = z.object({
  status: z.enum(["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED"]),
  adminNote: optStr(1000),
});

export const categoryCreateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: optStr(500),
  imageUrl: optSafeUrl(500),
  sortOrder: z.coerce.number().int().min(0).max(10000).default(0),
  isActive: z.boolean().optional().default(true),
});

export const categoryPatchSchema = categoryCreateSchema.partial();

export const reviewSchema = z.object({
  businessId: z.string().trim().min(1),
  rating: z.coerce.number().int().min(1).max(5),
  comment: optStr(600),
});

export const inventoryBatchSchema = z.object({
  productId: z.string().trim().min(1, "Product is required"),
  batchNumber: z.string().trim().min(2, "Batch number is required").max(80),
  mfgDate: optStr(40),
  expiryDate: optStr(40),
  quantityTotal: z.coerce.number().int().min(1, "Quantity must be >= 1").max(MAX_QTY),
  notes: optStr(300),
});

export const khataTermsSchema = z.object({
  shopkeeperId: z.string().trim().min(1),
  creditLimit: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().min(0).max(MAX_MONEY).nullable()
  ),
  paymentTermsDays: z.coerce.number().int().min(0).max(365).default(15),
});

export const khataSettlementCreateSchema = z.object({
  wholesalerId: z.string().trim().min(1),
  amount: z.coerce.number().positive("Amount must be positive").max(MAX_MONEY),
  paymentMode: z.enum(["UPI", "BANK_TRANSFER", "CASH"]).default("UPI"),
  utrReference: z.string().trim().min(4, "Enter UTR / payment reference").max(80),
  notes: optStr(400),
  proofUrl: optSafeUrl(600),
});

export const khataSettlementReviewSchema = z.object({
  action: z.enum(["VERIFY", "REJECT"]),
  rejectionReason: optStr(400),
});

export const returnRequestItemSchema = z.object({
  productId: optStr(80),
  productName: z.string().trim().min(1).max(200),
  unit: z.string().trim().min(1).max(40),
  quantity: z.coerce.number().int().min(1).max(MAX_QTY),
  unitPrice: z.coerce.number().nonnegative().max(MAX_MONEY),
  gstRate: z.coerce.number().min(0).max(28).default(0),
});

export const returnRequestCreateSchema = z.object({
  orderId: z.string().trim().min(1),
  reason: z.enum(["DAMAGED", "EXPIRED", "WRONG_ITEM", "SHORT_DELIVERY"]),
  notes: optStr(800),
  evidenceUrl: optSafeUrl(600),
  items: z.array(returnRequestItemSchema).min(1, "Select at least 1 item to return").max(50),
});

export const returnRequestResolveSchema = z.object({
  action: z.enum(["APPROVE_CREDIT", "REJECT"]),
  wholesalerNote: optStr(600),
});

export const orderTemplateSchema = z.object({
  wholesalerId: z.string().trim().min(1),
  name: z.string().trim().min(2, "Template name is required").max(120),
  items: z.array(orderItemInputSchema).min(1).max(60),
});

export const salesRepPortalEnableSchema = z.object({
  email: z.string().trim().email("Valid email required for rep login").toLowerCase(),
  password: z.string().min(6, "Password must be at least 6 characters").max(100),
});

export const salesRepVisitSubmitSchema = z.object({
  shopkeeperId: z.string().trim().min(1),
  purpose: z.string().trim().min(2).max(200),
  status: z.enum(["SCHEDULED", "COMPLETED", "MISSED", "FOLLOW_UP_NEEDED"]).default("COMPLETED"),
  notes: optStr(800),
  followUpDate: optStr(40),
  visitLatitude: optCoordinate(-90, 90),
  visitLongitude: optCoordinate(-180, 180),
  paymentMethod: z.enum(["CREDIT", "CASH", "UPI", "BANK_TRANSFER"]).optional().default("CREDIT"),
  collectOrderItems: z.array(orderItemInputSchema).optional(),
  collectionAmount: z.preprocess(
    emptyToUndefined,
    z.coerce.number().positive().max(MAX_MONEY).optional()
  ),
  collectionMode: z.enum(["CASH", "UPI", "BANK_TRANSFER"]).optional(),
  collectionRef: optStr(80),
});

export const parchiParseSchema = z.object({
  text: z.string().trim().min(2, "Enter or paste order text").max(6000),
  wholesalerId: optStr(80),
});

export function parseBody<T>(
  schema: z.ZodType<T>,
  body: unknown
): { success: true; data: T } | { success: false; error: string } {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid request payload",
    };
  }
  return { success: true, data: parsed.data };
}
