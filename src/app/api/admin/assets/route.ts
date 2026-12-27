import { NextResponse } from "next/server";
import { detectMagicMime, MAX_UPLOAD_BYTES } from "@/lib/ldr/validation";
import {
  createCatalogAsset,
  getServerViewer,
  listCatalogAssets,
  uploadPublicCatalogAssetFile,
} from "@/lib/saas/repository";
import type { AssetType } from "@/types/saas";

export const runtime = "nodejs";

const VALID_ASSET_TYPES = new Set<AssetType>(["frame", "ldr_background", "sticker"]);

function isSafeSvgPayload(bytes: Uint8Array): boolean {
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  if (!text.includes("<svg")) return false;
  // Block executable script/foreignObject/iframe/embed tags and inline event or javascript: vectors inside uploaded SVGs
  if (
    /<(script|foreignObject|iframe|object|embed)\b/i.test(text) ||
    /javascript:/i.test(text) ||
    /data:text\/html/i.test(text) ||
    /\son[a-z]+\s*=/i.test(text)
  ) {
    return false;
  }
  return true;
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
    const assets = await listCatalogAssets(true);
    return NextResponse.json({ assets });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat daftar aset.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const viewer = await getServerViewer();
  if (!viewer.user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }
  if (!viewer.isAdmin) {
    return NextResponse.json({ error: "Akses khusus administrator." }, { status: 403 });
  }

  try {
    const form = await request.formData();
    const file = form.get("file");
    const name = String(form.get("name") ?? "").trim().slice(0, 80);
    const category = String(form.get("category") ?? "general").trim().slice(0, 40) || "general";
    const typeRaw = String(form.get("type") ?? "");
    const isPremium = String(form.get("isPremium") ?? "false") === "true";
    const isActive = String(form.get("isActive") ?? "true") !== "false";

    if (!name) {
      return NextResponse.json({ error: "Nama aset wajib diisi." }, { status: 400 });
    }
    if (!VALID_ASSET_TYPES.has(typeRaw as AssetType)) {
      return NextResponse.json({ error: "Tipe aset tidak valid." }, { status: 400 });
    }
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Pilih file gambar aset terlebih dahulu." }, { status: 400 });
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: "Ukuran file melebihi batas 5MB." }, { status: 413 });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    let resolvedMime: "image/png" | "image/webp" | "image/svg+xml" | null = null;

    if (file.type === "image/svg+xml") {
      if (!isSafeSvgPayload(bytes)) {
        return NextResponse.json(
          { error: "File SVG tidak valid atau mengandung skrip aktif." },
          { status: 415 },
        );
      }
      resolvedMime = "image/svg+xml";
    } else {
      const magic = detectMagicMime(bytes);
      if (!magic || (file.type !== "image/png" && file.type !== "image/webp") || magic !== file.type) {
        return NextResponse.json(
          { error: "Format file aset harus PNG, WebP, atau SVG yang valid." },
          { status: 415 },
        );
      }
      resolvedMime = magic;
    }

    const fileUrl = await uploadPublicCatalogAssetFile(bytes, resolvedMime);
    const asset = await createCatalogAsset({
      type: typeRaw as AssetType,
      name,
      category,
      fileUrl,
      isPremium,
      isActive,
    });

    return NextResponse.json({ asset }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menambahkan aset.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
