import { NextResponse } from "next/server";
import {
  deleteCatalogAsset,
  getServerViewer,
  updateCatalogAsset,
} from "@/lib/saas/repository";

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
    const patch: {
      name?: string;
      category?: string;
      is_premium?: boolean;
      is_active?: boolean;
    } = {};

    if (typeof body.name === "string" && body.name.trim()) {
      patch.name = body.name.trim().slice(0, 80);
    }
    if (typeof body.category === "string" && body.category.trim()) {
      patch.category = body.category.trim().slice(0, 40);
    }
    if (typeof body.isPremium === "boolean") {
      patch.is_premium = body.isPremium;
    }
    if (typeof body.isActive === "boolean") {
      patch.is_active = body.isActive;
    }

    const updated = await updateCatalogAsset(id, patch);
    if (!updated) {
      return NextResponse.json({ error: "Aset tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ asset: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memperbarui aset.";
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

  const { id } = await context.params;
  const deleted = await deleteCatalogAsset(id);
  if (!deleted) {
    return NextResponse.json({ error: "Aset tidak ditemukan." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
