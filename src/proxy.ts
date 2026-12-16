import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import {
  getProfileById,
  getSupabaseServiceAdmin,
  isConfiguredAdminEmail,
  isSupabaseAuthConfigured,
  LOCAL_SESSION_COOKIE,
  verifyLocalSessionToken,
} from "@/lib/saas/repository";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const pathname = request.nextUrl.pathname;
  const isAdminRoute = pathname.startsWith("/admin");

  if (isSupabaseAuthConfigured()) {
    const hasSbCookie = request.cookies
      .getAll()
      .some((c) => c.name.startsWith("sb-"));

    if (!isAdminRoute && !hasSbCookie) {
      return response;
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const anon = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)!;

    const supabase = createServerClient(url, anon, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!isAdminRoute) {
      return response;
    }

    if (!user) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }

    const sbAdmin = getSupabaseServiceAdmin();
    const roleClient = sbAdmin ?? supabase;
    const { data: profile } = await roleClient
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    let effectiveRole = profile?.role ?? null;
    if (
      effectiveRole !== "admin" &&
      sbAdmin &&
      isConfiguredAdminEmail(user.email ?? "")
    ) {
      await sbAdmin
        .from("profiles")
        .update({ role: "admin" })
        .eq("id", user.id);
      effectiveRole = "admin";
    }

    if (effectiveRole !== "admin") {
      const deniedUrl = new URL("/pricing", request.url);
      deniedUrl.searchParams.set("denied", "admin");
      return NextResponse.redirect(deniedUrl);
    }

    return response;
  }

  if (!isAdminRoute) {
    return response;
  }

  const sessionToken = request.cookies.get(LOCAL_SESSION_COOKIE)?.value;
  const userId = verifyLocalSessionToken(sessionToken);
  if (!userId) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const profile = await getProfileById(userId);
  if (!profile || profile.role !== "admin") {
    const deniedUrl = new URL("/pricing", request.url);
    deniedUrl.searchParams.set("denied", "admin");
    return NextResponse.redirect(deniedUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|icon.svg|wasm|models|.*\\.(?:svg|png|jpg|jpeg|gif|webp|wasm|task|tflite)$).*)",
  ],
};
