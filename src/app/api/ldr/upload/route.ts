import { NextResponse } from "next/server";
import { uploadPrivateLdrObject } from "@/lib/ldr/repository";
import { MAX_UPLOAD_BYTES, validateImageUpload } from "@/lib/ldr/validation";
import { getServerViewer } from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const viewer = await getServerViewer();
    if (!viewer.user || !viewer.canUseLdr) {
      return NextResponse.json(
        { error: "Silakan masuk ke akun FotoKita terlebih dahulu untuk menggunakan fitur LDR." },
        { status: 401 },
      );
    }

    const contentLength = Number(request.headers.get("content-length") || "0");
    if (contentLength > MAX_UPLOAD_BYTES + 64 * 1024) {
      return NextResponse.json(
        { error: "Ukuran upload melebihi batas maksimal 5MB." },
        { status: 413 },
      );
    }

    const form = await request.formData();
    const file = form.get("file");
    const roleRaw = form.get("role");
    const role = roleRaw === "partner" || roleRaw === "bg" ? roleRaw : "creator";

    if (role === "bg" && !viewer.canUploadCustomAssets) {
      return NextResponse.json(
        { error: "Upload background custom khusus untuk pelanggan FotoKita Pro." },
        { status: 403 },
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "File gambar tidak ditemukan." }, { status: 400 });
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Ukuran file melebihi batas maksimal 5MB." },
        { status: 413 },
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const check = validateImageUpload(bytes, file.type);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }

    const storagePath = await uploadPrivateLdrObject(
      role,
      check.data.bytes,
      check.data.mimeType,
    );

    return NextResponse.json({
      storagePath,
      mimeType: check.data.mimeType,
      size: bytes.byteLength,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal mengunggah gambar.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
