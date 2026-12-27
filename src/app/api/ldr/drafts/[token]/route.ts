import { NextResponse } from "next/server";
import { LAYOUTS } from "@/lib/canvas/layouts";
import {
  defaultLdrEditorState,
  getLdrDraftByToken,
  toSignedDraftDTO,
  updateLdrDraftByToken,
} from "@/lib/ldr/repository";
import {
  hashPin,
  isValidPin,
  isValidShareToken,
  signPinGrant,
  verifyPin,
  verifyPinGrant,
} from "@/lib/ldr/serverCrypto";
import {
  isLdrThemeId,
  isValidFilterId,
  isValidStoragePath,
  sanitizeSlotsArray,
} from "@/lib/ldr/validation";
import { isProExclusiveTheme } from "@/lib/saas/plans";
import { getServerViewer, listCatalogAssets } from "@/lib/saas/repository";
import type { LdrDraftRow, LdrSlotRecord } from "@/types/ldr";

export const runtime = "nodejs";

const PIN_ATTEMPT_WINDOW_MS = 10 * 60 * 1000;
const MAX_PIN_ATTEMPTS = 8;
const failedPinAttempts = new Map<string, { count: number; resetAt: number }>();

function getClientKey(request: Request, shareToken: string): string {
  const xff = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  return `${xff}:${shareToken}`;
}

function isPinRateLimited(key: string): boolean {
  const entry = failedPinAttempts.get(key);
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    failedPinAttempts.delete(key);
    return false;
  }
  return entry.count >= MAX_PIN_ATTEMPTS;
}

function recordFailedPinAttempt(key: string): void {
  const now = Date.now();
  const prev = failedPinAttempts.get(key);
  if (!prev || now > prev.resetAt) {
    failedPinAttempts.set(key, { count: 1, resetAt: now + PIN_ATTEMPT_WINDOW_MS });
    return;
  }
  prev.count += 1;
}

function isExpired(row: LdrDraftRow): boolean {
  return row.status === "expired" || new Date(row.expires_at).getTime() <= Date.now();
}

function checkPinAuthorization(
  request: Request,
  row: LdrDraftRow,
): { authorized: boolean; newGrant: string | null; rateLimited?: boolean } {
  if (!row.pin_hash) {
    return { authorized: true, newGrant: null };
  }
  const grant = request.headers.get("x-ldr-pin-grant");
  if (verifyPinGrant(grant, row.share_token, row.pin_hash)) {
    return { authorized: true, newGrant: grant };
  }
  const pin = request.headers.get("x-ldr-pin");
  if (pin) {
    const key = getClientKey(request, row.share_token);
    if (isPinRateLimited(key)) {
      return { authorized: false, newGrant: null, rateLimited: true };
    }
    if (verifyPin(pin, row.pin_hash)) {
      failedPinAttempts.delete(key);
      return {
        authorized: true,
        newGrant: signPinGrant(row.share_token, row.pin_hash),
      };
    }
    recordFailedPinAttempt(key);
  }
  return { authorized: false, newGrant: null };
}

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  if (!isValidShareToken(token)) {
    return NextResponse.json({ error: "Share token tidak valid." }, { status: 400 });
  }

  const row = await getLdrDraftByToken(token);
  if (!row) {
    return NextResponse.json({ error: "Draft LDR tidak ditemukan." }, { status: 404 });
  }

  if (isExpired(row)) {
    return NextResponse.json(
      {
        status: "expired",
        expiresAt: row.expires_at,
        error: "Draft LDR ini telah melewati masa simpan aktif dan sudah kedaluwarsa.",
      },
      { status: 410 },
    );
  }

  const auth = checkPinAuthorization(request, row);
  if (auth.rateLimited) {
    return NextResponse.json(
      {
        locked: true,
        error: "Terlalu banyak percobaan PIN yang salah. Coba lagi dalam 10 menit.",
      },
      { status: 429 },
    );
  }
  if (!auth.authorized) {
    return NextResponse.json(
      {
        locked: true,
        shareToken: row.share_token,
        expiresAt: row.expires_at,
      },
      { status: 401 },
    );
  }

  const draft = await toSignedDraftDTO(row);
  return NextResponse.json({ draft, pinGrant: auth.newGrant });
}

function mergeSlotTransformsOnly(
  existing: LdrSlotRecord[],
  incoming: unknown,
): LdrSlotRecord[] {
  if (!Array.isArray(incoming)) return existing;
  const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
  return existing.map((slot) => {
    const match = incoming.find(
      (x) =>
        x &&
        typeof x === "object" &&
        Number((x as Record<string, unknown>).slotIndex) === slot.slotIndex,
    ) as Record<string, unknown> | undefined;
    if (!match) return slot;
    return {
      ...slot,
      scale: clamp(Number(match.scale) || slot.scale, 0.35, 2.2),
      x: clamp(Number.isFinite(Number(match.x)) ? Number(match.x) : slot.x, -0.65, 0.65),
      y: clamp(Number.isFinite(Number(match.y)) ? Number(match.y) : slot.y, -0.65, 0.65),
      flip: typeof match.flip === "boolean" ? match.flip : slot.flip,
      layerOrder:
        match.layerOrder === 0 ? 0 : match.layerOrder === 1 ? 1 : slot.layerOrder,
    };
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await context.params;
    if (!isValidShareToken(token)) {
      return NextResponse.json({ error: "Share token tidak valid." }, { status: 400 });
    }

    const row = await getLdrDraftByToken(token);
    if (!row) {
      return NextResponse.json({ error: "Draft LDR tidak ditemukan." }, { status: 404 });
    }

    if (isExpired(row)) {
      return NextResponse.json(
        { status: "expired", expiresAt: row.expires_at, error: "Draft sudah kedaluwarsa." },
        { status: 410 },
      );
    }

    const auth = checkPinAuthorization(request, row);
    if (!auth.authorized) {
      return NextResponse.json({ locked: true, error: "PIN diperlukan." }, { status: 401 });
    }

    const viewer = await getServerViewer();
    const body = (await request.json()) as Record<string, unknown>;
    const action = body.action;

    if (action === "set_pin") {
      if (!viewer.user) {
        return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });
      }
      if (
        row.creator_user_id &&
        row.creator_user_id !== viewer.user.id &&
        !viewer.isAdmin
      ) {
        return NextResponse.json(
          { error: "Hanya pembuat draft yang dapat mengubah atau menonaktifkan PIN." },
          { status: 403 },
        );
      }
      const rawPin = body.pin;
      let nextHash: string | null = null;
      if (rawPin !== null && rawPin !== undefined && rawPin !== "") {
        if (!isValidPin(rawPin)) {
          return NextResponse.json(
            { error: "PIN harus terdiri dari tepat 4 digit angka." },
            { status: 400 },
          );
        }
        nextHash = hashPin(rawPin);
      }
      const updated = await updateLdrDraftByToken(token, { pin_hash: nextHash });
      if (!updated) {
        return NextResponse.json({ error: "Gagal memperbarui PIN." }, { status: 500 });
      }
      const pinGrant = updated.pin_hash
        ? signPinGrant(updated.share_token, updated.pin_hash)
        : null;
      return NextResponse.json({
        hasPin: Boolean(updated.pin_hash),
        pinGrant,
      });
    }

    if (action === "complete_partner") {
      if (!viewer.user || !viewer.canUseLdr) {
        return NextResponse.json(
          { error: "Silakan masuk ke akun FotoKita untuk bergabung dan menyimpan foto LDR." },
          { status: 401 },
        );
      }

      const expectedSlots = LAYOUTS[row.layout_type].slots.length;
      const sanitizedSlots = sanitizeSlotsArray(body.partnerSlots, expectedSlots);
      if (!sanitizedSlots || sanitizedSlots.length !== expectedSlots) {
        return NextResponse.json(
          { error: `Semua ${expectedSlots} slot Orang B harus dipotret terlebih dahulu.` },
          { status: 400 },
        );
      }

      const partnerSlots = viewer.canUseBokeh
        ? sanitizedSlots
        : sanitizedSlots.map((s) => ({ ...s, bokehAmount: 0 }));

      const partnerName =
        typeof body.partnerName === "string" ? body.partnerName.trim().slice(0, 24) : "";
      const partnerCity =
        typeof body.partnerCity === "string" ? body.partnerCity.trim().slice(0, 24) : "";
      const prevEditor = defaultLdrEditorState(row.editor_state);
      const nextCaption =
        prevEditor.creatorName &&
        partnerName &&
        (prevEditor.caption === "Miles Apart, Hearts Together" ||
          prevEditor.caption.endsWith("♥ ..."))
          ? `${prevEditor.creatorName} ♥ ${partnerName}`
          : prevEditor.caption;

      const updated = await updateLdrDraftByToken(token, {
        partner_slots: partnerSlots,
        status: "completed",
        editor_state: {
          ...prevEditor,
          partnerName: partnerName || prevEditor.partnerName,
          partnerCity: partnerCity || prevEditor.partnerCity,
          caption: nextCaption,
        },
      });
      if (!updated) {
        return NextResponse.json({ error: "Gagal menyimpan hasil Orang B." }, { status: 500 });
      }
      return NextResponse.json({
        draft: await toSignedDraftDTO(updated),
        pinGrant: auth.newGrant,
      });
    }

    if (action === "save_editor") {
      if (!viewer.user) {
        return NextResponse.json(
          { error: "Silakan masuk terlebih dahulu untuk menyimpan perubahan ke link bersama." },
          { status: 401 },
        );
      }

      const nextFilter = isValidFilterId(body.filterPreset)
        ? body.filterPreset
        : row.filter_preset;
      const nextTheme = isLdrThemeId(body.themeBgId) ? body.themeBgId : row.theme_bg_id;

      // Verify Pro entitlement when changing to an exclusive theme or uploading custom BG
      if (nextTheme !== row.theme_bg_id) {
        if (nextTheme === "custom" && body.customBgPath && !viewer.canUploadCustomAssets) {
          return NextResponse.json(
            { error: "Upload background custom khusus pelanggan FotoKita Pro." },
            { status: 403 },
          );
        }
        if (nextTheme !== "custom" && isProExclusiveTheme(nextTheme) && !viewer.canUseProAssets) {
          return NextResponse.json(
            { error: "Tema LDR eksklusif khusus pelanggan FotoKita Pro." },
            { status: 403 },
          );
        }
      }

      const nextCustomBg =
        nextTheme === "custom"
          ? isValidStoragePath(body.customBgPath)
            ? body.customBgPath
            : row.custom_bg_path
          : row.custom_bg_path;

      const editorPatch =
        body.editorState && typeof body.editorState === "object"
          ? (body.editorState as Record<string, unknown>)
          : {};
      const mergedEditor = defaultLdrEditorState({
        ...row.editor_state,
        ...editorPatch,
      });

      const prevOverlay = row.editor_state?.frameStyle?.customOverlayUrl ?? null;
      const newOverlay = mergedEditor.frameStyle.customOverlayUrl;
      if (newOverlay && newOverlay !== prevOverlay) {
        if (newOverlay.startsWith("data:") && !viewer.canUploadCustomAssets) {
          return NextResponse.json(
            { error: "Upload custom frame PNG khusus pelanggan FotoKita Pro." },
            { status: 403 },
          );
        }
        if (!newOverlay.startsWith("data:")) {
          const activeAssets = await listCatalogAssets(false);
          const frameAsset = activeAssets.find(
            (a) => a.type === "frame" && a.file_url === newOverlay,
          );
          if (frameAsset?.is_premium && !viewer.canUseProAssets) {
            return NextResponse.json(
              { error: "Frame katalog ini khusus pelanggan FotoKita Pro." },
              { status: 403 },
            );
          }
        }
      }

      const creatorSlots = mergeSlotTransformsOnly(row.creator_slots, body.creatorSlots);
      const partnerSlots = mergeSlotTransformsOnly(row.partner_slots, body.partnerSlots);

      const updated = await updateLdrDraftByToken(token, {
        filter_preset: nextFilter,
        theme_bg_id: nextTheme,
        custom_bg_path: nextCustomBg,
        editor_state: mergedEditor,
        creator_slots: creatorSlots,
        partner_slots: partnerSlots,
      });
      if (!updated) {
        return NextResponse.json(
          { error: "Gagal menyimpan perubahan editor." },
          { status: 500 },
        );
      }
      return NextResponse.json({
        draft: await toSignedDraftDTO(updated),
        pinGrant: auth.newGrant,
      });
    }

    return NextResponse.json({ error: "Aksi tidak dikenali." }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Terjadi kesalahan server.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
