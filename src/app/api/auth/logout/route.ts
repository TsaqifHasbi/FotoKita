import { NextResponse } from "next/server";
import {
  createSupabaseRouteClient,
  isSupabaseAuthConfigured,
  LOCAL_SESSION_COOKIE,
} from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function POST() {
  if (isSupabaseAuthConfigured()) {
    try {
      const supabase = await createSupabaseRouteClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore sign-out errors and clear cookies regardless.
    }
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(LOCAL_SESSION_COOKIE);
  return res;
}
