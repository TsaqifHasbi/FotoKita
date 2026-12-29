import { NextResponse } from "next/server";
import { resolvePricingQuotesForUser } from "@/lib/saas/promoStore";
import { getServerViewer } from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function GET() {
  try {
    const viewer = await getServerViewer();
    const quotes = await resolvePricingQuotesForUser(viewer.user?.id ?? null);
    return NextResponse.json(quotes);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat informasi promo.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
