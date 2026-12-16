import crypto from "node:crypto";

const NANOID_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz-";

function getSigningSecret(): string {
  return (
    process.env.LDR_SIGNING_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.CRON_SECRET ||
    "fotokita-local-dev-hmac-secret-do-not-use-in-prod"
  );
}

/** Generates a 21-character URL-safe nanoid-compatible random share token. */
export function generateShareToken(size = 21): string {
  const bytes = crypto.randomBytes(size);
  let token = "";
  for (let i = 0; i < size; i++) {
    token += NANOID_ALPHABET[bytes[i] & 63];
  }
  return token;
}

export function isValidShareToken(token: unknown): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{21}$/.test(token);
}

export function isValidPin(pin: unknown): pin is string {
  return typeof pin === "string" && /^\d{4}$/.test(pin);
}

/** Hashes a 4-digit PIN using Node scrypt with a random 16-byte salt. */
export function hashPin(pin: string): string {
  if (!isValidPin(pin)) {
    throw new Error("PIN harus terdiri dari tepat 4 angka.");
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(pin, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPin(pin: string, storedHash: string): boolean {
  if (!isValidPin(pin) || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(pin, salt, 32);
  const expected = Buffer.from(expectedHex, "hex");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

/** Creates a short-lived HMAC grant after PIN verification so subsequent API calls stay authorized. */
export function signPinGrant(shareToken: string, pinHash: string, ttlSeconds = 7200): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${shareToken}.${exp}`;
  const mac = crypto
    .createHmac("sha256", `${getSigningSecret()}:${pinHash}`)
    .update(payload)
    .digest("base64url");
  return `${exp}.${mac}`;
}

export function verifyPinGrant(grant: string | null | undefined, shareToken: string, pinHash: string): boolean {
  if (!grant || !grant.includes(".")) return false;
  const [expStr, sig] = grant.split(".");
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000) || !sig) return false;
  const payload = `${shareToken}.${exp}`;
  const expected = crypto
    .createHmac("sha256", `${getSigningSecret()}:${pinHash}`)
    .update(payload)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Mints a short-lived (default 15-min) Signed URL for local dev private storage objects. */
export function signLocalObjectUrl(storagePath: string, ttlSeconds = 900): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${storagePath}:${exp}`;
  const sig = crypto.createHmac("sha256", getSigningSecret()).update(payload).digest("base64url");
  const params = new URLSearchParams({
    path: storagePath,
    exp: String(exp),
    sig,
  });
  return `/api/ldr/signed-asset?${params.toString()}`;
}

export function verifyLocalObjectSignature(storagePath: string, expStr: string | null, sig: string | null): boolean {
  if (!storagePath || !expStr || !sig) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const payload = `${storagePath}:${exp}`;
  const expected = crypto.createHmac("sha256", getSigningSecret()).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
