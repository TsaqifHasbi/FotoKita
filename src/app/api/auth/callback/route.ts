import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createSupabaseRouteClient, isSupabaseAuthConfigured } from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const rawNext = url.searchParams.get("next") || "/";
  const safeNext = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  if (isSupabaseAuthConfigured()) {
    const supabase = await createSupabaseRouteClient();

    if (tokenHash && type) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
      if (error) {
        return NextResponse.redirect(
          new URL("/login?oauth_notice=confirm_failed", request.url),
        );
      }
      if (type === "signup" && rawNext === "/") {
        return NextResponse.redirect(new URL("/login?confirmed=1", request.url));
      }
      return NextResponse.redirect(new URL(safeNext, request.url));
    }

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        const notice = safeNext.includes("confirmed=1") ? "confirm_failed" : "failed";
        return NextResponse.redirect(
          new URL(`/login?oauth_notice=${notice}`, request.url),
        );
      }
    }
  }

  return NextResponse.redirect(new URL(safeNext, request.url));
}
