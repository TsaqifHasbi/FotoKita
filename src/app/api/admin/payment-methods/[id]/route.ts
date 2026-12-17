import { NextResponse } from "next/server";
import { deletePaymentMethod, updatePaymentMethod } from "@/lib/saas/paymentStore";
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
    const patch: { isActive?: boolean } = {};
    if (typeof body.isActive === "boolean") {
      patch.isActive = body.isActive;
    }

    const updated = await updatePaymentMethod(id, patch);
    if (!updated) {
      return NextResponse.json({ error: "Opsi pembayaran tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ method: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memperbarui opsi pembayaran.";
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
    const removed = await deletePaymentMethod(id);
    if (!removed) {
      return NextResponse.json({ error: "Opsi pembayaran tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menghapus opsi pembayaran.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
