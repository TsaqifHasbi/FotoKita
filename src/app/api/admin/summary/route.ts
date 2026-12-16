import { NextResponse } from "next/server";
import { getAdminMetricsSummary, getServerViewer } from "@/lib/saas/repository";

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
    const summary = await getAdminMetricsSummary();
    return NextResponse.json({ summary });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat metrik admin.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
