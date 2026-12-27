"use client";

import { use, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Clock,
  KeyRound,
  Loader2,
  Lock,
  MapPin,
  Share2,
  User,
} from "lucide-react";
import SiteTopbar from "@/components/common/SiteTopbar";
import LdrCaptureBooth, {
  type LocalCapturedLdrSlot,
} from "@/components/ldr/LdrCaptureBooth";
import LdrFinalEditor from "@/components/ldr/LdrFinalEditor";
import LdrSharePanel from "@/components/ldr/LdrSharePanel";
import { useViewer } from "@/hooks/useViewer";
import { LAYOUTS } from "@/lib/canvas/layouts";
import {
  getSavedPinGrant,
  savePinGrant,
  uploadLdrImageBlob,
} from "@/lib/ldr/clientHelpers";
import type { LdrDraftDTO, LdrSlotRecord } from "@/types/ldr";
import type { FilterId } from "@/types/photobooth";

type PageStatus =
  | "loading"
  | "locked"
  | "expired"
  | "not_found"
  | "partner_booth"
  | "final_editor"
  | "share_info";

export default function LdrJoinPage({
  params,
}: {
  params: Promise<{ share_token: string }>;
}) {
  const { share_token: shareToken } = use(params);
  const { viewer, loading: viewerLoading } = useViewer();

  const [view, setView] = useState<PageStatus>("loading");
  const [draft, setDraft] = useState<LdrDraftDTO | null>(null);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  const [partnerName, setPartnerName] = useState("");
  const [partnerCity, setPartnerCity] = useState("");
  const [liveFilter, setLiveFilter] = useState<FilterId>("korean-glow");
  const [submittingPartner, setSubmittingPartner] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchDraft = useCallback(
    async (explicitPin?: string) => {
      try {
        const headers: Record<string, string> = {};
        if (explicitPin) {
          headers["x-ldr-pin"] = explicitPin;
        } else {
          const savedGrant = getSavedPinGrant(shareToken);
          if (savedGrant) headers["x-ldr-pin-grant"] = savedGrant;
        }

        const res = await fetch(`/api/ldr/drafts/${shareToken}`, {
          method: "GET",
          headers,
          cache: "no-store",
        });

        const json = (await res.json()) as {
          draft?: LdrDraftDTO;
          pinGrant?: string | null;
          locked?: boolean;
          status?: string;
          error?: string;
        };

        if (res.status === 404) {
          setView("not_found");
          return;
        }
        if (res.status === 410 || json.status === "expired") {
          setErrorMessage(json.error || "Link draft LDR ini telah kedaluwarsa.");
          setView("expired");
          return;
        }
        if (res.status === 429) {
          setPinError(
            json.error || "Terlalu banyak percobaan PIN yang salah. Coba lagi dalam 10 menit.",
          );
          setPinInput("");
          setView("locked");
          return;
        }
        if (res.status === 401 || json.locked) {
          if (explicitPin) {
            setPinError("PIN 4 digit tidak sesuai. Silakan coba lagi.");
            setPinInput("");
          }
          setView("locked");
          return;
        }
        if (!res.ok || !json.draft) {
          setErrorMessage(json.error || "Gagal memuat draft LDR.");
          setView("not_found");
          return;
        }

        if (json.pinGrant) {
          savePinGrant(shareToken, json.pinGrant);
        }

        setDraft(json.draft);
        setLiveFilter(json.draft.filterPreset);
        setPartnerName(json.draft.editorState.partnerName || "");
        setPartnerCity(json.draft.editorState.partnerCity || "");
        setPinError(null);
        setView(
          json.draft.status === "completed" ? "final_editor" : "partner_booth",
        );
      } catch {
        setErrorMessage("Gagal terhubung ke server.");
        setView("not_found");
      }
    },
    [shareToken],
  );

  useEffect(() => {
    let active = true;
    const headers: Record<string, string> = {};
    const savedGrant = getSavedPinGrant(shareToken);
    if (savedGrant) headers["x-ldr-pin-grant"] = savedGrant;

    fetch(`/api/ldr/drafts/${shareToken}`, {
      method: "GET",
      headers,
      cache: "no-store",
    })
      .then(async (res) => {
        const json = (await res.json()) as {
          draft?: LdrDraftDTO;
          pinGrant?: string | null;
          locked?: boolean;
          status?: string;
          error?: string;
        };
        if (!active) return;
        if (res.status === 404) {
          setView("not_found");
          return;
        }
        if (res.status === 410 || json.status === "expired") {
          setErrorMessage(json.error || "Link draft LDR ini telah kedaluwarsa.");
          setView("expired");
          return;
        }
        if (res.status === 429) {
          setPinError(
            json.error || "Terlalu banyak percobaan PIN yang salah. Coba lagi dalam 10 menit.",
          );
          setPinInput("");
          setView("locked");
          return;
        }
        if (res.status === 401 || json.locked) {
          setView("locked");
          return;
        }
        if (!res.ok || !json.draft) {
          setErrorMessage(json.error || "Gagal memuat draft LDR.");
          setView("not_found");
          return;
        }
        if (json.pinGrant) savePinGrant(shareToken, json.pinGrant);
        setDraft(json.draft);
        setLiveFilter(json.draft.filterPreset);
        setPartnerName(json.draft.editorState.partnerName || "");
        setPartnerCity(json.draft.editorState.partnerCity || "");
        setView(json.draft.status === "completed" ? "final_editor" : "partner_booth");
      })
      .catch(() => {
        if (!active) return;
        setErrorMessage("Gagal terhubung ke server.");
        setView("not_found");
      });

    return () => {
      active = false;
    };
  }, [shareToken]);

  const handleUnlockSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(pinInput)) {
      setPinError("Masukkan tepat 4 digit angka PIN.");
      return;
    }
    setUnlocking(true);
    setPinError(null);
    await fetchDraft(pinInput);
    setUnlocking(false);
  };

  const handleCompletePartnerSlots = async (captured: LocalCapturedLdrSlot[]) => {
    if (!draft) return;
    setSubmittingPartner(true);
    setErrorMessage(null);
    try {
      const uploadedPartnerSlots: LdrSlotRecord[] = await Promise.all(
        captured.map(async (slot) => {
          const uploaded = await uploadLdrImageBlob(slot.blob, "partner");
          return {
            slotIndex: slot.slotIndex,
            storagePath: uploaded.storagePath,
            mimeType: uploaded.mimeType,
            scale: slot.transform.scale,
            x: slot.transform.x,
            y: slot.transform.y,
            flip: slot.transform.flip,
            layerOrder: slot.transform.layerOrder,
            blurAmount: slot.blurAmount,
            bokehAmount: slot.bokehAmount,
          };
        }),
      );

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      const savedGrant = getSavedPinGrant(shareToken);
      if (savedGrant) headers["x-ldr-pin-grant"] = savedGrant;

      const res = await fetch(`/api/ldr/drafts/${shareToken}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          action: "complete_partner",
          partnerSlots: uploadedPartnerSlots,
          partnerName: partnerName.trim(),
          partnerCity: partnerCity.trim(),
        }),
      });

      const json = (await res.json()) as {
        draft?: LdrDraftDTO;
        error?: string;
      };
      if (!res.ok || !json.draft) {
        throw new Error(json.error || "Gagal menyelesaikan kolaborasi LDR.");
      }

      // Apply live filter choice if changed during capture
      const mergedDraft: LdrDraftDTO = {
        ...json.draft,
        filterPreset: liveFilter,
      };
      setDraft(mergedDraft);
      setView("final_editor");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Gagal mengunggah foto Orang B.",
      );
    } finally {
      setSubmittingPartner(false);
    }
  };

  if (view === "loading") {
    return (
      <div className="studio-root min-h-screen">
        <SiteTopbar />
        <main className="grid min-h-[70vh] place-items-center px-4">
          <div className="flex flex-col items-center gap-3 text-center">
            <Loader2 size={32} className="animate-spin text-sky-700" aria-hidden="true" />
            <p role="status" className="text-sm font-bold text-slate-700">
              Menyiapkan ruang kolaborasi LDR dan Signed URL aman...
            </p>
          </div>
        </main>
      </div>
    );
  }

  if (view === "locked") {
    return (
      <div className="studio-root min-h-screen">
        <SiteTopbar />
        <main className="grid min-h-[75vh] place-items-center px-4 py-10">
          <form
            onSubmit={handleUnlockSubmit}
            className="studio-panel w-full max-w-md space-y-5 p-7 text-center"
          >
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-100 text-amber-900">
              <Lock size={26} aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900">Draft Terkunci PIN</h1>
              <p className="mt-1 text-sm text-slate-700">
                Masukkan 4 digit PIN dari pembuat draft untuk membuka potongan foto.
              </p>
            </div>
            <div className="relative">
              <KeyRound
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-600"
              />
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                autoFocus
                value={pinInput}
                onChange={(e) =>
                  setPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))
                }
                placeholder="0000"
                aria-label="Masukkan PIN 4 digit"
                className="min-h-12 w-full rounded-xl border border-slate-500 bg-white py-3 pl-10 pr-4 text-center text-2xl font-black tracking-[0.5em] text-slate-900 placeholder:text-slate-400"
              />
            </div>
            {pinError && (
              <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold text-red-900">
                {pinError}
              </p>
            )}
            <button
              type="submit"
              disabled={unlocking || pinInput.length !== 4}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-700 text-sm font-bold text-white transition hover:bg-sky-800 active:bg-sky-900 disabled:opacity-50"
            >
              {unlocking && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              Buka Draft LDR
            </button>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center px-3 text-xs font-bold text-slate-700 underline hover:text-slate-900"
            >
              Kembali ke beranda
            </Link>
          </form>
        </main>
      </div>
    );
  }

  if (view === "expired" || view === "not_found") {
    return (
      <div className="studio-root min-h-screen">
        <SiteTopbar />
        <main className="grid min-h-[75vh] place-items-center px-4 py-10">
          <div className="studio-panel w-full max-w-md space-y-4 p-7 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-red-100 text-red-900">
              <AlertTriangle size={26} aria-hidden="true" />
            </span>
            <h1 className="text-2xl font-extrabold text-slate-900">
              {view === "expired" ? "Draft LDR Kedaluwarsa" : "Draft Tidak Ditemukan"}
            </h1>
            <p className="text-sm text-slate-700">
              {errorMessage ||
                "Demi menjaga privasi pengguna, seluruh foto draft otomatis dihapus setelah 72 jam."}
            </p>
            <Link
              href="/ldr/create"
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-700 text-sm font-bold text-white transition hover:bg-sky-800 active:bg-sky-900"
            >
              Buat Draft LDR Baru
            </Link>
          </div>
        </main>
      </div>
    );
  }

  if (!draft) return null;

  const creatorBadge =
    [draft.editorState.creatorName, draft.editorState.creatorCity]
      .filter(Boolean)
      .join(" · ") || "Orang A";

  return (
    <div className="studio-root min-h-screen pb-16">
      <SiteTopbar />
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-slate-200 px-3 py-1 text-xs font-extrabold text-slate-900">
            Kolaborasi dengan {creatorBadge} · {LAYOUTS[draft.layoutType].name}
          </span>
          <span className="hidden items-center gap-1 text-xs font-semibold text-slate-700 sm:inline-flex">
            <Clock size={12} aria-hidden="true" /> Berlaku s/d{" "}
            {new Date(draft.expiresAt).toLocaleDateString("id-ID", {
              day: "numeric",
              month: "short",
            })}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {draft.status === "completed" && view !== "final_editor" && (
            <button
              type="button"
              onClick={() => setView("final_editor")}
              className="inline-flex min-h-11 items-center rounded-xl bg-sky-700 px-4 text-xs font-bold text-white transition hover:bg-sky-800 active:bg-sky-900"
            >
              Final Editor
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              setView(
                view === "share_info"
                  ? draft.status === "completed"
                    ? "final_editor"
                    : "partner_booth"
                  : "share_info",
              )
            }
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-600 bg-white px-4 text-xs font-bold text-slate-900 hover:bg-slate-100 active:bg-slate-200"
          >
            <Share2 size={13} aria-hidden="true" />{" "}
            {view === "share_info" ? "Tutup share" : "Link & QR"}
          </button>
        </div>
      </div>

      <main className="mx-auto max-w-7xl px-4 pt-1">
        {errorMessage && (
          <div
            role="alert"
            className="mx-auto mb-4 max-w-2xl rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-center text-sm font-bold text-red-900"
          >
            {errorMessage}
          </div>
        )}

        {view === "share_info" && (
          <LdrSharePanel
            shareToken={draft.shareToken}
            expiresAt={draft.expiresAt}
            initialHasPin={draft.hasPin}
          />
        )}

        {view === "partner_booth" && !viewerLoading && !viewer.user ? (
          <div className="studio-panel mx-auto max-w-md space-y-4 p-7 text-center">
            <h1 className="text-xl font-extrabold text-slate-900">
              Masuk untuk melanjutkan foto bersama {creatorBadge}
            </h1>
            <p className="text-sm text-slate-700">
              Masuk gratis dengan Email atau Google untuk membuka Ghost Pose Guide dan
              menggabungkan foto Anda ke dalam bingkai yang sama.
            </p>
            <Link
              href={`/login?next=${encodeURIComponent(`/ldr/join/${shareToken}`)}`}
              className="flex min-h-11 w-full items-center justify-center rounded-xl bg-sky-700 px-4 text-sm font-bold text-white transition hover:bg-sky-800 active:bg-sky-900"
            >
              Masuk / Daftar Akun
            </Link>
          </div>
        ) : view === "partner_booth" ? (
          <div className="space-y-4">
            <div className="studio-panel mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div>
                <h1 className="text-sm font-extrabold text-slate-900">
                  Ghost Pose Guide: cocokkan pose dengan {creatorBadge}
                </h1>
                <p className="text-xs text-slate-700">
                  Potongan pose {creatorBadge} sudah tampil langsung di viewfinder kamera.
                  Atur Zoom, Posisi X/Y, Flip, dan Layer Depan/Belakang agar menyatu.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <User
                    size={12}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-600"
                  />
                  <input
                    value={partnerName}
                    maxLength={20}
                    onChange={(e) => setPartnerName(e.target.value)}
                    placeholder="Nama kamu..."
                    aria-label="Nama Orang B"
                    className="min-h-11 w-36 rounded-xl border border-slate-500 bg-white pl-7 pr-2.5 text-xs font-semibold text-slate-900 placeholder:text-slate-500"
                  />
                </div>
                <div className="relative">
                  <MapPin
                    size={12}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-600"
                  />
                  <input
                    value={partnerCity}
                    maxLength={20}
                    onChange={(e) => setPartnerCity(e.target.value)}
                    placeholder="Kota kamu..."
                    aria-label="Kota Orang B"
                    className="min-h-11 w-36 rounded-xl border border-slate-500 bg-white pl-7 pr-2.5 text-xs font-semibold text-slate-900 placeholder:text-slate-500"
                  />
                </div>
              </div>
            </div>

            <LdrCaptureBooth
              role="partner"
              layoutType={draft.layoutType}
              captureMode={draft.captureMode}
              themeBgId={draft.themeBgId}
              customBgUrl={draft.customBgSignedUrl}
              filterPreset={liveFilter}
              onFilterPresetChange={setLiveFilter}
              ghostCreatorSlots={draft.creatorSlots}
              canUseBokeh={viewer.canUseBokeh}
              submitting={submittingPartner}
              submitLabel="Simpan & Gabungkan di Final Studio"
              onSubmitSlots={handleCompletePartnerSlots}
            />
          </div>
        ) : null}

        {view === "final_editor" && (
          <LdrFinalEditor
            draft={draft}
            onDraftUpdated={(updated) => setDraft(updated)}
            onRetakePartner={() => setView("partner_booth")}
          />
        )}
      </main>
    </div>
  );
}
