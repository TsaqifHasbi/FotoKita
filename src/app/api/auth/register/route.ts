import { NextResponse } from "next/server";
import { computeEffectiveEntitlements } from "@/lib/saas/plans";
import {
  createSupabaseRouteClient,
  getServerViewer,
  isSupabaseAuthConfigured,
  LOCAL_SESSION_COOKIE,
  registerLocalAccount,
  signLocalSessionToken,
} from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const grantDevAdmin = Boolean(body.grantDevAdmin);

    if (!email || password.length < 6) {
      return NextResponse.json(
        { error: "Masukkan email valid dan kata sandi minimal 6 karakter." },
        { status: 400 },
      );
    }

    if (isSupabaseAuthConfigured()) {
      const supabase = await createSupabaseRouteClient();
      const callbackUrl = new URL(
        "/api/auth/callback?next=/login%3Fconfirmed%3D1",
        request.url,
      ).toString();
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: callbackUrl,
          data: { full_name: fullName || null },
        },
      });
      if (error) {
        const msg = error.message.toLowerCase();
        if (
          error.status === 429 ||
          msg.includes("rate limit") ||
          msg.includes("security purposes") ||
          msg.includes("too many")
        ) {
          return NextResponse.json(
            {
              error:
                "Kuota pengiriman email konfirmasi sedang mencapai batas (maksimal 2 email per jam). Silakan coba daftar lagi sekitar 1 jam lagi atau langsung masuk menggunakan tombol Lanjutkan dengan Google.",
            },
            { status: 429 },
          );
        }
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return NextResponse.json(
          { error: "Email tersebut sudah terdaftar. Silakan langsung masuk." },
          { status: 400 },
        );
      }
      const needsEmailConfirm = Boolean(data.user && !data.session);
      const viewer = await getServerViewer();
      return NextResponse.json(
        { viewer, needsEmailConfirm },
        { status: 201 },
      );
    }

    const profile = await registerLocalAccount({
      email,
      password,
      fullName,
      grantDevAdmin,
    });
    const viewer = computeEffectiveEntitlements(profile);
    const res = NextResponse.json({ viewer, needsEmailConfirm: false }, { status: 201 });
    res.cookies.set(LOCAL_SESSION_COOKIE, signLocalSessionToken(profile.id), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 86400,
    });
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal mendaftarkan akun.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
