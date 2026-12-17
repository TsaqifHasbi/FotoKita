import { NextResponse } from "next/server";
import { detectMagicMime, MAX_UPLOAD_BYTES } from "@/lib/ldr/validation";
import { createPaymentMethod, listPaymentMethods } from "@/lib/saas/paymentStore";
import { isValidQrisPayload } from "@/lib/saas/qrisDynamic";
import { getServerViewer, uploadPublicCatalogAssetFile } from "@/lib/saas/repository";
import type { PaymentMethodKind } from "@/types/saas";

export const runtime = "nodejs";

export async function GET() {
  const viewer = await getServerViewer();
  if (!viewer.user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }
  if (!viewer.isAdmin) {
    return NextResponse.json({ error: "Akses khusus administrator." }, { status: 403 });
  }

  try {
    const methods = await listPaymentMethods(true);
    return NextResponse.json({ methods });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat opsi pembayaran.";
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
    const kindRaw = String(form.get("kind") ?? "qris");
    const kind: PaymentMethodKind = kindRaw === "bank" ? "bank" : "qris";
    const name = String(form.get("name") ?? "").trim().slice(0, 60);
    const accountNumber = String(form.get("accountNumber") ?? "").trim().slice(0, 48);
    const accountHolder = String(form.get("accountHolder") ?? "").trim().slice(0, 60);
    const qrisPayloadRaw = String(form.get("qrisPayload") ?? "").trim();
    const instructions = String(form.get("instructions") ?? "").trim().slice(0, 200);
    const isActive = String(form.get("isActive") ?? "true") !== "false";
    const file = form.get("file");

    if (!name) {
      return NextResponse.json({ error: "Nama opsi pembayaran wajib diisi." }, { status: 400 });
    }

    if (kind === "bank" && !accountNumber) {
      return NextResponse.json({ error: "Nomor rekening bank / e-wallet wajib diisi." }, { status: 400 });
    }

    let qrisPayload: string | null = null;
    if (qrisPayloadRaw) {
      if (!isValidQrisPayload(qrisPayloadRaw)) {
        return NextResponse.json(
          { error: "String payload QRIS tidak valid. Pastikan diawali 000201 dan checksum CRC16 utuh." },
          { status: 400 },
        );
      }
      qrisPayload = qrisPayloadRaw;
    }

    let qrisImageUrl: string | null = null;
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json({ error: "Ukuran gambar QRIS melebihi 5MB." }, { status: 413 });
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      const magic = detectMagicMime(bytes);
      if (!magic || (magic !== "image/png" && magic !== "image/webp")) {
        return NextResponse.json(
          { error: "Gambar QRIS harus berformat PNG atau WebP yang valid." },
          { status: 415 },
        );
      }
      qrisImageUrl = await uploadPublicCatalogAssetFile(bytes, magic);
    }

    if (kind === "qris" && !qrisImageUrl && !qrisPayload) {
      return NextResponse.json(
        { error: "Untuk QRIS, unggah gambar QRIS atau tempel string payload QRIS." },
        { status: 400 },
      );
    }

    const method = await createPaymentMethod({
      kind,
      name,
      accountNumber,
      accountHolder,
      qrisImageUrl,
      qrisPayload,
      instructions,
      isActive,
    });

    return NextResponse.json({ method }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menambahkan opsi pembayaran.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
