import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { cleanupExpiredLdrDrafts } from "@/lib/ldr/repository";

export const runtime = "nodejs";

function isAuthorizedCronRequest(request: Request): boolean {
  const configuredSecret =
    process.env.CRON_SECRET ||
    (process.env.NODE_ENV !== "production" ? "dev-cron-secret" : "");
  if (!configuredSecret) return false;

  const authHeader = request.headers.get("authorization") ?? "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const customHeader = request.headers.get("x-cron-secret")?.trim() ?? "";
  const candidate = bearer || customHeader;
  if (!candidate) return false;

  const a = Buffer.from(candidate);
  const b = Buffer.from(configuredSecret);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function handleCleanup(request: Request) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await cleanupExpiredLdrDrafts(new Date());
    return NextResponse.json({
      ok: true,
      ...result,
      cleanedAt: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Cleanup gagal dijalankan.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return handleCleanup(request);
}

export async function POST(request: Request) {
  return handleCleanup(request);
}
