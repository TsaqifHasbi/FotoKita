import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { settleTransactionAndActivatePro } from "@/lib/saas/repository";
import type { TransactionStatus } from "@/types/saas";

export const runtime = "nodejs";

function safeCompareHexOrString(actual: string, expected: string): boolean {
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function verifyMidtransNotification(payload: Record<string, unknown>): {
  valid: boolean;
  paymentRef: string;
  nextStatus: TransactionStatus;
} {
  const serverKey = process.env.MIDTRANS_SERVER_KEY ?? "";
  const orderId = String(payload.order_id ?? "");
  const statusCode = String(payload.status_code ?? "");
  const grossAmount = String(payload.gross_amount ?? "");
  const signatureKey = String(payload.signature_key ?? "").toLowerCase();

  if (!serverKey || !orderId || !statusCode || !grossAmount || !signatureKey) {
    return { valid: false, paymentRef: "", nextStatus: "pending" };
  }

  // Midtrans SHA-512 signature specification: SHA512(order_id + status_code + gross_amount + ServerKey)
  const expectedSig = crypto
    .createHash("sha512")
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest("hex")
    .toLowerCase();

  if (!safeCompareHexOrString(signatureKey, expectedSig)) {
    return { valid: false, paymentRef: "", nextStatus: "pending" };
  }

  const txStatus = String(payload.transaction_status ?? "");
  const fraudStatus = String(payload.fraud_status ?? "accept");
  let nextStatus: TransactionStatus = "pending";

  if (txStatus === "settlement" || (txStatus === "capture" && fraudStatus === "accept")) {
    nextStatus = "paid";
  } else if (txStatus === "deny" || txStatus === "cancel" || txStatus === "expire") {
    nextStatus = "failed";
  }

  return { valid: true, paymentRef: orderId, nextStatus };
}

function verifyMayarNotification(
  rawBody: string,
  payload: Record<string, unknown>,
  request: Request,
): {
  valid: boolean;
  paymentRef: string;
  nextStatus: TransactionStatus;
} {
  const webhookSecret = process.env.MAYAR_WEBHOOK_SECRET ?? "";
  if (!webhookSecret) {
    return { valid: false, paymentRef: "", nextStatus: "pending" };
  }

  const hmacHeader = request.headers.get("x-mayar-signature") ?? "";
  const callbackToken = request.headers.get("x-callback-token") ?? "";
  const expectedHmac = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  const hmacValid = hmacHeader ? safeCompareHexOrString(hmacHeader.toLowerCase(), expectedHmac) : false;
  const tokenValid = callbackToken ? safeCompareHexOrString(callbackToken, webhookSecret) : false;

  if (!hmacValid && !tokenValid) {
    return { valid: false, paymentRef: "", nextStatus: "pending" };
  }

  const dataObj =
    payload.data && typeof payload.data === "object"
      ? (payload.data as Record<string, unknown>)
      : payload;
  const extraData =
    dataObj.extraData && typeof dataObj.extraData === "object"
      ? (dataObj.extraData as Record<string, unknown>)
      : {};

  const paymentRef = String(
    extraData.payment_ref ?? dataObj.referenceId ?? payload.payment_ref ?? "",
  );
  const rawStatus = String(dataObj.status ?? payload.status ?? "").toUpperCase();
  let nextStatus: TransactionStatus = "pending";

  if (rawStatus === "PAID" || rawStatus === "SUCCESS" || rawStatus === "SETTLED") {
    nextStatus = "paid";
  } else if (rawStatus === "FAILED" || rawStatus === "EXPIRED" || rawStatus === "CANCELLED") {
    nextStatus = "failed";
  }

  return { valid: Boolean(paymentRef), paymentRef, nextStatus };
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const payload = JSON.parse(rawBody) as Record<string, unknown>;

    const isMidtrans = typeof payload.signature_key === "string" && typeof payload.order_id === "string";
    const result = isMidtrans
      ? verifyMidtransNotification(payload)
      : verifyMayarNotification(rawBody, payload, request);

    if (!result.valid) {
      return NextResponse.json(
        { error: "Signature webhook pembayaran tidak valid." },
        { status: 401 },
      );
    }

    const settled = await settleTransactionAndActivatePro(
      result.paymentRef,
      result.nextStatus,
    );
    if (!settled) {
      return NextResponse.json(
        { error: "Referensi transaksi tidak ditemukan." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      ok: true,
      paymentRef: settled.transaction.payment_ref,
      status: settled.transaction.status,
    });
  } catch {
    return NextResponse.json(
      { error: "Payload webhook pembayaran tidak dapat diproses." },
      { status: 400 },
    );
  }
}
