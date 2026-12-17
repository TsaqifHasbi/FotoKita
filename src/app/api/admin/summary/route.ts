import { NextResponse } from "next/server";
import { getFrameUsageAnalytics } from "@/lib/saas/frameAnalytics";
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
    const [summary, frameAnalytics] = await Promise.all([
      getAdminMetricsSummary(),
      getFrameUsageAnalytics(),
    ]);
    return NextResponse.json({ summary, frameAnalytics });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat metrik admin.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
