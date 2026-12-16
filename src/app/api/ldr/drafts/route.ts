import { NextResponse } from "next/server";
import { LAYOUTS } from "@/lib/canvas/layouts";
import {
  createLdrDraft,
  defaultLdrEditorState,
  toSignedDraftDTO,
} from "@/lib/ldr/repository";
import {
  generateShareToken,
  hashPin,
  isValidPin,
  signPinGrant,
} from "@/lib/ldr/serverCrypto";
import {
  isLdrCaptureMode,
  isLdrLayoutId,
  isLdrThemeId,
  isValidFilterId,
  isValidStoragePath,
  sanitizeSlotsArray,
} from "@/lib/ldr/validation";
import { isProExclusiveTheme } from "@/lib/saas/plans";
import { getServerViewer, listCatalogAssets } from "@/lib/saas/repository";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const viewer = await getServerViewer();
    if (!viewer.user || !viewer.canUseLdr) {
      return NextResponse.json(
        { error: "Silakan masuk ke akun FotoKita untuk membuat Draft LDR." },
        { status: 401 },
      );
    }

    const body = (await request.json()) as Record<string, unknown>;

    const layoutType = body.layoutType;
    if (!isLdrLayoutId(layoutType)) {
      return NextResponse.json({ error: "Layout LDR tidak valid." }, { status: 400 });
    }

    const captureMode = isLdrCaptureMode(body.captureMode) ? body.captureMode : "cutout";
    const themeBgId = body.themeBgId;
    if (!isLdrThemeId(themeBgId)) {
      return NextResponse.json({ error: "Tema background tidak valid." }, { status: 400 });
    }

    const editorRaw =
      body.editorState && typeof body.editorState === "object"
        ? (body.editorState as Record<string, unknown>)
        : {};
    const editorState = defaultLdrEditorState(editorRaw);

    let customBgPath: string | null = null;
    if (themeBgId === "custom") {
      if (body.customBgPath) {
        if (!viewer.canUploadCustomAssets) {
          return NextResponse.json(
            { error: "Upload background custom khusus pelanggan FotoKita Pro." },
            { status: 403 },
          );
        }
        if (!isValidStoragePath(body.customBgPath)) {
          return NextResponse.json(
            { error: "Path background custom tidak valid." },
            { status: 400 },
          );
        }
        customBgPath = body.customBgPath;
      } else if (editorState.catalogBgUrl) {
        const activeAssets = await listCatalogAssets(false);
        const bgAsset = activeAssets.find(
          (a) => a.type === "ldr_background" && a.file_url === editorState.catalogBgUrl,
        );
        if (!bgAsset) {
          return NextResponse.json(
            { error: "Aset background katalog tidak ditemukan atau sudah dinonaktifkan." },
            { status: 400 },
          );
        }
        if (bgAsset.is_premium && !viewer.canUseProAssets) {
          return NextResponse.json(
            { error: "Aset background ini khusus pelanggan FotoKita Pro." },
            { status: 403 },
          );
        }
      } else {
        return NextResponse.json(
          { error: "Pilih file background custom terlebih dahulu." },
          { status: 400 },
        );
      }
    } else if (isProExclusiveTheme(themeBgId) && !viewer.canUseProAssets) {
      return NextResponse.json(
        { error: "Tema LDR eksklusif ini khusus pelanggan FotoKita Pro." },
        { status: 403 },
      );
    }

    const filterPreset = isValidFilterId(body.filterPreset) ? body.filterPreset : "original";
    const expectedSlots = LAYOUTS[layoutType].slots.length;
    const sanitizedSlots = sanitizeSlotsArray(body.creatorSlots, expectedSlots);
    if (!sanitizedSlots || sanitizedSlots.length !== expectedSlots) {
      return NextResponse.json(
        { error: `Semua ${expectedSlots} slot Orang A harus terisi.` },
        { status: 400 },
      );
    }

    // Enforce Background Bokeh Pro entitlement on the server
    const creatorSlots = viewer.canUseBokeh
      ? sanitizedSlots
      : sanitizedSlots.map((s) => ({ ...s, bokehAmount: 0 }));

    let pinHash: string | null = null;
    if (body.pin !== undefined && body.pin !== null && body.pin !== "") {
      if (!isValidPin(body.pin)) {
        return NextResponse.json(
          { error: "PIN harus terdiri dari tepat 4 digit angka." },
          { status: 400 },
        );
      }
      pinHash = hashPin(body.pin);
    }

    const shareToken = generateShareToken(21);
    const expiresAt = new Date(
      Date.now() + viewer.ldrExpiryHours * 3600 * 1000,
    ).toISOString();

    const row = await createLdrDraft({
      shareToken,
      pinHash,
      creatorUserId: viewer.user.id,
      layoutType,
      captureMode,
      themeBgId,
      customBgPath,
      filterPreset,
      creatorSlots,
      editorState,
      expiresAt,
    });

    const draft = await toSignedDraftDTO(row);
    const pinGrant = row.pin_hash ? signPinGrant(row.share_token, row.pin_hash) : null;

    return NextResponse.json({ draft, pinGrant }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menyimpan draft LDR.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
