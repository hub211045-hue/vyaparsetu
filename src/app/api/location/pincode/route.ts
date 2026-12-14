import { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api-response";
import { INDIAN_PINCODE_REGEX, sanitizePincodeInput } from "@/lib/location-utils";
import { checkRateLimit } from "@/lib/rate-limit";
import { lookupIndianPincode } from "@/lib/services/location.service";

export async function GET(req: NextRequest) {
  const limited = checkRateLimit(req, {
    key: "location-pincode",
    limit: 60,
    windowMs: 60 * 1000,
  });
  if (!limited.allowed) return limited.response;

  const rawCode =
    req.nextUrl.searchParams.get("code") ??
    req.nextUrl.searchParams.get("pincode") ??
    "";
  const pincode = sanitizePincodeInput(rawCode);

  if (!INDIAN_PINCODE_REGEX.test(pincode)) {
    return apiError("Enter a valid 6-digit Indian pincode (e.g. 452007)", 400);
  }

  try {
    const result = await lookupIndianPincode(pincode, true);
    if (!result) {
      return apiError(`No Indian postal record found for pincode ${pincode}`, 404);
    }
    return apiOk({ location: result });
  } catch (error) {
    console.error("Pincode lookup error:", error);
    return apiError(
      "Postal lookup service is temporarily unavailable. You can still enter City and State manually.",
      502
    );
  }
}
