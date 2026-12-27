import { NextResponse } from "next/server";
import { createSupabaseRouteClient, isSupabaseAuthConfigured } from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const email = typeof body.email === "string" ? body.email.trim() : "";

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Masukkan alamat email yang valid terlebih dahulu." },
        { status: 400 },
      );
    }

    if (!isSupabaseAuthConfigured()) {
      return NextResponse.json(
        {
          error:
            "Reset kata sandi lewat email memerlukan koneksi Supabase Auth. Di mode lokal tanpa Supabase, buat akun baru atau hubungi admin.",
        },
        { status: 400 },
      );
    }

    const supabase = await createSupabaseRouteClient();
    const callbackUrl = new URL(
      "/api/auth/callback?next=/reset-password",
      request.url,
    ).toString();

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: callbackUrl,
    });

    if (error) {
      const msg = error.message.toLowerCase();
      if (
        error.status === 429 ||
        msg.includes("rate limit") ||
        msg.includes("security purposes") ||
        msg.includes("seconds")
      ) {
        return NextResponse.json(
          {
            error:
              "Kuota pengiriman email reset sedang limit. Coba lagi beberapa saat atau masuk dengan Google.",
          },
          { status: 429 },
        );
      }
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      message:
        "Jika email terdaftar, tautan atur ulang kata sandi telah dikirim ke kotak masuk Anda.",
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal mengirim tautan reset kata sandi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
