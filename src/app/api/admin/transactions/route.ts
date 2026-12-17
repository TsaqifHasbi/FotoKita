import { NextResponse } from "next/server";
import { listTransactionsForAdmin } from "@/lib/saas/paymentStore";
import { getServerViewer } from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function GET() {
  const viewer = await getServerViewer();
  if (!viewer.user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }
  if (!viewer.isAdmin) {
    return NextResponse.json({ error: "Akses khusus administrator." }, { status: 403 });
  }

  try {
    const transactions = await listTransactionsForAdmin();
    return NextResponse.json({ transactions });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat daftar transaksi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
