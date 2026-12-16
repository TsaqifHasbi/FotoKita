import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { getServerViewer } from "@/lib/saas/repository";

export const runtime = "nodejs";

const DEMO_FILES = ["demo-1.jpg", "demo-2.jpg", "demo-3.jpg", "demo-4.jpg"] as const;

export async function GET(
  _req: Request,
  context: { params: Promise<{ index: string }> },
) {
  const viewer = await getServerViewer();
  if (!viewer.user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }
  if (!viewer.isAdmin) {
    return NextResponse.json({ error: "Akses khusus administrator." }, { status: 403 });
  }

  const { index } = await context.params;
  if (!/^[0-3]$/.test(index)) {
    return NextResponse.json({ error: "Indeks foto demo tidak valid." }, { status: 400 });
  }

  const filename = DEMO_FILES[Number(index)];
  const filePath = path.join(process.cwd(), "src", "assets", "admin-demo", filename);

  try {
    const buffer = await fs.readFile(filePath);
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "Foto demo tidak ditemukan." }, { status: 404 });
  }
}
