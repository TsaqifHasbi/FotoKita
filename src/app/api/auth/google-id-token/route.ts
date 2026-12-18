import { NextResponse } from "next/server";
import {
  createSupabaseRouteClient,
  getServerViewer,
  isSupabaseAuthConfigured,
} from "@/lib/saas/repository";

export const runtime = "nodejs";

// Google Identity Services hands the browser a signed ID token directly on our own origin,
// so the consent popup names foto-kita-photobooth.vercel.app instead of the Supabase callback domain.
export async function POST(request: Request) {
  if (!isSupabaseAuthConfigured()) {
    return NextResponse.json(
      { error: "Login Google belum aktif di server ini." },
      { status: 503 },
    );
  }

  let credential = "";
  let nonce = "";
  try {
    const body = (await request.json()) as Record<string, unknown>;
    credential = typeof body.credential === "string" ? body.credential : "";
    nonce = typeof body.nonce === "string" ? body.nonce : "";
  } catch {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  if (!credential || !nonce) {
    return NextResponse.json({ error: "Token Google tidak lengkap." }, { status: 400 });
  }

  const supabase = await createSupabaseRouteClient();
  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: "google",
    token: credential,
    nonce,
  });

  if (error || !data.session) {
    return NextResponse.json(
      { error: "Gagal masuk dengan Google. Coba lagi beberapa saat." },
      { status: 401 },
    );
  }

  const viewer = await getServerViewer();
  return NextResponse.json({ viewer, email: data.user?.email ?? "" });
}
