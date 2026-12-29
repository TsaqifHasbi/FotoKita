import { NextResponse } from "next/server";
import {
  createScheduledPromoEvent,
  readPromoSettings,
  updateFirstPurchasePromo,
} from "@/lib/saas/promoStore";
import { getServerViewer } from "@/lib/saas/repository";
import type { DiscountKind, PlanId } from "@/types/saas";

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
    const promoSettings = await readPromoSettings();
    return NextResponse.json({ promoSettings });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat pengaturan promo.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const viewer = await getServerViewer();
  if (!viewer.user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }
  if (!viewer.isAdmin) {
    return NextResponse.json({ error: "Akses khusus administrator." }, { status: 403 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const discountKind: DiscountKind = body.discountKind === "fixed" ? "fixed" : "percent";
    const appliesTo: "all" | PlanId =
      body.appliesTo === "pro_weekly" || body.appliesTo === "pro_monthly"
        ? body.appliesTo
        : "all";

    const firstPurchase = await updateFirstPurchasePromo({
      enabled: Boolean(body.enabled),
      label: typeof body.label === "string" ? body.label : undefined,
      discountKind,
      discountValue: Number(body.discountValue) || 0,
      appliesTo,
    });

    return NextResponse.json({ firstPurchase });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menyimpan promo pembelian pertama.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function POST(request: Request) {
  const viewer = await getServerViewer();
  if (!viewer.user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }
  if (!viewer.isAdmin) {
    return NextResponse.json({ error: "Akses khusus administrator." }, { status: 403 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) {
      return NextResponse.json({ error: "Nama promo / peristiwa wajib diisi." }, { status: 400 });
    }

    const discountKind: DiscountKind = body.discountKind === "fixed" ? "fixed" : "percent";
    const discountValue = Number(body.discountValue) || 0;
    if (discountValue <= 0) {
      return NextResponse.json({ error: "Nilai diskon harus lebih besar dari 0." }, { status: 400 });
    }

    const appliesTo: "all" | PlanId =
      body.appliesTo === "pro_weekly" || body.appliesTo === "pro_monthly"
        ? body.appliesTo
        : "all";

    const event = await createScheduledPromoEvent({
      name,
      badgeText: typeof body.badgeText === "string" ? body.badgeText : name,
      discountKind,
      discountValue,
      appliesTo,
      startDate: String(body.startDate ?? ""),
      endDate: String(body.endDate ?? ""),
      repeatYearly: Boolean(body.repeatYearly),
      isActive: body.isActive !== false,
    });

    return NextResponse.json({ event }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menambahkan jadwal promo.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
