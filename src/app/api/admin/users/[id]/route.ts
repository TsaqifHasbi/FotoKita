import { NextResponse } from "next/server";
import { adminDeleteUser, adminSetUserRole, getServerViewer } from "@/lib/saas/repository";
import type { UserRole } from "@/types/saas";

export const runtime = "nodejs";

const VALID_ROLES = new Set<UserRole>(["free", "pro", "admin"]);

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
    const nextRole = body.role;
    if (!VALID_ROLES.has(nextRole as UserRole)) {
      return NextResponse.json({ error: "Role tidak valid." }, { status: 400 });
    }

    const updated = await adminSetUserRole(id, nextRole as UserRole);
    if (!updated) {
      return NextResponse.json({ error: "User tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ user: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memperbarui role user.";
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
    if (id === viewer.user.id) {
      return NextResponse.json(
        { error: "Tidak dapat menghapus akun Anda sendiri yang sedang aktif." },
        { status: 400 },
      );
    }

    const deleted = await adminDeleteUser(id);
    if (!deleted) {
      return NextResponse.json({ error: "Akun pengguna tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menghapus akun pengguna.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
