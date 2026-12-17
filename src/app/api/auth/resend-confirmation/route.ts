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
      return NextResponse.json({
        ok: true,
        message: "Mode lokal aktif, akun dapat langsung masuk tanpa konfirmasi email.",
      });
    }

    const supabase = await createSupabaseRouteClient();
    const callbackUrl = new URL("/api/auth/callback?next=/login%3Fconfirmed%3D1", request.url).toString();
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: {
        emailRedirectTo: callbackUrl,
      },
    });

    if (error) {
      const msg = error.message.toLowerCase();
      if (error.status === 429 || msg.includes("rate limit") || msg.includes("security purposes") || msg.includes("seconds")) {
        return NextResponse.json(
          {
            error:
              "Kuota pengiriman email konfirmasi sedang limit (maksimal 2 email per jam). Coba kirim ulang lagi sekitar 1 jam lagi atau langsung masuk menggunakan Google.",
          },
          { status: 429 },
        );
      }
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      message: "Email konfirmasi baru telah dikirim. Periksa kotak masuk atau folder Spam Gmail Anda.",
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal mengirim ulang email konfirmasi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
