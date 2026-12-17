import { NextResponse } from "next/server";
import { getFrameUsageAnalytics, recordFrameUsage } from "@/lib/saas/frameAnalytics";
import { getServerViewer } from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      frameStyle?: {
        type?: "solid" | "gradient" | "pattern";
        value?: string;
        customOverlayUrl?: string | null;
      };
      source?: "solo" | "ldr";
      format?: "png" | "gif" | "webm";
    };

    const fType = body?.frameStyle?.type;
    const fValue = body?.frameStyle?.value;
    if (
      !fType ||
      !["solid", "gradient", "pattern"].includes(fType) ||
      typeof fValue !== "string" ||
      !fValue.trim()
    ) {
      return NextResponse.json({ error: "Payload frameStyle tidak valid." }, { status: 400 });
    }

    const source = body.source === "ldr" ? "ldr" : "solo";
    const format =
      body.format === "gif" || body.format === "webm" ? body.format : "png";

    await recordFrameUsage({
      frameStyle: {
        type: fType,
        value: fValue.trim().slice(0, 80),
        customOverlayUrl:
          typeof body.frameStyle?.customOverlayUrl === "string"
            ? body.frameStyle.customOverlayUrl.slice(0, 500)
            : null,
      },
      source,
      format,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}

export async function GET() {
  const viewer = await getServerViewer();
  if (!viewer.user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }
  if (!viewer.isAdmin) {
    return NextResponse.json({ error: "Akses khusus administrator." }, { status: 403 });
  }

  try {
    const frameAnalytics = await getFrameUsageAnalytics();
    return NextResponse.json({ frameAnalytics });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memuat analisis popularitas border.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
