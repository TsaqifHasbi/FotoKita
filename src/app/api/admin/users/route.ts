import { NextResponse } from "next/server";
import { getServerViewer, listProfilesForAdmin } from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const viewer = await getServerViewer();
  if (!viewer.user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }
  if (!viewer.isAdmin) {
    return NextResponse.json({ error: "Akses khusus administrator." }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") ?? "";
    const users = await listProfilesForAdmin(q);
    return NextResponse.json({ users });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat daftar user.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
