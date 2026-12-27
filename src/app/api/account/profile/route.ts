import { NextResponse } from "next/server";
import { deleteLdrDraftByCreator, listLdrDraftsByCreator } from "@/lib/ldr/repository";
import { detectMagicMime } from "@/lib/ldr/validation";
import { computeEffectiveEntitlements } from "@/lib/saas/plans";
import {
  adminDeleteUser,
  createSupabaseRouteClient,
  getServerViewer,
  isSupabaseAuthConfigured,
  LOCAL_SESSION_COOKIE,
  updateUserProfile,
  uploadUserAvatarFile,
} from "@/lib/saas/repository";

export const runtime = "nodejs";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2MB

export async function PATCH(request: Request) {
  const viewer = await getServerViewer();
  if (!viewer.user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  try {
    const contentType = request.headers.get("content-type") ?? "";
    let nextFullName: string | null | undefined = undefined;
    let nextAvatarUrl: string | null | undefined = undefined;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      if (form.has("fullName")) {
        nextFullName = String(form.get("fullName") ?? "").trim().slice(0, 60);
      }
      if (form.get("removeAvatar") === "true") {
        nextAvatarUrl = null;
      }
      const file = form.get("avatar");
      if (file instanceof File && file.size > 0) {
        if (file.size > MAX_AVATAR_BYTES) {
          return NextResponse.json(
            { error: "Ukuran foto profil maksimal 2MB." },
            { status: 413 },
          );
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        const magic = detectMagicMime(bytes);
        if (!magic || (magic !== "image/png" && magic !== "image/webp")) {
          return NextResponse.json(
            { error: "Foto profil harus berformat PNG atau WebP yang valid." },
            { status: 415 },
          );
        }
        nextAvatarUrl = await uploadUserAvatarFile(viewer.user.id, bytes, magic);
      }
    } else {
      const body = (await request.json()) as Record<string, unknown>;
      if (typeof body.fullName === "string") {
        nextFullName = body.fullName.trim().slice(0, 60);
      } else if (body.fullName === null) {
        nextFullName = null;
      }
      if (body.removeAvatar === true) {
        nextAvatarUrl = null;
      }
    }

    const updated = await updateUserProfile(viewer.user.id, {
      ...(nextFullName !== undefined ? { fullName: nextFullName } : {}),
      ...(nextAvatarUrl !== undefined ? { avatarUrl: nextAvatarUrl } : {}),
    });

    if (!updated) {
      return NextResponse.json({ error: "Profil tidak ditemukan." }, { status: 404 });
    }

    return NextResponse.json({
      viewer: computeEffectiveEntitlements(updated),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memperbarui profil.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE() {
  const viewer = await getServerViewer();
  if (!viewer.user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  try {
    const userId = viewer.user.id;

    // Purge user's private LDR drafts & storage cutouts before deleting account
    const userDrafts = await listLdrDraftsByCreator(userId).catch(() => []);
    for (const d of userDrafts) {
      await deleteLdrDraftByCreator(d.shareToken, userId, true).catch(() => undefined);
    }

    if (isSupabaseAuthConfigured()) {
      const supabase = await createSupabaseRouteClient();
      await supabase.auth.signOut().catch(() => undefined);
    }

    const deleted = await adminDeleteUser(userId);
    if (!deleted) {
      return NextResponse.json({ error: "Akun tidak ditemukan." }, { status: 404 });
    }

    const res = NextResponse.json({ ok: true });
    res.cookies.delete(LOCAL_SESSION_COOKIE);
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menghapus akun.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
