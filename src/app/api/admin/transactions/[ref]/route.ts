import { NextResponse } from "next/server";
import {
  getServerViewer,
  settleTransactionAndActivatePro,
} from "@/lib/saas/repository";
import type { TransactionStatus } from "@/types/saas";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ ref: string }> },
) {
  const viewer = await getServerViewer();
  if (!viewer.user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }
  if (!viewer.isAdmin) {
    return NextResponse.json({ error: "Akses khusus administrator." }, { status: 403 });
  }

  try {
    const { ref } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;
    const nextStatus = body.status as TransactionStatus;
    if (nextStatus !== "paid" && nextStatus !== "failed") {
      return NextResponse.json({ error: "Status transaksi tidak valid." }, { status: 400 });
    }

    const result = await settleTransactionAndActivatePro(ref, nextStatus);
    if (!result) {
      return NextResponse.json({ error: "Transaksi tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ transaction: result.transaction });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memproses status transaksi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
