import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createSupabaseRouteClient, isSupabaseAuthConfigured } from "@/lib/saas/repository";

export const runtime = "nodejs";

function appendEmailParam(pathWithQuery: string, email: string | null | undefined, requestUrl: string): URL {
  const target = new URL(pathWithQuery, requestUrl);
  if (email && !target.searchParams.get("email")) {
    target.searchParams.set("email", email);
  }
  return target;
}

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
      const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
      if (error) {
        const failNotice = type === "recovery" ? "recovery_failed" : "confirm_failed";
        return NextResponse.redirect(
          new URL(`/login?oauth_notice=${failNotice}`, request.url),
        );
      }
      const nextTarget =
        type === "recovery" && rawNext === "/"
          ? "/reset-password"
          : type === "signup" && rawNext === "/"
            ? "/login?confirmed=1"
            : safeNext;
      return NextResponse.redirect(appendEmailParam(nextTarget, data.user?.email, request.url));
    }

    if (code) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        const notice = safeNext.includes("confirmed=1") ? "confirm_failed" : "failed";
        return NextResponse.redirect(
          new URL(`/login?oauth_notice=${notice}`, request.url),
        );
      }
      if (safeNext.includes("confirmed=1")) {
        return NextResponse.redirect(appendEmailParam(safeNext, data.user?.email, request.url));
      }
    }
  }

  return NextResponse.redirect(new URL(safeNext, request.url));
}
