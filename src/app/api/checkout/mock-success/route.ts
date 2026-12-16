import { NextResponse } from "next/server";
import { computeEffectiveEntitlements } from "@/lib/saas/plans";
import {
  getServerViewer,
  getTransactionByRef,
  settleTransactionAndActivatePro,
} from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json(
      { error: "Mock Payment Success hanya aktif saat NODE_ENV === 'development'." },
      { status: 403 },
    );
  }

  const viewer = await getServerViewer();
  if (!viewer.user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const paymentRef = typeof body.paymentRef === "string" ? body.paymentRef.trim() : "";
    if (!paymentRef) {
      return NextResponse.json({ error: "paymentRef wajib dikirim." }, { status: 400 });
    }

    const tx = await getTransactionByRef(paymentRef);
    if (!tx) {
      return NextResponse.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
    }
    if (tx.user_id !== viewer.user.id && !viewer.isAdmin) {
      return NextResponse.json({ error: "Transaksi ini milik pengguna lain." }, { status: 403 });
    }

    const settled = await settleTransactionAndActivatePro(paymentRef, "paid");
    if (!settled) {
      return NextResponse.json({ error: "Gagal menyelesaikan simulasi pembayaran." }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      transaction: settled.transaction,
      viewer: computeEffectiveEntitlements(settled.profile),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memproses simulasi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
