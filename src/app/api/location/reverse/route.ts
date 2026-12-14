import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, parseJsonBody } from "@/lib/api-response";
import { checkRateLimit } from "@/lib/rate-limit";
import { reverseGeocodeCoords } from "@/lib/services/location.service";

const reverseSchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
});

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, {
    key: "location-reverse",
    limit: 30,
    windowMs: 60 * 1000,
  });
  if (!limited.allowed) return limited.response;

  try {
    const parsed = await parseJsonBody(req, reverseSchema);
    if (!parsed.ok) return parsed.response;

    const { latitude, longitude } = parsed.data;
    const location = await reverseGeocodeCoords(latitude, longitude);
    return apiOk({ location });
  } catch (error) {
    console.error("Reverse geocode error:", error);
    return apiError(
      "Could not detect street address from GPS right now. Please enter your address manually.",
      502
    );
  }
}
