import { apiOk } from "@/lib/api-response";
import { getAuthenticatedContext } from "@/lib/auth";
import { getDeliveryCapabilities } from "@/lib/services/messaging.service";
import { maskEmail, maskPhone } from "@/lib/services/otp.service";

export async function GET() {
  const capabilities = getDeliveryCapabilities();
  const ctx = await getAuthenticatedContext();

  if (!ctx) {
    return apiOk({ capabilities });
  }

  return apiOk({
    capabilities,
    account: {
      totpEnabled: ctx.profile.totpEnabled,
      totpEnabledAt: ctx.profile.totpEnabledAt,
      remainingBackupCodes: ctx.profile.totpBackupHashes.length,
      emailVerifiedAt: ctx.profile.emailVerifiedAt,
      phoneVerifiedAt: ctx.profile.phoneVerifiedAt,
      maskedEmail: maskEmail(ctx.profile.email),
      maskedPhone: maskPhone(ctx.profile.phone),
    },
  });
}
