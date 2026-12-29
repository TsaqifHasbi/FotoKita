import { NextResponse } from "next/server";
import {
  deleteScheduledPromoEvent,
  updateScheduledPromoEvent,
} from "@/lib/saas/promoStore";
import { getServerViewer } from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const viewer = await getServerViewer();
  if (!viewer.user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }
  if (!viewer.isAdmin) {
    return NextResponse.json({ error: "Akses khusus administrator." }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;
    const updated = await updateScheduledPromoEvent(id, {
      isActive: typeof body.isActive === "boolean" ? body.isActive : undefined,
      repeatYearly: typeof body.repeatYearly === "boolean" ? body.repeatYearly : undefined,
      name: typeof body.name === "string" ? body.name : undefined,
      badgeText: typeof body.badgeText === "string" ? body.badgeText : undefined,
    });
    if (!updated) {
      return NextResponse.json({ error: "Jadwal promo tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ event: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memperbarui jadwal promo.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const viewer = await getServerViewer();
  if (!viewer.user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }
  if (!viewer.isAdmin) {
    return NextResponse.json({ error: "Akses khusus administrator." }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const removed = await deleteScheduledPromoEvent(id);
    if (!removed) {
      return NextResponse.json({ error: "Jadwal promo tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menghapus jadwal promo.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
