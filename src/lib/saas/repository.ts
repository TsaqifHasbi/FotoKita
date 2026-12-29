import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { LdrDraftRow } from "@/types/ldr";
import type {
  AdminMetricsSummary,
  AssetRecord,
  AssetType,
  PlanId,
  ProfileRecord,
  SubscriptionStatus,
  TransactionRecord,
  TransactionStatus,
  UserRole,
  ViewerEntitlements,
} from "@/types/saas";
import { computeEffectiveEntitlements, SUBSCRIPTION_PLANS } from "./plans";

export const PUBLIC_ASSETS_BUCKET = "public-assets";
export const LOCAL_SESSION_COOKIE = "fk_session";

function getSessionSecret(): string {
  return (
    process.env.LDR_SIGNING_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.CRON_SECRET ||
    "fotokita-local-dev-session-secret"
  );
}

export function isSupabaseAuthConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return Boolean(url && anon);
}

let adminSupabaseSingleton: SupabaseClient | null = null;

export function getSupabaseServiceAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  if (!adminSupabaseSingleton) {
    adminSupabaseSingleton = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return adminSupabaseSingleton;
}

export async function createSupabaseRouteClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anon = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)!;
  const cookieStore = await cookies();
  return createServerClient(url, anon, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Component renders cannot mutate response cookies directly.
        }
      },
    },
  });
}

// Local development database stored outside /public when Supabase keys are unset
interface LocalUserAuth {
  id: string;
  email: string;
  passwordHash: string;
}

interface LocalSaasDb {
  users: LocalUserAuth[];
  profiles: ProfileRecord[];
  assets: AssetRecord[];
  transactions: TransactionRecord[];
}

const LOCAL_ROOT = path.join(process.cwd(), ".local-ldr-storage");
const LOCAL_SAAS_FILE = path.join(LOCAL_ROOT, "saas_db.json");
const LOCAL_LDR_FILE = path.join(LOCAL_ROOT, "ldr_drafts.json");
const LOCAL_PUBLIC_ASSETS_DIR = path.join(LOCAL_ROOT, "public-assets");

let writeQueue: Promise<unknown> = Promise.resolve();
function withSaasLock<T>(task: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(task, task);
  writeQueue = next.catch(() => undefined);
  return next;
}

async function readLocalSaasDb(): Promise<LocalSaasDb> {
  try {
    const raw = await fs.readFile(LOCAL_SAAS_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalSaasDb>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
      assets: Array.isArray(parsed.assets) ? parsed.assets : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
    };
  } catch {
    return { users: [], profiles: [], assets: [], transactions: [] };
  }
}

async function writeLocalSaasDb(db: LocalSaasDb): Promise<void> {
  await fs.mkdir(LOCAL_ROOT, { recursive: true });
  const tmp = `${LOCAL_SAAS_FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(db, null, 2), "utf8");
  await fs.rename(tmp, LOCAL_SAAS_FILE);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hex] = stored.split(":");
  if (!salt || !hex) return false;
  const actual = crypto.scryptSync(password, salt, 32);
  const expected = Buffer.from(hex, "hex");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function signLocalSessionToken(userId: string, ttlSeconds = 7 * 86400): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${userId}.${exp}`;
  const sig = crypto.createHmac("sha256", getSessionSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyLocalSessionToken(token: string | undefined | null): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [userId, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!userId || !Number.isFinite(exp) || exp <= Math.floor(Date.now() / 1000)) return null;
  const payload = `${userId}.${expStr}`;
  const expected = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return userId;
}

export function isConfiguredAdminEmail(email: string): boolean {
  const raw = process.env.ADMIN_EMAILS ?? "";
  const list = raw
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.trim().toLowerCase());
}

export async function getProfileById(userId: string): Promise<ProfileRecord | null> {
  const sb = getSupabaseServiceAdmin();
  if (sb) {
    const { data, error } = await sb
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();
    if (error || !data) return null;
    return data as ProfileRecord;
  }
  const db = await readLocalSaasDb();
  return db.profiles.find((p) => p.id === userId) ?? null;
}

export async function getServerViewer(): Promise<ViewerEntitlements> {
  if (isSupabaseAuthConfigured()) {
    try {
      const authClient = await createSupabaseRouteClient();
      const {
        data: { user },
      } = await authClient.auth.getUser();
      if (!user) return computeEffectiveEntitlements(null);

      const sbAdmin = getSupabaseServiceAdmin();
      let profile: ProfileRecord | null = null;

      if (sbAdmin) {
        const { data } = await sbAdmin
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .maybeSingle();
        profile = (data as ProfileRecord | null) ?? null;
        if (!profile) {
          const initialRole: UserRole = isConfiguredAdminEmail(user.email ?? "")
            ? "admin"
            : "free";
          const { data: created } = await sbAdmin
            .from("profiles")
            .upsert({
              id: user.id,
              email: user.email ?? "",
              full_name:
                (user.user_metadata?.full_name as string | undefined) ??
                (user.user_metadata?.name as string | undefined) ??
                null,
              avatar_url: (user.user_metadata?.avatar_url as string | undefined) ?? null,
              role: initialRole,
              subscription_status: "inactive",
            })
            .select("*")
            .single();
          profile = (created as ProfileRecord | null) ?? null;
        } else if (
          profile.role !== "admin" &&
          isConfiguredAdminEmail(user.email ?? profile.email ?? "")
        ) {
          const { data: promoted } = await sbAdmin
            .from("profiles")
            .update({ role: "admin" })
            .eq("id", user.id)
            .select("*")
            .single();
          if (promoted) {
            profile = promoted as ProfileRecord;
          } else {
            profile = { ...profile, role: "admin" };
          }
        }
      } else {
        const { data } = await authClient
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .maybeSingle();
        profile = (data as ProfileRecord | null) ?? null;
      }

      return computeEffectiveEntitlements(profile);
    } catch {
      return computeEffectiveEntitlements(null);
    }
  }

  const cookieStore = await cookies();
  const rawToken = cookieStore.get(LOCAL_SESSION_COOKIE)?.value;
  const userId = verifyLocalSessionToken(rawToken);
  if (!userId) return computeEffectiveEntitlements(null);
  const profile = await getProfileById(userId);
  return computeEffectiveEntitlements(profile);
}

export async function registerLocalAccount(input: {
  email: string;
  password: string;
  fullName: string;
  grantDevAdmin?: boolean;
}): Promise<ProfileRecord> {
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Format alamat email tidak valid.");
  }
  if (input.password.length < 6) {
    throw new Error("Kata sandi minimal terdiri dari 6 karakter.");
  }

  return withSaasLock(async () => {
    const db = await readLocalSaasDb();
    if (db.users.some((u) => u.email === email)) {
      throw new Error("Email tersebut sudah terdaftar. Silakan masuk.");
    }
    const id = crypto.randomUUID();
    const allowDevAdmin =
      process.env.NODE_ENV === "development" && Boolean(input.grantDevAdmin);
    const role: UserRole =
      isConfiguredAdminEmail(email) || allowDevAdmin ? "admin" : "free";

    const userRow: LocalUserAuth = {
      id,
      email,
      passwordHash: hashPassword(input.password),
    };
    const profile: ProfileRecord = {
      id,
      email,
      full_name: input.fullName.trim().slice(0, 60) || null,
      avatar_url: null,
      role,
      subscription_status: "inactive",
      subscription_expires_at: null,
      created_at: new Date().toISOString(),
    };
    db.users.push(userRow);
    db.profiles.push(profile);
    await writeLocalSaasDb(db);
    return profile;
  });
}

export async function authenticateLocalAccount(
  emailRaw: string,
  password: string,
): Promise<ProfileRecord> {
  const email = emailRaw.trim().toLowerCase();
  const db = await readLocalSaasDb();
  const user = db.users.find((u) => u.email === email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    throw new Error("Email atau kata sandi tidak sesuai.");
  }
  const profile = db.profiles.find((p) => p.id === user.id);
  if (!profile) {
    throw new Error("Profil akun tidak ditemukan.");
  }
  return profile;
}

export async function updateLocalAccountPassword(
  userId: string,
  nextPassword: string,
): Promise<boolean> {
  if (nextPassword.length < 6) {
    throw new Error("Kata sandi minimal terdiri dari 6 karakter.");
  }
  return withSaasLock(async () => {
    const db = await readLocalSaasDb();
    const idx = db.users.findIndex((u) => u.id === userId);
    if (idx === -1) return false;
    db.users[idx] = {
      ...db.users[idx],
      passwordHash: hashPassword(nextPassword),
    };
    await writeLocalSaasDb(db);
    return true;
  });
}

export async function updateUserProfile(
  userId: string,
  patch: { fullName?: string | null; avatarUrl?: string | null },
): Promise<ProfileRecord | null> {
  const cleanPatch: { full_name?: string | null; avatar_url?: string | null } = {};
  if (patch.fullName !== undefined) {
    const trimmed = (patch.fullName ?? "").trim().slice(0, 60);
    cleanPatch.full_name = trimmed || null;
  }
  if (patch.avatarUrl !== undefined) {
    cleanPatch.avatar_url = patch.avatarUrl ? patch.avatarUrl.trim().slice(0, 500) : null;
  }

  const sb = getSupabaseServiceAdmin();
  if (sb) {
    const { data, error } = await sb
      .from("profiles")
      .update(cleanPatch)
      .eq("id", userId)
      .select("*")
      .maybeSingle();
    if (error || !data) {
      throw new Error(`Gagal memperbarui profil: ${error?.message ?? "tidak ditemukan"}`);
    }
    if (cleanPatch.full_name !== undefined || cleanPatch.avatar_url !== undefined) {
      await sb.auth.admin
        .updateUserById(userId, {
          user_metadata: {
            ...(cleanPatch.full_name !== undefined ? { full_name: cleanPatch.full_name } : {}),
            ...(cleanPatch.avatar_url !== undefined ? { avatar_url: cleanPatch.avatar_url } : {}),
          },
        })
        .catch(() => undefined);
    }
    return data as ProfileRecord;
  }

  return withSaasLock(async () => {
    const db = await readLocalSaasDb();
    const idx = db.profiles.findIndex((p) => p.id === userId);
    if (idx === -1) return null;
    db.profiles[idx] = {
      ...db.profiles[idx],
      ...(cleanPatch.full_name !== undefined ? { full_name: cleanPatch.full_name } : {}),
      ...(cleanPatch.avatar_url !== undefined ? { avatar_url: cleanPatch.avatar_url } : {}),
    };
    await writeLocalSaasDb(db);
    return db.profiles[idx];
  });
}

export async function uploadUserAvatarFile(
  userId: string,
  bytes: Uint8Array,
  mimeType: "image/png" | "image/webp",
): Promise<string> {
  const ext = mimeType === "image/webp" ? "webp" : "png";
  const safeId = userId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 36) || "user";
  const fileName = `avatar-${safeId}-${Date.now()}.${ext}`;
  const sb = getSupabaseServiceAdmin();
  if (sb) {
    const storagePath = `avatars/${fileName}`;
    const { error } = await sb.storage.from(PUBLIC_ASSETS_BUCKET).upload(storagePath, bytes, {
      contentType: mimeType,
      upsert: true,
      cacheControl: "86400",
    });
    if (error) {
      throw new Error(`Gagal mengunggah foto profil: ${error.message}`);
    }
    const { data } = sb.storage.from(PUBLIC_ASSETS_BUCKET).getPublicUrl(storagePath);
    return data.publicUrl;
  }

  await fs.mkdir(LOCAL_PUBLIC_ASSETS_DIR, { recursive: true });
  await fs.writeFile(path.join(LOCAL_PUBLIC_ASSETS_DIR, fileName), Buffer.from(bytes));
  return `/api/public-assets/${fileName}`;
}

// Assets Catalog Operations
export async function listCatalogAssets(includeInactive = false): Promise<AssetRecord[]> {
  const sb = getSupabaseServiceAdmin();
  if (sb) {
    let query = sb.from("assets").select("*").order("created_at", { ascending: false });
    if (!includeInactive) {
      query = query.eq("is_active", true);
    }
    const { data, error } = await query;
    if (error) throw new Error(`Gagal memuat katalog aset: ${error.message}`);
    return (data ?? []) as AssetRecord[];
  }

  const db = await readLocalSaasDb();
  const list = includeInactive ? db.assets : db.assets.filter((a) => a.is_active);
  return [...list].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
}

export async function uploadPublicCatalogAssetFile(
  bytes: Uint8Array,
  mimeType: "image/png" | "image/webp" | "image/svg+xml",
): Promise<string> {
  const ext =
    mimeType === "image/svg+xml" ? "svg" : mimeType === "image/webp" ? "webp" : "png";
  const fileName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const sb = getSupabaseServiceAdmin();
  if (sb) {
    const storagePath = `catalog/${fileName}`;
    const { error } = await sb.storage.from(PUBLIC_ASSETS_BUCKET).upload(storagePath, bytes, {
      contentType: mimeType,
      upsert: false,
      cacheControl: "86400",
    });
    if (error) throw new Error(`Gagal mengunggah aset ke public-assets: ${error.message}`);
    const { data } = sb.storage.from(PUBLIC_ASSETS_BUCKET).getPublicUrl(storagePath);
    return data.publicUrl;
  }

  await fs.mkdir(LOCAL_PUBLIC_ASSETS_DIR, { recursive: true });
  await fs.writeFile(path.join(LOCAL_PUBLIC_ASSETS_DIR, fileName), Buffer.from(bytes));
  return `/api/public-assets/${fileName}`;
}

export async function readLocalPublicAssetFile(
  fileName: string,
): Promise<{ bytes: Buffer; mimeType: string } | null> {
  if (!/^[a-zA-Z0-9._-]+\.(png|webp|svg)$/.test(fileName) || fileName.includes("..")) {
    return null;
  }
  const target = path.join(LOCAL_PUBLIC_ASSETS_DIR, fileName);
  if (!target.startsWith(LOCAL_PUBLIC_ASSETS_DIR)) return null;
  try {
    const bytes = await fs.readFile(target);
    const mimeType = fileName.endsWith(".svg")
      ? "image/svg+xml"
      : fileName.endsWith(".webp")
        ? "image/webp"
        : "image/png";
    return { bytes, mimeType };
  } catch {
    return null;
  }
}

export async function createCatalogAsset(input: {
  type: AssetType;
  name: string;
  category: string;
  fileUrl: string;
  isPremium: boolean;
  isActive: boolean;
}): Promise<AssetRecord> {
  const sb = getSupabaseServiceAdmin();
  if (sb) {
    const { data, error } = await sb
      .from("assets")
      .insert({
        type: input.type,
        name: input.name,
        category: input.category,
        file_url: input.fileUrl,
        is_premium: input.isPremium,
        is_active: input.isActive,
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(`Gagal menyimpan aset: ${error?.message ?? "unknown"}`);
    return data as AssetRecord;
  }

  return withSaasLock(async () => {
    const db = await readLocalSaasDb();
    const record: AssetRecord = {
      id: crypto.randomUUID(),
      type: input.type,
      name: input.name,
      category: input.category,
      file_url: input.fileUrl,
      is_premium: input.isPremium,
      is_active: input.isActive,
      created_at: new Date().toISOString(),
    };
    db.assets.push(record);
    await writeLocalSaasDb(db);
    return record;
  });
}

export async function updateCatalogAsset(
  assetId: string,
  patch: Partial<Pick<AssetRecord, "name" | "category" | "is_premium" | "is_active">>,
): Promise<AssetRecord | null> {
  const sb = getSupabaseServiceAdmin();
  if (sb) {
    const { data, error } = await sb
      .from("assets")
      .update(patch)
      .eq("id", assetId)
      .select("*")
      .maybeSingle();
    if (error || !data) return null;
    return data as AssetRecord;
  }

  return withSaasLock(async () => {
    const db = await readLocalSaasDb();
    const idx = db.assets.findIndex((a) => a.id === assetId);
    if (idx === -1) return null;
    db.assets[idx] = { ...db.assets[idx], ...patch };
    await writeLocalSaasDb(db);
    return db.assets[idx];
  });
}

export async function deleteCatalogAsset(assetId: string): Promise<boolean> {
  const sb = getSupabaseServiceAdmin();
  if (sb) {
    const { error } = await sb.from("assets").delete().eq("id", assetId);
    return !error;
  }

  return withSaasLock(async () => {
    const db = await readLocalSaasDb();
    const before = db.assets.length;
    db.assets = db.assets.filter((a) => a.id !== assetId);
    await writeLocalSaasDb(db);
    return db.assets.length < before;
  });
}

// Admin Metrics & User Management
export async function getAdminMetricsSummary(): Promise<AdminMetricsSummary> {
  const nowIso = new Date().toISOString();
  const sb = getSupabaseServiceAdmin();
  if (sb) {
    const [usersRes, proRes, draftsRes, assetsRes] = await Promise.all([
      sb.from("profiles").select("id", { count: "exact", head: true }),
      sb
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "pro")
        .eq("subscription_status", "active"),
      sb
        .from("ldr_drafts")
        .select("id", { count: "exact", head: true })
        .neq("status", "expired")
        .gt("expires_at", nowIso),
      sb.from("assets").select("id", { count: "exact", head: true }),
    ]);

    return {
      totalUsers: usersRes.count ?? 0,
      totalProSubscribers: proRes.count ?? 0,
      totalActiveLdrDrafts: draftsRes.count ?? 0,
      totalAssets: assetsRes.count ?? 0,
    };
  }

  const db = await readLocalSaasDb();
  let ldrRows: LdrDraftRow[] = [];
  try {
    const rawLdr = await fs.readFile(LOCAL_LDR_FILE, "utf8");
    const parsed = JSON.parse(rawLdr);
    if (Array.isArray(parsed)) ldrRows = parsed as LdrDraftRow[];
  } catch {
    ldrRows = [];
  }

  const nowMs = Date.now();
  const totalProSubscribers = db.profiles.filter((p) => {
    if (p.role !== "pro" || p.subscription_status !== "active") return false;
    if (!p.subscription_expires_at) return true;
    return new Date(p.subscription_expires_at).getTime() > nowMs;
  }).length;

  const totalActiveLdrDrafts = ldrRows.filter(
    (d) => d.status !== "expired" && new Date(d.expires_at).getTime() > nowMs,
  ).length;

  return {
    totalUsers: db.profiles.length,
    totalProSubscribers,
    totalActiveLdrDrafts,
    totalAssets: db.assets.length,
  };
}

export async function listProfilesForAdmin(emailQuery = ""): Promise<ProfileRecord[]> {
  const q = emailQuery.trim().toLowerCase();
  const sb = getSupabaseServiceAdmin();
  if (sb) {
    let query = sb.from("profiles").select("*").order("created_at", { ascending: false }).limit(100);
    if (q) {
      query = query.ilike("email", `%${q}%`);
    }
    const { data, error } = await query;
    if (error) throw new Error(`Gagal memuat daftar user: ${error.message}`);
    return (data ?? []) as ProfileRecord[];
  }

  const db = await readLocalSaasDb();
  const filtered = q
    ? db.profiles.filter((p) => p.email.toLowerCase().includes(q))
    : db.profiles;
  return [...filtered].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
}

export async function adminSetUserRole(
  targetUserId: string,
  nextRole: UserRole,
): Promise<ProfileRecord | null> {
  const now = new Date();
  let subStatus: SubscriptionStatus = "inactive";
  let subExpiresAt: string | null = null;

  if (nextRole === "pro") {
    subStatus = "active";
    subExpiresAt = new Date(now.getTime() + 30 * 86400 * 1000).toISOString();
  } else if (nextRole === "admin") {
    subStatus = "active";
    subExpiresAt = null;
  }

  const sb = getSupabaseServiceAdmin();
  if (sb) {
    const { data, error } = await sb
      .from("profiles")
      .update({
        role: nextRole,
        subscription_status: subStatus,
        subscription_expires_at: subExpiresAt,
      })
      .eq("id", targetUserId)
      .select("*")
      .maybeSingle();
    if (error || !data) return null;
    return data as ProfileRecord;
  }

  return withSaasLock(async () => {
    const db = await readLocalSaasDb();
    const idx = db.profiles.findIndex((p) => p.id === targetUserId);
    if (idx === -1) return null;
    db.profiles[idx] = {
      ...db.profiles[idx],
      role: nextRole,
      subscription_status: subStatus,
      subscription_expires_at: subExpiresAt,
    };
    await writeLocalSaasDb(db);
    return db.profiles[idx];
  });
}

export async function adminDeleteUser(targetUserId: string): Promise<boolean> {
  const sb = getSupabaseServiceAdmin();
  if (sb) {
    const { data: existingProfile } = await sb
      .from("profiles")
      .select("id")
      .eq("id", targetUserId)
      .maybeSingle();

    const { error } = await sb.auth.admin.deleteUser(targetUserId);
    if (error) {
      const msg = error.message.toLowerCase();
      const notFoundInAuth = error.status === 404 || msg.includes("not found");
      if (!notFoundInAuth) {
        throw new Error(`Gagal menghapus akun di Supabase Auth: ${error.message}`);
      }
      if (!existingProfile) {
        return false;
      }
      const { error: delProfileErr } = await sb
        .from("profiles")
        .delete()
        .eq("id", targetUserId);
      if (delProfileErr) {
        throw new Error(`Gagal menghapus profil pengguna: ${delProfileErr.message}`);
      }
      return true;
    }

    // Ensure profile row is cleaned up even if cascade wasn't triggered for any reason
    await sb.from("profiles").delete().eq("id", targetUserId);
    return true;
  }

  return withSaasLock(async () => {
    const db = await readLocalSaasDb();
    const hadProfile = db.profiles.some((p) => p.id === targetUserId);
    const hadAuth = db.users.some((u) => u.id === targetUserId);
    if (!hadProfile && !hadAuth) return false;

    db.profiles = db.profiles.filter((p) => p.id !== targetUserId);
    db.users = db.users.filter((u) => u.id !== targetUserId);
    db.transactions = db.transactions.filter((t) => t.user_id !== targetUserId);
    await writeLocalSaasDb(db);
    return true;
  });
}

// Billing & Webhook Transactions
export async function createPendingTransaction(
  userId: string,
  planId: PlanId,
  overrideAmountIdr?: number,
): Promise<TransactionRecord> {
  const plan = SUBSCRIPTION_PLANS[planId];
  const resolvedAmount =
    typeof overrideAmountIdr === "number" &&
    Number.isFinite(overrideAmountIdr) &&
    overrideAmountIdr >= 1000
      ? Math.round(overrideAmountIdr)
      : plan.amountIdr;
  const paymentRef = `FK-${planId === "pro_weekly" ? "WK" : "MO"}-${Date.now()}-${crypto
    .randomBytes(3)
    .toString("hex")
    .toUpperCase()}`;

  const sb = getSupabaseServiceAdmin();
  if (sb) {
    const { data, error } = await sb
      .from("transactions")
      .insert({
        user_id: userId,
        plan_name: planId,
        amount: resolvedAmount,
        status: "pending",
        payment_ref: paymentRef,
      })
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(`Gagal membuat transaksi: ${error?.message ?? "unknown"}`);
    }
    return data as TransactionRecord;
  }

  return withSaasLock(async () => {
    const db = await readLocalSaasDb();
    const tx: TransactionRecord = {
      id: crypto.randomUUID(),
      user_id: userId,
      plan_name: planId,
      amount: resolvedAmount,
      status: "pending",
      payment_ref: paymentRef,
      created_at: new Date().toISOString(),
    };
    db.transactions.push(tx);
    await writeLocalSaasDb(db);
    return tx;
  });
}

export async function hasUserPaidProTransaction(userId: string): Promise<boolean> {
  if (!userId) return false;
  const sb = getSupabaseServiceAdmin();
  if (sb) {
    const { count, error } = await sb
      .from("transactions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("status", "paid");
    if (error) return false;
    return (count ?? 0) > 0;
  }
  const db = await readLocalSaasDb();
  return db.transactions.some((t) => t.user_id === userId && t.status === "paid");
}

export async function getTransactionByRef(paymentRef: string): Promise<TransactionRecord | null> {
  const sb = getSupabaseServiceAdmin();
  if (sb) {
    const { data, error } = await sb
      .from("transactions")
      .select("*")
      .eq("payment_ref", paymentRef)
      .maybeSingle();
    if (error || !data) return null;
    return data as TransactionRecord;
  }
  const db = await readLocalSaasDb();
  return db.transactions.find((t) => t.payment_ref === paymentRef) ?? null;
}

export async function settleTransactionAndActivatePro(
  paymentRef: string,
  nextStatus: TransactionStatus,
): Promise<{ transaction: TransactionRecord; profile: ProfileRecord | null } | null> {
  const tx = await getTransactionByRef(paymentRef);
  if (!tx) return null;

  // Idempotency: if webhook retries an already paid transaction, return current state without double-extending
  if (tx.status === "paid") {
    const profile = await getProfileById(tx.user_id);
    return { transaction: tx, profile };
  }

  const plan = SUBSCRIPTION_PLANS[tx.plan_name];
  const durationMs = (plan?.durationDays ?? 30) * 86400 * 1000;

  const sb = getSupabaseServiceAdmin();
  if (sb) {
    const { data: updatedTx, error: txErr } = await sb
      .from("transactions")
      .update({ status: nextStatus })
      .eq("id", tx.id)
      .select("*")
      .single();
    if (txErr || !updatedTx) return null;

    let updatedProfile: ProfileRecord | null = null;
    if (nextStatus === "paid") {
      const currentProfile = await getProfileById(tx.user_id);
      const baseTime =
        currentProfile?.subscription_expires_at &&
        new Date(currentProfile.subscription_expires_at).getTime() > Date.now()
          ? new Date(currentProfile.subscription_expires_at).getTime()
          : Date.now();
      const nextExpires = new Date(baseTime + durationMs).toISOString();
      const nextRole: UserRole = currentProfile?.role === "admin" ? "admin" : "pro";

      const { data: pData } = await sb
        .from("profiles")
        .update({
          role: nextRole,
          subscription_status: "active",
          subscription_expires_at: nextExpires,
        })
        .eq("id", tx.user_id)
        .select("*")
        .maybeSingle();
      updatedProfile = (pData as ProfileRecord | null) ?? null;
    }
    return { transaction: updatedTx as TransactionRecord, profile: updatedProfile };
  }

  return withSaasLock(async () => {
    const db = await readLocalSaasDb();
    const txIdx = db.transactions.findIndex((t) => t.payment_ref === paymentRef);
    if (txIdx === -1) return null;
    if (db.transactions[txIdx].status === "paid") {
      const existingProfile = db.profiles.find((p) => p.id === db.transactions[txIdx].user_id) ?? null;
      return { transaction: db.transactions[txIdx], profile: existingProfile };
    }

    db.transactions[txIdx] = { ...db.transactions[txIdx], status: nextStatus };
    let updatedProfile: ProfileRecord | null = null;

    if (nextStatus === "paid") {
      const pIdx = db.profiles.findIndex((p) => p.id === tx.user_id);
      if (pIdx !== -1) {
        const cur = db.profiles[pIdx];
        const baseMs =
          cur.subscription_expires_at &&
          new Date(cur.subscription_expires_at).getTime() > Date.now()
            ? new Date(cur.subscription_expires_at).getTime()
            : Date.now();
        db.profiles[pIdx] = {
          ...cur,
          role: cur.role === "admin" ? "admin" : "pro",
          subscription_status: "active",
          subscription_expires_at: new Date(baseMs + durationMs).toISOString(),
        };
        updatedProfile = db.profiles[pIdx];
      }
    }

    await writeLocalSaasDb(db);
    return { transaction: db.transactions[txIdx], profile: updatedProfile };
  });
}
