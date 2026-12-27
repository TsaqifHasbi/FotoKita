import { NextResponse } from "next/server";
import {
  createSupabaseRouteClient,
  getServerViewer,
  isSupabaseAuthConfigured,
  updateLocalAccountPassword,
} from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const password = typeof body.password === "string" ? body.password : "";

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Kata sandi baru minimal terdiri dari 6 karakter." },
        { status: 400 },
      );
    }

    if (isSupabaseAuthConfigured()) {
      const supabase = await createSupabaseRouteClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        return NextResponse.json(
          {
            error:
              "Sesi pemulihan tidak ditemukan atau sudah kedaluwarsa. Silakan minta tautan reset baru dari halaman Masuk.",
          },
          { status: 401 },
        );
      }

      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ ok: true });
    }

    const viewer = await getServerViewer();
    if (!viewer.user) {
      return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
    }
    const updated = await updateLocalAccountPassword(viewer.user.id, password);
    if (!updated) {
      return NextResponse.json({ error: "Akun tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memperbarui kata sandi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
