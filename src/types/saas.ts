export type UserRole = "free" | "pro" | "admin";
export type EffectiveTier = "guest" | "free" | "pro" | "admin";
export type SubscriptionStatus = "inactive" | "active" | "expired";
export type AssetType = "frame" | "ldr_background" | "sticker";
export type PlanId = "pro_weekly" | "pro_monthly";
export type TransactionStatus = "pending" | "paid" | "failed";

export interface ProfileRecord {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: UserRole;
  subscription_status: SubscriptionStatus;
  subscription_expires_at: string | null;
  created_at: string;
}

export interface AssetRecord {
  id: string;
  type: AssetType;
  name: string;
  category: string;
  file_url: string;
  is_premium: boolean;
  is_active: boolean;
  created_at: string;
}

export interface TransactionRecord {
  id: string;
  user_id: string;
  plan_name: PlanId;
  amount: number;
  status: TransactionStatus;
  payment_ref: string;
  created_at: string;
}

export interface ViewerEntitlements {
  tier: EffectiveTier;
  user: {
    id: string;
    email: string;
    fullName: string | null;
    avatarUrl: string | null;
    role: UserRole;
    subscriptionStatus: SubscriptionStatus;
    subscriptionExpiresAt: string | null;
  } | null;
  includeWatermark: boolean;
  canUseLdr: boolean;
  canUseProAssets: boolean;
  canUseBokeh: boolean;
  canUploadCustomAssets: boolean;
  canExportLiveMoment: boolean;
  ldrExpiryHours: number;
  isAdmin: boolean;
}

export interface AdminMetricsSummary {
  totalUsers: number;
  totalProSubscribers: number;
  totalActiveLdrDrafts: number;
  totalAssets: number;
}

export type FrameAnalyticsCategory =
  | "pattern"
  | "club"
  | "hero"
  | "solid"
  | "gradient"
  | "custom";

export interface FrameUsageAnalyticsItem {
  key: string;
  label: string;
  category: FrameAnalyticsCategory;
  categoryLabel: string;
  count: number;
  soloCount: number;
  ldrCount: number;
  percentage: number;
  swatchCss: string;
  logoUrl: string | null;
  lastUsedAt: string | null;
}

export interface FrameUsageAnalyticsSummary {
  totalUses: number;
  topBorderLabel: string | null;
  topBorderCount: number;
  topCategoryLabel: string | null;
  categoryTotals: Array<{
    category: FrameAnalyticsCategory;
    label: string;
    count: number;
    percentage: number;
  }>;
  items: FrameUsageAnalyticsItem[];
}

export type PaymentMethodKind = "qris" | "bank";

export interface PaymentMethodRecord {
  id: string;
  kind: PaymentMethodKind;
  name: string;
  accountNumber: string;
  accountHolder: string;
  qrisImageUrl: string | null;
  qrisPayload: string | null;
  instructions: string;
  isActive: boolean;
  createdAt: string;
}

export interface TransactionPaymentMeta {
  paymentRef: string;
  methodId: string | null;
  methodLabel: string | null;
  senderName: string | null;
  userConfirmedAt: string | null;
}

export interface AdminTransactionView extends TransactionRecord {
  userEmail: string;
  userFullName: string | null;
  methodLabel: string | null;
  senderName: string | null;
  userConfirmedAt: string | null;
}

export interface UserTransactionView extends TransactionRecord {
  methodLabel: string | null;
  senderName: string | null;
  userConfirmedAt: string | null;
}
