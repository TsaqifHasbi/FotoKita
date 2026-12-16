import type { LdrThemeId } from "@/types/ldr";
import type { EffectiveTier, PlanId, ProfileRecord, ViewerEntitlements } from "@/types/saas";

export interface SubscriptionPlanSpec {
  id: PlanId;
  name: string;
  periodLabel: string;
  amountIdr: number;
  durationDays: number;
  description: string;
}

export const SUBSCRIPTION_PLANS: Record<PlanId, SubscriptionPlanSpec> = {
  pro_weekly: {
    id: "pro_weekly",
    name: "FotoKita Pro Mingguan",
    periodLabel: "7 hari",
    amountIdr: 15000,
    durationDays: 7,
    description: "Cocok untuk kencan LDR akhir pekan, wisuda, atau acara spesial.",
  },
  pro_monthly: {
    id: "pro_monthly",
    name: "FotoKita Pro Bulanan",
    periodLabel: "30 hari",
    amountIdr: 39000,
    durationDays: 30,
    description: "Akses penuh 30 hari tanpa watermark untuk sesi foto rutin bersama pasangan dan teman.",
  },
};

export function isPlanId(value: unknown): value is PlanId {
  return value === "pro_weekly" || value === "pro_monthly";
}

// Built-in LDR themes marked as exclusive to Pro subscribers
export const PRO_EXCLUSIVE_LDR_THEMES = new Set<LdrThemeId>([
  "tokyo-neon",
  "sunset-beach",
  "custom",
]);

export function isProExclusiveTheme(themeId: LdrThemeId): boolean {
  return PRO_EXCLUSIVE_LDR_THEMES.has(themeId);
}

export function formatIdr(amount: number): string {
  return `Rp ${amount.toLocaleString("id-ID")}`;
}

export function computeEffectiveEntitlements(
  profile: ProfileRecord | null,
  now = new Date(),
): ViewerEntitlements {
  if (!profile) {
    return {
      tier: "guest",
      user: null,
      includeWatermark: true,
      canUseLdr: false,
      canUseProAssets: false,
      canUseBokeh: false,
      canUploadCustomAssets: false,
      canExportLiveMoment: false,
      ldrExpiryHours: 72,
      isAdmin: false,
    };
  }

  let effectiveRole: EffectiveTier = profile.role;
  let effectiveSubStatus = profile.subscription_status;

  if (profile.role === "pro") {
    const expMs = profile.subscription_expires_at
      ? new Date(profile.subscription_expires_at).getTime()
      : null;
    if (expMs !== null && expMs <= now.getTime()) {
      effectiveRole = "free";
      effectiveSubStatus = "expired";
    } else if (profile.subscription_status === "expired") {
      effectiveRole = "free";
    }
  }

  const hasProPrivileges = effectiveRole === "pro" || effectiveRole === "admin";
  const isAdmin = effectiveRole === "admin";

  return {
    tier: effectiveRole,
    user: {
      id: profile.id,
      email: profile.email,
      fullName: profile.full_name,
      avatarUrl: profile.avatar_url,
      role: profile.role,
      subscriptionStatus: effectiveSubStatus,
      subscriptionExpiresAt: profile.subscription_expires_at,
    },
    includeWatermark: !hasProPrivileges,
    canUseLdr: true,
    canUseProAssets: hasProPrivileges,
    canUseBokeh: hasProPrivileges,
    canUploadCustomAssets: hasProPrivileges,
    canExportLiveMoment: hasProPrivileges,
    ldrExpiryHours: hasProPrivileges ? 168 : 72,
    isAdmin,
  };
}
