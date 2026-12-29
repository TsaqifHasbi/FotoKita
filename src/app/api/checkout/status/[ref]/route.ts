import { NextResponse } from "next/server";
import { computeEffectiveEntitlements } from "@/lib/saas/plans";
import {
  getProfileById,
  getServerViewer,
  getTransactionByRef,
  settleTransactionAndActivatePro,
} from "@/lib/saas/repository";
import type { TransactionStatus } from "@/types/saas";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ ref: string }> },
) {
  const viewer = await getServerViewer();
  if (!viewer.user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  const { ref } = await context.params;
  const paymentRef = ref.trim();
  if (!paymentRef) {
    return NextResponse.json({ error: "Referensi transaksi tidak valid." }, { status: 400 });
  }

  let tx = await getTransactionByRef(paymentRef);
  if (!tx || (tx.user_id !== viewer.user.id && !viewer.isAdmin)) {
    return NextResponse.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
  }

  // Active Midtrans verification: even when testing locally without ngrok (or if webhook delivery is delayed),
  // querying Midtrans /v2/{order_id}/status securely settles paid QRIS orders in real time.
  const midtransServerKey = process.env.MIDTRANS_SERVER_KEY?.trim();
  if (tx.status === "pending" && midtransServerKey) {
    try {
      const isProd = process.env.MIDTRANS_IS_PRODUCTION === "true";
      const statusUrl = isProd
        ? `https://api.midtrans.com/v2/${encodeURIComponent(paymentRef)}/status`
        : `https://api.sandbox.midtrans.com/v2/${encodeURIComponent(paymentRef)}/status`;
      const authHeader = Buffer.from(`${midtransServerKey}:`).toString("base64");

      const statusRes = await fetch(statusUrl, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Basic ${authHeader}`,
        },
        cache: "no-store",
      });

      if (statusRes.ok) {
        const statusJson = (await statusRes.json()) as {
          transaction_status?: string;
          fraud_status?: string;
        };
        const remoteStatus = String(statusJson.transaction_status ?? "");
        const fraudStatus = String(statusJson.fraud_status ?? "accept");

        let mapped: TransactionStatus = "pending";
        if (
          remoteStatus === "settlement" ||
          (remoteStatus === "capture" && fraudStatus === "accept")
        ) {
          mapped = "paid";
        } else if (
          remoteStatus === "deny" ||
          remoteStatus === "cancel" ||
          remoteStatus === "expire"
        ) {
          mapped = "failed";
        }

        if (mapped !== "pending") {
          const settled = await settleTransactionAndActivatePro(paymentRef, mapped);
          if (settled) {
            tx = settled.transaction;
          }
        }
      }
    } catch {
      // Keep current DB status if Midtrans status check experiences transient network issues.
    }
  }

  const latestProfile = await getProfileById(tx.user_id);
  return NextResponse.json({
    transaction: tx,
    status: tx.status,
    viewer: computeEffectiveEntitlements(latestProfile),
  });
}
