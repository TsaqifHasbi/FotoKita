import { NextResponse } from "next/server";
import { listPaymentMethods } from "@/lib/saas/paymentStore";
import { isPlanId, SUBSCRIPTION_PLANS } from "@/lib/saas/plans";
import { createPendingTransaction, getServerViewer } from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const viewer = await getServerViewer();
  if (!viewer.user) {
    return NextResponse.json(
      { error: "Silakan masuk ke akun terlebih dahulu sebelum berlangganan." },
      { status: 401 },
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const planId = body.planId;
    if (!isPlanId(planId)) {
      return NextResponse.json({ error: "Pilihan paket tidak valid." }, { status: 400 });
    }

    const plan = SUBSCRIPTION_PLANS[planId];
    const [tx, paymentMethods] = await Promise.all([
      createPendingTransaction(viewer.user.id, planId),
      listPaymentMethods(false).catch(() => []),
    ]);

    const midtransServerKey = process.env.MIDTRANS_SERVER_KEY;
    if (midtransServerKey) {
      const isProd = process.env.MIDTRANS_IS_PRODUCTION === "true";
      const snapEndpoint = isProd
        ? "https://app.midtrans.com/snap/v1/transactions"
        : "https://app.sandbox.midtrans.com/snap/v1/transactions";
      const authHeader = Buffer.from(`${midtransServerKey}:`).toString("base64");

      const snapRes = await fetch(snapEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Basic ${authHeader}`,
        },
        body: JSON.stringify({
          transaction_details: {
            order_id: tx.payment_ref,
            gross_amount: plan.amountIdr,
          },
          item_details: [
            {
              id: plan.id,
              price: plan.amountIdr,
              quantity: 1,
              name: plan.name,
            },
          ],
          customer_details: {
            email: viewer.user.email,
            first_name: viewer.user.fullName || "FotoKita User",
          },
        }),
      });

      const snapJson = (await snapRes.json()) as {
        token?: string;
        redirect_url?: string;
        error_messages?: string[];
      };
      if (!snapRes.ok || !snapJson.redirect_url) {
        throw new Error(
          snapJson.error_messages?.join(", ") || "Gagal menghubungi gateway Midtrans.",
        );
      }

      return NextResponse.json({
        transaction: tx,
        gateway: "midtrans",
        redirectUrl: snapJson.redirect_url,
        snapToken: snapJson.token ?? null,
        paymentMethods,
        allowDevMock: process.env.NODE_ENV === "development",
      });
    }

    const mayarApiKey = process.env.MAYAR_API_KEY;
    if (mayarApiKey) {
      const origin = new URL(request.url).origin;
      const mayarRes = await fetch("https://api.mayar.id/hl/v1/payment/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${mayarApiKey}`,
        },
        body: JSON.stringify({
          name: viewer.user.fullName || viewer.user.email,
          email: viewer.user.email,
          amount: plan.amountIdr,
          description: `${plan.name} (${tx.payment_ref})`,
          redirectUrl: `${origin}/pricing?paid_ref=${encodeURIComponent(tx.payment_ref)}`,
          extraData: { payment_ref: tx.payment_ref },
        }),
      });

      const mayarJson = (await mayarRes.json()) as {
        data?: { link?: string };
        messages?: string;
      };
      if (!mayarRes.ok || !mayarJson.data?.link) {
        throw new Error(mayarJson.messages || "Gagal membuat link pembayaran Mayar.");
      }

      return NextResponse.json({
        transaction: tx,
        gateway: "mayar",
        redirectUrl: mayarJson.data.link,
        snapToken: null,
        paymentMethods,
        allowDevMock: process.env.NODE_ENV === "development",
      });
    }

    return NextResponse.json({
      transaction: tx,
      gateway: "sandbox",
      redirectUrl: null,
      snapToken: null,
      paymentMethods,
      allowDevMock: process.env.NODE_ENV === "development",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memulai checkout.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
