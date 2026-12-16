import { NextResponse } from "next/server";
import { readLocalPrivateObject } from "@/lib/ldr/repository";
import { verifyLocalObjectSignature } from "@/lib/ldr/serverCrypto";
import { isValidStoragePath } from "@/lib/ldr/validation";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const storagePath = searchParams.get("path") ?? "";
  const exp = searchParams.get("exp");
  const sig = searchParams.get("sig");

  if (!isValidStoragePath(storagePath) || !verifyLocalObjectSignature(storagePath, exp, sig)) {
    return NextResponse.json(
      { error: "Signed URL tidak valid atau telah kedaluwarsa." },
      { status: 403 },
    );
  }

  const obj = await readLocalPrivateObject(storagePath);
  if (!obj) {
    return NextResponse.json({ error: "Objek tidak ditemukan." }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(obj.bytes), {
    status: 200,
    headers: {
      "Content-Type": obj.mimeType,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
