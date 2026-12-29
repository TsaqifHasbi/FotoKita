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

function mapMidtransStatus(txStatus: string, fraudStatus: string): TransactionStatus {
  if (txStatus === "settlement" || (txStatus === "capture" && fraudStatus === "accept")) {
    return "paid";
  }
  if (txStatus === "deny" || txStatus === "cancel" || txStatus === "expire") {
    return "failed";
  }
  return "pending";
}

function getCandidateMidtransSigningKeys(): string[] {
  const rawList = [
    process.env.MIDTRANS_SERVER_KEY ?? "",
    ...(process.env.MIDTRANS_WEBHOOK_KEYS ?? "").split(","),
  ];
  return Array.from(new Set(rawList.map((k) => k.trim()).filter(Boolean)));
}

async function verifyMidtransNotification(payload: Record<string, unknown>): Promise<{
  valid: boolean;
  paymentRef: string;
  nextStatus: TransactionStatus;
}> {
  const candidateKeys = getCandidateMidtransSigningKeys();
  const orderId = String(payload.order_id ?? "").trim();
  const statusCode = String(payload.status_code ?? "").trim();
  const grossAmount = String(payload.gross_amount ?? "").trim();
  const signatureKey = String(payload.signature_key ?? "").trim().toLowerCase();

  if (candidateKeys.length === 0 || !orderId || !statusCode || !grossAmount || !signatureKey) {
    return { valid: false, paymentRef: "", nextStatus: "pending" };
  }

  // 1) Primary verification: SHA512(order_id + status_code + gross_amount + ServerKey).
  // Note: New Midtrans accounts with Scoped Server Keys still sign outgoing HTTP webhook
  // notifications using the account's default Merchant Server Key, so we check all configured keys.
  let signatureMatched = false;
  for (const key of candidateKeys) {
    const expectedSig = crypto
      .createHash("sha512")
      .update(`${orderId}${statusCode}${grossAmount}${key}`)
      .digest("hex")
      .toLowerCase();
    if (safeCompareHexOrString(signatureKey, expectedSig)) {
      signatureMatched = true;
      break;
    }
  }

  if (signatureMatched) {
    const txStatus = String(payload.transaction_status ?? "");
    const fraudStatus = String(payload.fraud_status ?? "accept");
    return {
      valid: true,
      paymentRef: orderId,
      nextStatus: mapMidtransStatus(txStatus, fraudStatus),
    };
  }

  // 2) Fallback verification: if MIDTRANS_WEBHOOK_KEYS wasn't set on Vercel yet and only the
  // Scoped API Server Key is present, authenticate the notification directly with Midtrans Status API.
  const apiServerKey = process.env.MIDTRANS_SERVER_KEY?.trim();
  if (apiServerKey && !orderId.startsWith("payment_notif_test_")) {
    try {
      const isProd = process.env.MIDTRANS_IS_PRODUCTION === "true";
      const statusUrl = isProd
        ? `https://api.midtrans.com/v2/${encodeURIComponent(orderId)}/status`
        : `https://api.sandbox.midtrans.com/v2/${encodeURIComponent(orderId)}/status`;
      const authHeader = Buffer.from(`${apiServerKey}:`).toString("base64");
      const res = await fetch(statusUrl, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Basic ${authHeader}`,
        },
        cache: "no-store",
      });

      if (res.ok) {
        const remote = (await res.json()) as {
          status_code?: string;
          order_id?: string;
          transaction_status?: string;
          fraud_status?: string;
        };
        if (
          remote.order_id === orderId &&
          remote.status_code !== "404" &&
          typeof remote.transaction_status === "string"
        ) {
          return {
            valid: true,
            paymentRef: orderId,
            nextStatus: mapMidtransStatus(
              remote.transaction_status,
              String(remote.fraud_status ?? "accept"),
            ),
          };
        }
      }
    } catch {
      // Fall through to invalid result if remote status check fails.
    }
  }

  return { valid: false, paymentRef: "", nextStatus: "pending" };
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

  const hmacValid = hmacHeader
    ? safeCompareHexOrString(hmacHeader.toLowerCase(), expectedHmac)
    : false;
  const tokenValid = callbackToken
    ? safeCompareHexOrString(callbackToken, webhookSecret)
    : false;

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

    const isMidtrans =
      typeof payload.signature_key === "string" && typeof payload.order_id === "string";
    const result = isMidtrans
      ? await verifyMidtransNotification(payload)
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

    // Midtrans requires HTTP 200 OK for verified notifications (including Midtrans dashboard
    // "Test Notification" pings or diagnostic orders not stored in Supabase) so it stops retrying.
    if (!settled) {
      return NextResponse.json(
        {
          ok: true,
          paymentRef: result.paymentRef,
          ignored: "transaction_not_found",
        },
        { status: 200 },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        paymentRef: settled.transaction.payment_ref,
        status: settled.transaction.status,
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      { error: "Payload webhook pembayaran tidak dapat diproses." },
      { status: 400 },
    );
  }
}
