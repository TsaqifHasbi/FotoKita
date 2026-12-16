import { NextResponse } from "next/server";
import { readLocalPublicAssetFile } from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ filename: string }> },
) {
  const { filename } = await context.params;
  const obj = await readLocalPublicAssetFile(filename);
  if (!obj) {
    return NextResponse.json({ error: "Aset tidak ditemukan." }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(obj.bytes), {
    status: 200,
    headers: {
      "Content-Type": obj.mimeType,
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
