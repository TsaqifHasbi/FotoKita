import { NextResponse } from "next/server";
import { listPaymentMethods, recordUserPaymentConfirmation } from "@/lib/saas/paymentStore";
import { getServerViewer, getTransactionByRef } from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const viewer = await getServerViewer();
  if (!viewer.user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const paymentRef = typeof body.paymentRef === "string" ? body.paymentRef.trim() : "";
    const methodId = typeof body.methodId === "string" ? body.methodId.trim() : null;
    const senderName = typeof body.senderName === "string" ? body.senderName.trim() : null;

    if (!paymentRef) {
      return NextResponse.json({ error: "Kode referensi transaksi wajib diisi." }, { status: 400 });
    }

    const tx = await getTransactionByRef(paymentRef);
    if (!tx || tx.user_id !== viewer.user.id) {
      return NextResponse.json({ error: "Transaksi tidak ditemukan untuk akun ini." }, { status: 404 });
    }

    const methods = await listPaymentMethods(true);
    const chosen = methodId ? methods.find((m) => m.id === methodId) : null;
    const methodLabel = chosen
      ? `${chosen.kind === "qris" ? "QRIS" : "Bank"} - ${chosen.name}`
      : typeof body.methodLabel === "string"
        ? body.methodLabel.trim().slice(0, 80)
        : null;

    const meta = await recordUserPaymentConfirmation({
      paymentRef,
      methodId: chosen?.id ?? methodId,
      methodLabel,
      senderName,
    });

    return NextResponse.json({ ok: true, confirmation: meta });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal mencatat konfirmasi pembayaran.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
