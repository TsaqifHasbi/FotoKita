import { NextResponse } from "next/server";
import { listPaymentMethods, recordTransactionPricingMeta } from "@/lib/saas/paymentStore";
import { isPlanId, SUBSCRIPTION_PLANS } from "@/lib/saas/plans";
import { resolvePricingQuotesForUser } from "@/lib/saas/promoStore";
import { createPendingTransaction, getServerViewer } from "@/lib/saas/repository";

export const runtime = "nodejs";

interface MidtransCoreAction {
  name?: string;
  method?: string;
  url?: string;
}

interface MidtransCoreQrisResponse {
  status_code?: string;
  status_message?: string;
  transaction_status?: string;
  qr_string?: string;
  expiry_time?: string;
  actions?: MidtransCoreAction[];
}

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

    // Server-authoritative pricing + promo resolution (first-purchase & recurring annual date events)
    const plan = SUBSCRIPTION_PLANS[planId];
    const quotes = await resolvePricingQuotesForUser(viewer.user.id);
    const quote = quotes.plans[planId];
    const chargeAmount = quote.finalAmount;

    const [tx, paymentMethods] = await Promise.all([
      createPendingTransaction(viewer.user.id, planId, chargeAmount),
      listPaymentMethods(false).catch(() => []),
    ]);

    if (quote.discountAmount > 0 || quote.appliedPromoLabel) {
      await recordTransactionPricingMeta({
        paymentRef: tx.payment_ref,
        baseAmount: quote.baseAmount,
        discountAmount: quote.discountAmount,
        promoLabel: quote.appliedPromoLabel,
      }).catch(() => undefined);
    }

    const itemName = quote.appliedPromoLabel
      ? `${plan.name} (${quote.appliedPromoLabel})`.slice(0, 50)
      : plan.name;

    const midtransServerKey = process.env.MIDTRANS_SERVER_KEY?.trim();
    if (midtransServerKey) {
      const isProd = process.env.MIDTRANS_IS_PRODUCTION === "true";
      const authHeader = Buffer.from(`${midtransServerKey}:`).toString("base64");
      const modePref = process.env.MIDTRANS_CHECKOUT_MODE?.trim().toLowerCase() || "core_qris";

      // 1. Preferred: Midtrans Core API QRIS (/v2/charge) so QRIS renders inline inside FotoKita's modal
      if (modePref !== "snap") {
        const coreEndpoint = isProd
          ? "https://api.midtrans.com/v2/charge"
          : "https://api.sandbox.midtrans.com/v2/charge";

        const coreRes = await fetch(coreEndpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            Authorization: `Basic ${authHeader}`,
          },
          body: JSON.stringify({
            payment_type: "qris",
            transaction_details: {
              order_id: tx.payment_ref,
              gross_amount: chargeAmount,
            },
            item_details: [
              {
                id: plan.id,
                price: chargeAmount,
                quantity: 1,
                name: itemName,
              },
            ],
            customer_details: {
              email: viewer.user.email,
              first_name: viewer.user.fullName || "FotoKita User",
            },
            qris: {
              acquirer: "gopay",
            },
          }),
        });

        const coreJson = (await coreRes.json()) as MidtransCoreQrisResponse;
        const qrActionUrl =
          coreJson.actions?.find((a) => a.name === "generate-qr-code")?.url ??
          coreJson.actions?.[0]?.url ??
          null;

        if (
          coreRes.ok &&
          (coreJson.status_code === "201" || coreJson.status_code === "200") &&
          (coreJson.qr_string || qrActionUrl)
        ) {
          return NextResponse.json({
            transaction: tx,
            gateway: "midtrans_qris",
            redirectUrl: null,
            snapToken: null,
            autoQris: {
              qrString: coreJson.qr_string ?? null,
              qrImageUrl: qrActionUrl,
              expiresAt: coreJson.expiry_time ?? null,
              isSandbox: !isProd,
            },
            appliedPromo: quote.discountAmount > 0 ? quote : null,
            paymentMethods,
            allowDevMock: process.env.NODE_ENV === "development",
          });
        }

        // In default core_qris mode, never bounce the user to an empty external Midtrans Snap page
        // while the merchant's Production QRIS channel is still awaiting Midtrans KYC approval (402).
        return NextResponse.json({
          transaction: tx,
          gateway: "midtrans_pending_channel",
          redirectUrl: null,
          snapToken: null,
          autoQris: null,
          channelNotice:
            coreJson.status_code === "402"
              ? "Metode QRIS otomatis sedang dalam proses aktivasi oleh Midtrans."
              : coreJson.status_message || null,
          appliedPromo: quote.discountAmount > 0 ? quote : null,
          paymentMethods,
          allowDevMock: process.env.NODE_ENV === "development",
        });
      }

      // 2. Explicit opt-in only (MIDTRANS_CHECKOUT_MODE=snap): Midtrans Snap hosted page
      const snapEndpoint = isProd
        ? "https://app.midtrans.com/snap/v1/transactions"
        : "https://app.sandbox.midtrans.com/snap/v1/transactions";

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
            gross_amount: chargeAmount,
          },
          item_details: [
            {
              id: plan.id,
              price: chargeAmount,
              quantity: 1,
              name: itemName,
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
        autoQris: null,
        appliedPromo: quote.discountAmount > 0 ? quote : null,
        paymentMethods,
        allowDevMock: process.env.NODE_ENV === "development",
      });
    }

    const mayarApiKey = process.env.MAYAR_API_KEY?.trim();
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
          amount: chargeAmount,
          description: `${itemName} (${tx.payment_ref})`,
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
        autoQris: null,
        paymentMethods,
        allowDevMock: process.env.NODE_ENV === "development",
      });
    }

    return NextResponse.json({
      transaction: tx,
      gateway: "sandbox",
      redirectUrl: null,
      snapToken: null,
      autoQris: null,
      appliedPromo: quote.discountAmount > 0 ? quote : null,
      paymentMethods,
      allowDevMock: process.env.NODE_ENV === "development",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memulai checkout.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
