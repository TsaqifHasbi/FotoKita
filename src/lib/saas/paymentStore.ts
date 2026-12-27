import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { getSupabaseServiceAdmin, listProfilesForAdmin } from "@/lib/saas/repository";
import type {
  AdminTransactionView,
  PaymentMethodKind,
  PaymentMethodRecord,
  TransactionPaymentMeta,
  TransactionRecord,
  UserTransactionView,
} from "@/types/saas";

const TELEMETRY_BUCKET = "app-telemetry";
const PAYMENT_CONFIG_OBJECT = "payment_config_v1.json";
const LOCAL_ROOT = path.join(process.cwd(), ".local-ldr-storage");
const LOCAL_PAYMENT_FILE = path.join(LOCAL_ROOT, PAYMENT_CONFIG_OBJECT);
const LOCAL_SAAS_FILE = path.join(LOCAL_ROOT, "saas_db.json");

interface PaymentConfigDoc {
  version: 1;
  methods: PaymentMethodRecord[];
  txMeta: Record<string, TransactionPaymentMeta>;
}

let paymentWriteChain: Promise<unknown> = Promise.resolve();
let ensuredPaymentBucket = false;

function withPaymentLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = paymentWriteChain.then(fn, fn);
  paymentWriteChain = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function emptyPaymentDoc(): PaymentConfigDoc {
  return { version: 1, methods: [], txMeta: {} };
}

async function ensurePaymentBucket(): Promise<boolean> {
  const sb = getSupabaseServiceAdmin();
  if (!sb) return false;
  if (ensuredPaymentBucket) return true;
  try {
    const { data: buckets, error } = await sb.storage.listBuckets();
    if (error) return false;
    const exists = (buckets ?? []).some((b) => b.name === TELEMETRY_BUCKET);
    if (!exists) {
      const { error: createErr } = await sb.storage.createBucket(TELEMETRY_BUCKET, {
        public: false,
      });
      if (createErr && !createErr.message.toLowerCase().includes("already exists")) {
        return false;
      }
    }
    ensuredPaymentBucket = true;
    return true;
  } catch {
    return false;
  }
}

async function readPaymentDoc(): Promise<PaymentConfigDoc> {
  const sb = getSupabaseServiceAdmin();
  if (sb && (await ensurePaymentBucket())) {
    try {
      const { data, error } = await sb.storage
        .from(TELEMETRY_BUCKET)
        .download(PAYMENT_CONFIG_OBJECT);
      if (!error && data) {
        const text = await data.text();
        const parsed = JSON.parse(text) as Partial<PaymentConfigDoc>;
        return {
          version: 1,
          methods: Array.isArray(parsed.methods) ? parsed.methods : [],
          txMeta:
            parsed.txMeta && typeof parsed.txMeta === "object"
              ? (parsed.txMeta as Record<string, TransactionPaymentMeta>)
              : {},
        };
      }
    } catch {
      // Object not created yet.
    }
    return emptyPaymentDoc();
  }

  try {
    const raw = await fs.readFile(LOCAL_PAYMENT_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<PaymentConfigDoc>;
    return {
      version: 1,
      methods: Array.isArray(parsed.methods) ? parsed.methods : [],
      txMeta:
        parsed.txMeta && typeof parsed.txMeta === "object"
          ? (parsed.txMeta as Record<string, TransactionPaymentMeta>)
          : {},
    };
  } catch {
    return emptyPaymentDoc();
  }
}

async function writePaymentDoc(doc: PaymentConfigDoc): Promise<void> {
  const payload = JSON.stringify(doc, null, 2);
  const sb = getSupabaseServiceAdmin();
  if (sb && (await ensurePaymentBucket())) {
    const bytes = Buffer.from(payload, "utf8");
    const { error } = await sb.storage
      .from(TELEMETRY_BUCKET)
      .upload(PAYMENT_CONFIG_OBJECT, bytes, {
        contentType: "application/json",
        upsert: true,
      });
    if (error) {
      throw new Error(`Gagal menyimpan konfigurasi pembayaran: ${error.message}`);
    }
    return;
  }

  await fs.mkdir(LOCAL_ROOT, { recursive: true });
  const tmp = `${LOCAL_PAYMENT_FILE}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, payload, "utf8");
  await fs.rename(tmp, LOCAL_PAYMENT_FILE);
}

export async function listPaymentMethods(includeInactive = false): Promise<PaymentMethodRecord[]> {
  const doc = await readPaymentDoc();
  const list = includeInactive ? doc.methods : doc.methods.filter((m) => m.isActive);
  return [...list].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export async function createPaymentMethod(input: {
  kind: PaymentMethodKind;
  name: string;
  accountNumber?: string;
  accountHolder?: string;
  qrisImageUrl?: string | null;
  qrisPayload?: string | null;
  instructions?: string;
  isActive?: boolean;
}): Promise<PaymentMethodRecord> {
  const record: PaymentMethodRecord = {
    id: crypto.randomUUID(),
    kind: input.kind,
    name: input.name.trim().slice(0, 60),
    accountNumber: (input.accountNumber ?? "").trim().slice(0, 48),
    accountHolder: (input.accountHolder ?? "").trim().slice(0, 60),
    qrisImageUrl: input.qrisImageUrl ?? null,
    qrisPayload: input.qrisPayload ? input.qrisPayload.trim().slice(0, 1024) : null,
    instructions: (input.instructions ?? "").trim().slice(0, 200),
    isActive: input.isActive ?? true,
    createdAt: new Date().toISOString(),
  };

  return withPaymentLock(async () => {
    const doc = await readPaymentDoc();
    doc.methods.unshift(record);
    await writePaymentDoc(doc);
    return record;
  });
}

export async function updatePaymentMethod(
  id: string,
  patch: Partial<Pick<PaymentMethodRecord, "isActive" | "name" | "accountNumber" | "accountHolder" | "instructions">>,
): Promise<PaymentMethodRecord | null> {
  return withPaymentLock(async () => {
    const doc = await readPaymentDoc();
    const idx = doc.methods.findIndex((m) => m.id === id);
    if (idx === -1) return null;
    doc.methods[idx] = { ...doc.methods[idx], ...patch };
    await writePaymentDoc(doc);
    return doc.methods[idx];
  });
}

export async function deletePaymentMethod(id: string): Promise<boolean> {
  return withPaymentLock(async () => {
    const doc = await readPaymentDoc();
    const before = doc.methods.length;
    doc.methods = doc.methods.filter((m) => m.id !== id);
    if (doc.methods.length === before) return false;
    await writePaymentDoc(doc);
    return true;
  });
}

export async function recordUserPaymentConfirmation(input: {
  paymentRef: string;
  methodId: string | null;
  methodLabel: string | null;
  senderName: string | null;
}): Promise<TransactionPaymentMeta> {
  const entry: TransactionPaymentMeta = {
    paymentRef: input.paymentRef,
    methodId: input.methodId,
    methodLabel: input.methodLabel?.trim().slice(0, 80) || null,
    senderName: input.senderName?.trim().slice(0, 80) || null,
    userConfirmedAt: new Date().toISOString(),
  };

  return withPaymentLock(async () => {
    const doc = await readPaymentDoc();
    doc.txMeta[input.paymentRef] = entry;
    await writePaymentDoc(doc);
    return entry;
  });
}

export async function listTransactionsForAdmin(): Promise<AdminTransactionView[]> {
  const [doc, profiles] = await Promise.all([
    readPaymentDoc(),
    listProfilesForAdmin("").catch(() => []),
  ]);
  const profileMap = new Map(profiles.map((p) => [p.id, p]));

  let rows: TransactionRecord[] = [];
  const sb = getSupabaseServiceAdmin();
  if (sb) {
    const { data, error } = await sb
      .from("transactions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(80);
    if (!error && Array.isArray(data)) {
      rows = data as TransactionRecord[];
    }
  } else {
    try {
      const raw = await fs.readFile(LOCAL_SAAS_FILE, "utf8");
      const parsed = JSON.parse(raw) as { transactions?: TransactionRecord[] };
      rows = Array.isArray(parsed.transactions) ? parsed.transactions : [];
    } catch {
      rows = [];
    }
  }

  return rows
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 80)
    .map((tx) => {
      const prof = profileMap.get(tx.user_id);
      const meta = doc.txMeta[tx.payment_ref];
      return {
        ...tx,
        userEmail: prof?.email ?? tx.user_id,
        userFullName: prof?.full_name ?? null,
        methodLabel: meta?.methodLabel ?? null,
        senderName: meta?.senderName ?? null,
        userConfirmedAt: meta?.userConfirmedAt ?? null,
      };
    });
}

export async function listTransactionsForUser(userId: string): Promise<UserTransactionView[]> {
  if (!userId) return [];
  const doc = await readPaymentDoc();

  let rows: TransactionRecord[] = [];
  const sb = getSupabaseServiceAdmin();
  if (sb) {
    const { data, error } = await sb
      .from("transactions")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(30);
    if (!error && Array.isArray(data)) {
      rows = data as TransactionRecord[];
    }
  } else {
    try {
      const raw = await fs.readFile(LOCAL_SAAS_FILE, "utf8");
      const parsed = JSON.parse(raw) as { transactions?: TransactionRecord[] };
      rows = (Array.isArray(parsed.transactions) ? parsed.transactions : []).filter(
        (t) => t.user_id === userId,
      );
    } catch {
      rows = [];
    }
  }

  return rows
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 30)
    .map((tx) => {
      const meta = doc.txMeta[tx.payment_ref];
      return {
        ...tx,
        methodLabel: meta?.methodLabel ?? null,
        senderName: meta?.senderName ?? null,
        userConfirmedAt: meta?.userConfirmedAt ?? null,
      };
    });
}
