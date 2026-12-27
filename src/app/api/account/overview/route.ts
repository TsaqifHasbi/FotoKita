import { NextResponse } from "next/server";
import { deleteLdrDraftByCreator, listLdrDraftsByCreator } from "@/lib/ldr/repository";
import { isValidShareToken } from "@/lib/ldr/serverCrypto";
import { listTransactionsForUser } from "@/lib/saas/paymentStore";
import { getServerViewer } from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function GET() {
  const viewer = await getServerViewer();
  if (!viewer.user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  try {
    const [drafts, transactions] = await Promise.all([
      listLdrDraftsByCreator(viewer.user.id),
      listTransactionsForUser(viewer.user.id),
    ]);

    return NextResponse.json({
      viewer,
      drafts,
      transactions,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat data akun.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const viewer = await getServerViewer();
  if (!viewer.user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token") ?? "";
  if (!isValidShareToken(token)) {
    return NextResponse.json({ error: "Token draft tidak valid." }, { status: 400 });
  }

  try {
    const removed = await deleteLdrDraftByCreator(
      token,
      viewer.user.id,
      viewer.isAdmin,
    );
    if (!removed) {
      return NextResponse.json(
        { error: "Draft tidak ditemukan atau bukan milik akun ini." },
        { status: 404 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menghapus draft LDR.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
