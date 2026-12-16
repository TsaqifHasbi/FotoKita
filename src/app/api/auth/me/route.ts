import { NextResponse } from "next/server";
import { getServerViewer, isSupabaseAuthConfigured } from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function GET() {
  const viewer = await getServerViewer();
  return NextResponse.json({
    viewer,
    supabaseConfigured: isSupabaseAuthConfigured(),
    allowDevMock: process.env.NODE_ENV === "development",
  });
}
