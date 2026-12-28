"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Camera, Hand, LayoutGrid, PenLine, SlidersHorizontal } from "lucide-react";
import SiteTopbar from "@/components/common/SiteTopbar";
import StudioPopover from "@/components/common/StudioPopover";
import CameraStage from "@/components/studio/CameraStage";
import CaptureControls from "@/components/studio/CaptureControls";
import FilterBar from "@/components/studio/FilterBar";
import GestureMagicPanel from "@/components/studio/GestureMagicPanel";
import PostPhotoEditor from "@/components/studio/PostPhotoEditor";
import SlotTray from "@/components/studio/SlotTray";
import StudioModeLobby from "@/components/studio/StudioModeLobby";
import { TEMPLATES } from "@/components/landing/TemplatesShowcase";
import { useCameraStream } from "@/hooks/useCameraStream";
import { closeAudioEngine } from "@/lib/audio/shutterSound";
import {
  FACETIME_REACTIONS,
  studioReactionEngine,
} from "@/lib/canvas/facetimeReactions";
import { FILTER_MAP } from "@/lib/canvas/filters";
import { isLayoutId, LAYOUTS } from "@/lib/canvas/layouts";
import { CAMERA_MODE_MAP, isCameraModeId } from "@/lib/studio/cameraModes";
import { DEFAULT_FRAME, usePhotoboothStore } from "@/store/usePhotoboothStore";
import type { CameraModeId, LayoutId } from "@/types/photobooth";

type SettingsTab = "kamera" | "filter" | "gesture";

const SETTINGS_TABS: Array<{ id: SettingsTab; label: string }> = [
  { id: "kamera", label: "Kamera" },
  { id: "filter", label: "Filter" },
  { id: "gesture", label: "Gestur" },
];

export default function StudioClient() {
  const router = useRouter();
  const params = useSearchParams();
  const cameraMode = usePhotoboothStore((s) => s.cameraMode);
  const layoutId = usePhotoboothStore((s) => s.layoutId);
  const slots = usePhotoboothStore((s) => s.slots);
  const step = usePhotoboothStore((s) => s.step);
  const setStep = usePhotoboothStore((s) => s.setStep);
  const enterCameraMode = usePhotoboothStore((s) => s.enterCameraMode);
  const deviceId = usePhotoboothStore((s) => s.selectedDeviceId);
  const timerSeconds = usePhotoboothStore((s) => s.timerSeconds);
  const captureMode = usePhotoboothStore((s) => s.captureMode);
  const filterId = usePhotoboothStore((s) => s.filterId);
  const gestureEnabled = usePhotoboothStore((s) => s.gesture.enabled);
  const blurIntensity = usePhotoboothStore((s) => s.gesture.blurIntensity);
  const setGesture = usePhotoboothStore((s) => s.setGesture);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("kamera");
  const settingsBtnRef = useRef<HTMLButtonElement>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const hydrated = useRef(false);

  // Hydrate from query params once:
  // - /studio (no params) -> opens Mode Lobby first so camera doesn't start until user picks a mode
  // - /studio?mode=... or ?layout=... or ?template=... -> enters that specific mode directly
  useEffect(() => {
    if (hydrated.current) return;
    hydrated.current = true;
    const s = usePhotoboothStore.getState();
    const modeParam = params.get("mode");
    const layoutParam = params.get("layout");
    const tplId = params.get("template");
    const tpl = TEMPLATES.find((t) => t.id === tplId);

    if (tpl) {
      s.enterCameraMode("photobooth", tpl.layout);
      s.setFilter(tpl.filter);
      s.setFrameStyle({
        ...DEFAULT_FRAME,
        type: tpl.frameType,
        value: tpl.frameValue,
        textColor: tpl.text,
        customOverlayUrl: null,
      });
      s.setCaption(tpl.caption);
      return;
    }

    if (isCameraModeId(modeParam)) {
      s.enterCameraMode(
        modeParam,
        isLayoutId(layoutParam) ? layoutParam : undefined,
      );
      return;
    }

    if (isLayoutId(layoutParam)) {
      s.enterCameraMode("photobooth", layoutParam);
      return;
    }

    s.setStep("lobby");
  }, [params]);

  // Camera stream only runs when actively shooting in "capture" step
  const camera = useCameraStream(videoRef, deviceId, step === "capture");

  useEffect(() => {
    return () => closeAudioEngine();
  }, []);

  const handleSelectMode = (modeId: CameraModeId, layoutOverride?: LayoutId) => {
    setSettingsOpen(false);
    enterCameraMode(modeId, layoutOverride);
    const qs = new URLSearchParams();
    qs.set("mode", modeId);
    if (layoutOverride) qs.set("layout", layoutOverride);
    router.replace(`/studio?${qs.toString()}`, { scroll: false });
  };

  const handleBackToLobby = () => {
    setSettingsOpen(false);
    setStep("lobby");
    router.replace("/studio", { scroll: false });
  };

  const activeModeSpec = CAMERA_MODE_MAP[cameraMode];
  const filledCount = slots.filter(Boolean).length;

  const statusLine = `Mode ${activeModeSpec.name} (${LAYOUTS[layoutId].name}) · Timer ${timerSeconds} dtk · ${
    captureMode === "auto" ? "Otomatis" : "Manual"
  } · Filter ${FILTER_MAP[filterId].name}`;

  return (
    <div className="studio-root relative min-h-screen">
      <SiteTopbar />

      {step === "lobby" ? (
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
          <StudioModeLobby
            initialBranchLayout={layoutId}
            hasSavedSession={filledCount > 0}
            savedModeId={cameraMode}
            savedFilledCount={filledCount}
            onSelectMode={handleSelectMode}
            onResumeSession={() => setStep("capture")}
          />
        </main>
      ) : (
        <>
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleBackToLobby}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-400 bg-white px-3.5 text-xs font-bold text-slate-900 transition hover:bg-slate-100"
              >
                <ArrowLeft size={15} aria-hidden="true" />
                <span>Ganti Mode</span>
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                    {activeModeSpec.name}
                  </h1>
                  <span className="rounded-md bg-slate-200 px-2 py-0.5 font-mono text-xs font-bold text-slate-900">
                    {LAYOUTS[layoutId].name}
                  </span>
                </div>
              </div>
            </div>

            <div
              className="flex gap-1 rounded-xl border border-slate-300 bg-white p-1"
              role="tablist"
              aria-label="Tahap"
            >
              <button
                type="button"
                role="tab"
                aria-selected={step === "capture"}
                onClick={() => setStep("capture")}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-4 text-sm font-bold transition ${
                  step === "capture"
                    ? "bg-slate-900 text-white"
                    : "text-slate-900 hover:bg-slate-100 active:bg-slate-200"
                }`}
              >
                <Camera size={15} aria-hidden="true" /> Kamera
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={step === "edit"}
                onClick={() => {
                  setSettingsOpen(false);
                  setStep("edit");
                }}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-4 text-sm font-bold transition ${
                  step === "edit"
                    ? "bg-slate-900 text-white"
                    : "text-slate-900 hover:bg-slate-100 active:bg-slate-200"
                }`}
              >
                <PenLine size={15} aria-hidden="true" /> Editor
              </button>
            </div>
          </div>

          <main className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
            {step === "capture" ? (
              <>
                <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
                  <div className="min-w-0 space-y-4">
                    <CameraStage
                      videoRef={videoRef}
                      camera={camera}
                      statusLine={statusLine}
                      actionExtra={
                        <>
                          {cameraMode === "photobooth" && (
                            <button
                              type="button"
                              onClick={handleBackToLobby}
                              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-600 bg-white px-3.5 text-xs font-bold text-slate-900 transition hover:bg-slate-100"
                            >
                              <LayoutGrid size={15} aria-hidden="true" />
                              <span>Ubah Cut ({LAYOUTS[layoutId].slots.length}x)</span>
                            </button>
                          )}

                          <button
                            ref={settingsBtnRef}
                            type="button"
                            aria-expanded={settingsOpen}
                            aria-controls="studio-settings-popup"
                            onClick={() => setSettingsOpen((open) => !open)}
                            className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-bold transition ${
                              settingsOpen
                                ? "border-slate-900 bg-slate-900 text-white"
                                : "border-slate-600 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
                            }`}
                          >
                            <SlidersHorizontal size={16} aria-hidden="true" />
                            <span>Pengaturan</span>
                          </button>
                        </>
                      }
                    />

                    {/* Bar fokus khusus Mode Trend FotoKitaBlur: hanya slider blur & toggle Peace */}
                    {cameraMode === "fotokita-blur" && (
                      <section
                        aria-label="Kontrol FotoKitaBlur"
                        className="studio-panel flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                      >
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            aria-pressed={gestureEnabled}
                            onClick={() =>
                              setGesture({ enabled: !gestureEnabled, peaceMode: "blur" })
                            }
                            className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition ${
                              gestureEnabled
                                ? "border-sky-800 bg-sky-700 text-white"
                                : "border-slate-600 bg-white text-slate-900"
                            }`}
                          >
                            <Hand size={15} aria-hidden="true" />
                            <span>{gestureEnabled ? "Sensor Peace: Aktif" : "Aktifkan Peace"}</span>
                          </button>
                          <p className="text-xs font-semibold text-slate-700">
                            Angkat gestur <strong>Peace (2 jari)</strong> di depan kamera untuk
                            memburamkan layar.
                          </p>
                        </div>

                        <div className="flex min-w-[210px] items-center gap-3">
                          <label
                            htmlFor="quick-blur-slider"
                            className="shrink-0 text-xs font-extrabold text-slate-800"
                          >
                            Blur {blurIntensity}%
                          </label>
                          <input
                            id="quick-blur-slider"
                            type="range"
                            min={20}
                            max={100}
                            value={blurIntensity}
                            onChange={(e) =>
                              setGesture({ blurIntensity: Number(e.target.value) })
                            }
                            className="range-studio w-full"
                          />
                        </div>
                      </section>
                    )}

                    {/* Bar fokus khusus Mode Trend FaceTime Reactions: pemicu cepat 8 efek */}
                    {cameraMode === "facetime-reactions" && (
                      <section
                        aria-label="Efek Reaksi FaceTime"
                        className="studio-panel space-y-2.5 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-900">
                            Buat gestur tangan di kamera atau klik efek untuk memicu langsung:
                          </span>
                          <span className="font-mono text-[11px] font-bold text-sky-800">
                            Ikut terekam saat dijepret
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {FACETIME_REACTIONS.map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() =>
                                studioReactionEngine.trigger(r.id, { x: 0.5, y: 0.55 })
                              }
                              className="flex min-h-11 flex-col justify-center rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-left transition hover:border-slate-600 hover:bg-slate-100"
                            >
                              <span className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                                <span
                                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                                  style={{ background: r.accentColor }}
                                  aria-hidden="true"
                                />
                                <span className="truncate">{r.label}</span>
                              </span>
                              <span className="truncate text-[10px] font-semibold text-slate-600">
                                {r.gestureHint}
                              </span>
                            </button>
                          ))}
                        </div>
                      </section>
                    )}
                  </div>

                  <div className="min-w-0">
                    <SlotTray compactLayoutSwitch />
                  </div>
                </div>

                <StudioPopover
                  id="studio-settings-popup"
                  open={settingsOpen}
                  onClose={() => setSettingsOpen(false)}
                  triggerRef={settingsBtnRef}
                  title={`Pengaturan ${activeModeSpec.name}`}
                  subtitle="Sesuaikan kamera, warna, atau bantuan gestur bila diperlukan"
                >
                  <div
                    role="tablist"
                    aria-label="Kategori pengaturan booth"
                    className="mb-4 grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1"
                  >
                    {SETTINGS_TABS.map((t) => {
                      const active = settingsTab === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setSettingsTab(t.id)}
                          className={`min-h-11 rounded-lg px-2 text-xs font-bold transition ${
                            active
                              ? "bg-white text-slate-900 shadow-xs"
                              : "text-slate-700 hover:text-slate-900"
                          }`}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>

                  {settingsTab === "kamera" && <CaptureControls camera={camera} bare />}
                  {settingsTab === "filter" && <FilterBar tone="light" hideHeading />}
                  {settingsTab === "gesture" && <GestureMagicPanel bare />}
                </StudioPopover>
              </>
            ) : (
              <PostPhotoEditor />
            )}
          </main>
        </>
      )}
    </div>
  );
}
