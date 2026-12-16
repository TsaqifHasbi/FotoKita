"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ImagePlus,
  Lock,
  MapPin,
  SplitSquareHorizontal,
  User,
} from "lucide-react";
import SiteTopbar from "@/components/common/SiteTopbar";
import LdrCaptureBooth, {
  type LocalCapturedLdrSlot,
} from "@/components/ldr/LdrCaptureBooth";
import LdrSharePanel from "@/components/ldr/LdrSharePanel";
import { usePublicAssets, useViewer } from "@/hooks/useViewer";
import { LAYOUTS } from "@/lib/canvas/layouts";
import { savePinGrant, uploadLdrImageBlob } from "@/lib/ldr/clientHelpers";
import { LDR_THEMES } from "@/lib/ldr/themes";
import { isProExclusiveTheme } from "@/lib/saas/plans";
import { DEFAULT_FRAME } from "@/store/usePhotoboothStore";
import type {
  LdrCaptureMode,
  LdrDraftDTO,
  LdrLayoutId,
  LdrSlotRecord,
  LdrThemeId,
} from "@/types/ldr";
import type { FilterId } from "@/types/photobooth";

const LDR_LAYOUT_OPTIONS: Array<{ id: LdrLayoutId; badge: string }> = [
  { id: "4-cut", badge: "4 Slot Vertikal" },
  { id: "2x2-grid", badge: "4 Slot Grid" },
  { id: "3-cut", badge: "3 Slot Ringkas" },
];

export default function LdrCreatePage() {
  const { viewer, loading: viewerLoading } = useViewer();
  const { assets } = usePublicAssets();

  const [phase, setPhase] = useState<"setup" | "capture" | "share">("setup");

  const [creatorName, setCreatorName] = useState("");
  const [creatorCity, setCreatorCity] = useState("");
  const [initialPin, setInitialPin] = useState("");

  const [layoutType, setLayoutType] = useState<LdrLayoutId>("4-cut");
  const [captureMode, setCaptureMode] = useState<LdrCaptureMode>("cutout");
  const [themeBgId, setThemeBgId] = useState<LdrThemeId>("cozy-cafe");
  const [customBgBlob, setCustomBgBlob] = useState<Blob | null>(null);
  const [customBgPreviewUrl, setCustomBgPreviewUrl] = useState<string | null>(null);
  const [selectedCatalogBgUrl, setSelectedCatalogBgUrl] = useState<string | null>(null);
  const [filterPreset, setFilterPreset] = useState<FilterId>("korean-glow");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdDraft, setCreatedDraft] = useState<LdrDraftDTO | null>(null);

  const bgFileRef = useRef<HTMLInputElement>(null);

  const catalogBackgrounds = useMemo(
    () => assets.filter((a) => a.type === "ldr_background"),
    [assets],
  );

  useEffect(() => {
    return () => {
      if (customBgPreviewUrl) URL.revokeObjectURL(customBgPreviewUrl);
    };
  }, [customBgPreviewUrl]);

  const handleCustomBgSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!viewer.canUploadCustomAssets) {
      setError("Upload background custom khusus pelanggan FotoKita Pro.");
      return;
    }
    if (customBgPreviewUrl) URL.revokeObjectURL(customBgPreviewUrl);
    const preview = URL.createObjectURL(file);
    setCustomBgBlob(file);
    setCustomBgPreviewUrl(preview);
    setSelectedCatalogBgUrl(null);
    setThemeBgId("custom");
    setError(null);
  };

  const handleProceedToStudio = () => {
    if (initialPin && !/^\d{4}$/.test(initialPin)) {
      setError("Jika diisi, PIN harus terdiri dari tepat 4 angka.");
      return;
    }
    if (themeBgId === "custom" && !customBgBlob && !selectedCatalogBgUrl) {
      setError("Pilih file gambar terlebih dahulu untuk background custom.");
      return;
    }
    if (themeBgId !== "custom" && isProExclusiveTheme(themeBgId) && !viewer.canUseProAssets) {
      setError("Tema LDR eksklusif tersebut khusus pelanggan FotoKita Pro.");
      return;
    }
    setError(null);
    setPhase("capture");
  };

  const handleSaveCreatorDraft = async (captured: LocalCapturedLdrSlot[]) => {
    setSubmitting(true);
    setError(null);
    try {
      let customBgPath: string | null = null;
      if (themeBgId === "custom" && customBgBlob) {
        const bgUploaded = await uploadLdrImageBlob(customBgBlob, "bg");
        customBgPath = bgUploaded.storagePath;
      }

      const uploadedSlots: LdrSlotRecord[] = await Promise.all(
        captured.map(async (slot) => {
          const uploaded = await uploadLdrImageBlob(slot.blob, "creator");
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
            bokehAmount: viewer.canUseBokeh ? slot.bokehAmount : 0,
          };
        }),
      );

      const selectedThemeDef = LDR_THEMES.find((t) => t.id === themeBgId);
      const defaultFrame = selectedThemeDef
        ? {
            ...DEFAULT_FRAME,
            type: "solid" as const,
            value: selectedThemeDef.defaultFrameColor,
            textColor: selectedThemeDef.defaultTextColor,
          }
        : { ...DEFAULT_FRAME };

      const res = await fetch("/api/ldr/drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          layoutType,
          captureMode,
          themeBgId,
          customBgPath,
          filterPreset,
          pin: initialPin || null,
          creatorSlots: uploadedSlots,
          editorState: {
            creatorName: creatorName.trim(),
            creatorCity: creatorCity.trim(),
            partnerName: "",
            partnerCity: "",
            caption: creatorName.trim()
              ? `${creatorName.trim()} ♥ ...`
              : "Miles Apart, Hearts Together",
            showTimestamp: true,
            brightness: 0,
            contrast: 0,
            frameStyle: defaultFrame,
            stickers: [],
            catalogBgUrl: selectedCatalogBgUrl,
          },
        }),
      });

      const json = (await res.json()) as {
        draft?: LdrDraftDTO;
        pinGrant?: string | null;
        error?: string;
      };
      if (!res.ok || !json.draft) {
        throw new Error(json.error || "Gagal menyimpan draft LDR.");
      }

      if (json.pinGrant) {
        savePinGrant(json.draft.shareToken, json.pinGrant);
      }
      setCreatedDraft(json.draft);
      setPhase("share");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan draft.");
    } finally {
      setSubmitting(false);
    }
  };

  if (viewerLoading) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] text-slate-900">
        <SiteTopbar />
        <main className="mx-auto max-w-xl px-4 py-20 text-center">
          <p role="status" className="text-sm font-bold text-slate-700">
            Memeriksa sesi akun FotoKita...
          </p>
        </main>
      </div>
    );
  }

  if (!viewer.user) {
    return (
      <div className="min-h-screen bg-[#F6F7F9] text-slate-900">
        <SiteTopbar />
        <main className="mx-auto max-w-lg px-4 py-14">
          <div className="rounded-2xl border border-slate-300 bg-white p-6 sm:p-8">
            <h1 className="text-2xl font-extrabold text-slate-900">
              Masuk untuk Membuat Draft LDR
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              Kolaborasi Async LDR menyimpan potongan foto transparan Anda secara privat agar
              pasangan dapat melanjutkan foto kapan saja. Masuk gratis untuk masa aktif draft 3
              hari, atau gunakan FotoKita Pro untuk masa aktif 7 hari dan tema eksklusif.
            </p>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <Link
                href="/login?next=/ldr/create"
                className="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-sky-700 px-4 text-sm font-bold text-white transition hover:bg-sky-800"
              >
                Masuk / Daftar Gratis
              </Link>
              <Link
                href="/studio"
                className="flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-100"
              >
                Solo Booth (Guest)
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (phase === "setup") {
    const retentionDays = viewer.ldrExpiryHours === 168 ? "7 hari" : "3 hari";
    return (
      <div className="min-h-screen bg-[#F6F7F9] text-slate-900">
        <SiteTopbar />

        <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-700">
              Masa simpan draft akun Anda:{" "}
              <span className="rounded-md bg-sky-100 px-2 py-0.5 font-extrabold text-sky-900">
                {retentionDays} ({viewer.tier.toUpperCase()})
              </span>
            </p>
            <Link href="/ldr" className="inline-flex min-h-11 items-center text-sm font-bold text-sky-800 underline">
              Punya kode draft dari pasangan? Gabung di sini
            </Link>
          </div>

          <div className="mt-4 rounded-2xl border border-slate-300 bg-white p-6 sm:p-8">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Buat Draft Foto LDR (Orang A)
            </h1>
            <p className="mt-1.5 text-sm text-slate-700">
              Potret bagianmu sekarang dengan penghapus background otomatis di browser, lalu
              bagikan link atau QR ke pasangan untuk dilanjutkan dalam {retentionDays}.
            </p>

            {/* 1. Layout Selection */}
            <div className="mt-7">
              <h2 className="text-sm font-extrabold text-slate-900">1. Pilih Layout Strip</h2>
              <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
                {LDR_LAYOUT_OPTIONS.map((opt) => {
                  const spec = LAYOUTS[opt.id];
                  const active = layoutType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLayoutType(opt.id)}
                      className={`rounded-2xl border p-4 text-left transition ${
                        active
                          ? "border-sky-700 bg-sky-50 ring-2 ring-sky-200"
                          : "border-slate-300 bg-white hover:border-sky-600"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-extrabold text-slate-900">{spec.name}</span>
                        <span className="rounded-md bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-900">
                          {opt.badge}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{spec.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Mode Cutout vs Split Screen */}
            <div className="mt-7">
              <h2 className="text-sm font-extrabold text-slate-900">2. Mode Penggabungan</h2>
              <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setCaptureMode("cutout")}
                  className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                    captureMode === "cutout"
                      ? "border-sky-700 bg-sky-50 ring-2 ring-sky-200"
                      : "border-slate-300 bg-white hover:border-sky-600"
                  }`}
                >
                  <div>
                    <p className="font-extrabold text-slate-900">
                      Cutout Menyatu (Hapus Background)
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Menghapus latar ruangan secara lokal via MediaPipe SelfieSegmenter dengan
                      edge feathering halus.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setCaptureMode("split")}
                  className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                    captureMode === "split"
                      ? "border-sky-700 bg-sky-50 ring-2 ring-sky-200"
                      : "border-slate-300 bg-white hover:border-sky-600"
                  }`}
                >
                  <SplitSquareHorizontal
                    size={18}
                    aria-hidden="true"
                    className="mt-0.5 shrink-0 text-sky-800"
                  />
                  <div>
                    <p className="font-extrabold text-slate-900">Split Screen Biasa</p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Tanpa hapus background, bingkai terbagi dua sisi kiri dan kanan secara
                      proporsional.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* 3. Theme Background Selection */}
            <div className="mt-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-slate-900">
                  3. Pilih Tema Background Bersama
                </h2>
                {viewer.canUploadCustomAssets ? (
                  <>
                    <button
                      type="button"
                      onClick={() => bgFileRef.current?.click()}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-sky-700 bg-sky-50 px-3.5 text-xs font-extrabold text-sky-900 transition hover:bg-sky-100"
                    >
                      <ImagePlus size={14} aria-hidden="true" />
                      <span>Upload Background Custom</span>
                    </button>
                    <input
                      ref={bgFileRef}
                      type="file"
                      accept="image/png,image/webp,image/jpeg"
                      hidden
                      onChange={handleCustomBgSelect}
                    />
                  </>
                ) : (
                  <Link
                    href="/pricing"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-amber-400 bg-amber-50 px-3.5 text-xs font-extrabold text-amber-900 hover:bg-amber-100"
                  >
                    <Lock size={13} aria-hidden="true" />
                    <span>Upload Background Sendiri (Pro)</span>
                  </Link>
                )}
              </div>

              <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
                {LDR_THEMES.map((theme) => {
                  const proOnly = isProExclusiveTheme(theme.id);
                  const locked = proOnly && !viewer.canUseProAssets;
                  const active = themeBgId === theme.id && !selectedCatalogBgUrl;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => {
                        if (locked) {
                          setError(
                            `Tema "${theme.name}" khusus pelanggan FotoKita Pro. Upgrade di halaman Harga & Pro untuk membukanya.`,
                          );
                          return;
                        }
                        setError(null);
                        setSelectedCatalogBgUrl(null);
                        setThemeBgId(theme.id);
                      }}
                      className={`overflow-hidden rounded-2xl border p-3 text-left transition ${
                        active
                          ? "border-sky-700 bg-sky-50 ring-2 ring-sky-200"
                          : "border-slate-300 bg-white hover:border-sky-600"
                      }`}
                    >
                      <div
                        className="relative h-20 w-full rounded-xl ring-1 ring-black/10"
                        style={{ background: theme.swatch }}
                      >
                        {proOnly && (
                          <span className="absolute right-2 top-2 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                            {locked ? "PRO (Terkunci)" : "PRO"}
                          </span>
                        )}
                      </div>
                      <p className="mt-2.5 text-sm font-extrabold text-slate-900">{theme.name}</p>
                      <p className="text-xs text-slate-600">{theme.subtitle}</p>
                    </button>
                  );
                })}

                {catalogBackgrounds.map((bg) => {
                  const locked = bg.is_premium && !viewer.canUseProAssets;
                  const active =
                    themeBgId === "custom" && selectedCatalogBgUrl === bg.file_url;
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => {
                        if (locked) {
                          setError(
                            `Background "${bg.name}" khusus pelanggan FotoKita Pro.`,
                          );
                          return;
                        }
                        setError(null);
                        setCustomBgBlob(null);
                        setSelectedCatalogBgUrl(bg.file_url);
                        setThemeBgId("custom");
                      }}
                      className={`overflow-hidden rounded-2xl border p-3 text-left transition ${
                        active
                          ? "border-sky-700 bg-sky-50 ring-2 ring-sky-200"
                          : "border-slate-300 bg-white hover:border-sky-600"
                      }`}
                    >
                      <div className="relative h-20 w-full overflow-hidden rounded-xl bg-slate-100">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={bg.file_url}
                          alt={bg.name}
                          width={240}
                          height={80}
                          className="h-full w-full object-cover"
                        />
                        {bg.is_premium && (
                          <span className="absolute right-2 top-2 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                            PRO
                          </span>
                        )}
                      </div>
                      <p className="mt-2.5 text-sm font-extrabold text-slate-900">{bg.name}</p>
                      <p className="text-xs text-slate-600">Katalog: {bg.category}</p>
                    </button>
                  );
                })}

                {customBgPreviewUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCatalogBgUrl(null);
                      setThemeBgId("custom");
                    }}
                    className={`overflow-hidden rounded-2xl border p-3 text-left transition ${
                      themeBgId === "custom" && !selectedCatalogBgUrl
                        ? "border-sky-700 bg-sky-50 ring-2 ring-sky-200"
                        : "border-slate-300 bg-white hover:border-sky-600"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={customBgPreviewUrl}
                      alt="Background custom Anda"
                      width={240}
                      height={80}
                      className="h-20 w-full rounded-xl object-cover"
                    />
                    <p className="mt-2.5 text-sm font-extrabold text-slate-900">
                      Background Custom
                    </p>
                    <p className="text-xs text-slate-600">Gambar unggahan sendiri</p>
                  </button>
                )}
              </div>
            </div>

            {/* 4. Optional Identity & PIN */}
            <div className="mt-7 grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="ldr-creator-name"
                  className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-800"
                >
                  <User size={12} aria-hidden="true" />
                  <span>Nama Kamu (Opsional)</span>
                </label>
                <input
                  id="ldr-creator-name"
                  value={creatorName}
                  maxLength={20}
                  onChange={(e) => setCreatorName(e.target.value)}
                  placeholder="Contoh: Rani"
                  className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3.5 text-sm font-semibold text-slate-900 placeholder:text-slate-500"
                />
              </div>
              <div>
                <label
                  htmlFor="ldr-creator-city"
                  className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-800"
                >
                  <MapPin size={12} aria-hidden="true" />
                  <span>Kota Kamu (Opsional)</span>
                </label>
                <input
                  id="ldr-creator-city"
                  value={creatorCity}
                  maxLength={20}
                  onChange={(e) => setCreatorCity(e.target.value)}
                  placeholder="Contoh: Jakarta"
                  className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3.5 text-sm font-semibold text-slate-900 placeholder:text-slate-500"
                />
              </div>
              <div>
                <label
                  htmlFor="ldr-initial-pin"
                  className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-800"
                >
                  <Lock size={12} aria-hidden="true" />
                  <span>PIN 4 Digit (Opsional)</span>
                </label>
                <input
                  id="ldr-initial-pin"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={initialPin}
                  onChange={(e) =>
                    setInitialPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                  }
                  placeholder="Contoh: 1234"
                  className="min-h-11 w-full rounded-xl border border-slate-500 bg-white px-3.5 text-sm font-bold tracking-widest text-slate-900 placeholder:text-slate-500"
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-bold text-red-900"
              >
                <span>{error}</span>
                {!viewer.canUseProAssets && (
                  <Link href="/pricing" className="inline-flex min-h-11 items-center underline">
                    Lihat FotoKita Pro
                  </Link>
                )}
              </div>
            )}

              <button
                type="button"
                onClick={handleProceedToStudio}
                className="mt-7 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-700 px-6 text-base font-bold text-white transition hover:bg-sky-800 active:bg-sky-900"
              >
                <span>Masuk ke studio kamera Orang A</span>
              </button>
          </div>
        </main>
      </div>
    );
  }

  const activePreviewBgUrl = selectedCatalogBgUrl ?? customBgPreviewUrl;

  return (
    <div className="studio-root min-h-screen pb-16">
      <SiteTopbar />
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4">
        <button
          type="button"
          onClick={() => (phase === "capture" ? setPhase("setup") : setPhase("capture"))}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-600 bg-white px-3.5 text-xs font-bold text-slate-900 hover:bg-slate-100 active:bg-slate-200"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          <span>{phase === "capture" ? "Ubah tema & layout" : "Kembali ke kamera"}</span>
        </button>
        <span className="rounded-md bg-slate-200 px-3 py-1 text-xs font-bold text-slate-900">
          FotoKita Async LDR · {LAYOUTS[layoutType].name}
        </span>
      </div>

      <main className="mx-auto max-w-7xl px-4 pt-2">
        {error && (
          <div
            role="alert"
            className="mx-auto mb-4 max-w-2xl rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-center text-sm font-bold text-red-900"
          >
            {error}
          </div>
        )}

        {phase === "capture" ? (
          <LdrCaptureBooth
            key={layoutType}
            role="creator"
            layoutType={layoutType}
            captureMode={captureMode}
            onCaptureModeChange={setCaptureMode}
            themeBgId={themeBgId}
            customBgUrl={activePreviewBgUrl}
            filterPreset={filterPreset}
            onFilterPresetChange={setFilterPreset}
            canUseBokeh={viewer.canUseBokeh}
            submitting={submitting}
            submitLabel="Simpan Draft & Buat Link Share"
            onSubmitSlots={handleSaveCreatorDraft}
            onBack={() => setPhase("setup")}
          />
        ) : (
          createdDraft && (
            <LdrSharePanel
              shareToken={createdDraft.shareToken}
              expiresAt={createdDraft.expiresAt}
              initialHasPin={createdDraft.hasPin}
            />
          )
        )}
      </main>
    </div>
  );
}
