import { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api-response";
import {
  GOOGLE_ONBOARDING_COOKIE,
  verifyGoogleOnboardingToken,
} from "@/lib/auth-token";

export async function GET(req: NextRequest) {
  const token = req.cookies.get(GOOGLE_ONBOARDING_COOKIE)?.value;
  if (!token) {
    return apiError("Google sign-up session expired or missing", 401);
  }

  const info = await verifyGoogleOnboardingToken(token);
  if (!info) {
    return apiError("Google sign-up session expired. Please try again.", 401);
  }

  return apiOk({
    email: info.email,
    name: info.name,
  });
}
