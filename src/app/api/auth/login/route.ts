import { NextResponse } from "next/server";
import { computeEffectiveEntitlements } from "@/lib/saas/plans";
import {
  authenticateLocalAccount,
  createSupabaseRouteClient,
  getServerViewer,
  isSupabaseAuthConfigured,
  LOCAL_SESSION_COOKIE,
  signLocalSessionToken,
} from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Masukkan alamat email dan kata sandi." },
        { status: 400 },
      );
    }

    if (isSupabaseAuthConfigured()) {
      const supabase = await createSupabaseRouteClient();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        const msg = error.message.toLowerCase();
        if (error.code === "email_not_confirmed" || msg.includes("email not confirmed")) {
          return NextResponse.json(
            {
              error:
                "Email Anda belum dikonfirmasi. Buka kotak masuk / folder Spam email Anda lalu klik tautan verifikasi terlebih dahulu.",
              code: "email_not_confirmed",
            },
            { status: 403 },
          );
        }
        if (error.status === 429 || msg.includes("rate limit") || msg.includes("too many")) {
          return NextResponse.json(
            {
              error:
                "Percobaan masuk sedang terkena limit sementara. Coba lagi beberapa saat atau gunakan Lanjutkan dengan Google.",
            },
            { status: 429 },
          );
        }
        return NextResponse.json(
          { error: "Email atau kata sandi tidak sesuai." },
          { status: 401 },
        );
      }
      const viewer = await getServerViewer();
      return NextResponse.json({ viewer });
    }

    const profile = await authenticateLocalAccount(email, password);
    const viewer = computeEffectiveEntitlements(profile);
    const res = NextResponse.json({ viewer });
    res.cookies.set(LOCAL_SESSION_COOKIE, signLocalSessionToken(profile.id), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 86400,
    });
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal masuk ke akun.";
    return NextResponse.json({ error: message }, { status: 401 });
  }
}
