import { NextResponse } from "next/server";
import { listCatalogAssets } from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function GET() {
  try {
    const assets = await listCatalogAssets(false);
    return NextResponse.json({ assets });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat aset.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
