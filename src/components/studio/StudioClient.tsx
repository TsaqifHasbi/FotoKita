"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Camera, Hand, PenLine, SlidersHorizontal } from "lucide-react";
import SiteTopbar from "@/components/common/SiteTopbar";
import StudioPopover from "@/components/common/StudioPopover";
import CameraStage from "@/components/studio/CameraStage";
import CaptureControls from "@/components/studio/CaptureControls";
import FilterBar from "@/components/studio/FilterBar";
import GestureMagicPanel from "@/components/studio/GestureMagicPanel";
import PostPhotoEditor from "@/components/studio/PostPhotoEditor";
import SlotTray from "@/components/studio/SlotTray";
import { TEMPLATES } from "@/components/landing/TemplatesShowcase";
import { useCameraStream } from "@/hooks/useCameraStream";
import { closeAudioEngine } from "@/lib/audio/shutterSound";
import { FILTER_MAP } from "@/lib/canvas/filters";
import { isLayoutId } from "@/lib/canvas/layouts";
import { usePhotoboothStore } from "@/store/usePhotoboothStore";

type SettingsTab = "kamera" | "filter" | "gesture";

const SETTINGS_TABS: Array<{ id: SettingsTab; label: string }> = [
  { id: "kamera", label: "Kamera" },
  { id: "filter", label: "Filter" },
  { id: "gesture", label: "Gesture Magic" },
];

export default function StudioClient() {
  const params = useSearchParams();
  const step = usePhotoboothStore((s) => s.step);
  const setStep = usePhotoboothStore((s) => s.setStep);
  const deviceId = usePhotoboothStore((s) => s.selectedDeviceId);
  const timerSeconds = usePhotoboothStore((s) => s.timerSeconds);
  const captureMode = usePhotoboothStore((s) => s.captureMode);
  const filterId = usePhotoboothStore((s) => s.filterId);
  const gestureEnabled = usePhotoboothStore((s) => s.gesture.enabled);
  const peaceMode = usePhotoboothStore((s) => s.gesture.peaceMode);
  const setGesture = usePhotoboothStore((s) => s.setGesture);

  const cyclePeaceMode = () => {
    const order = ["facetime", "blur", "shutter"] as const;
    const idx = order.indexOf(peaceMode);
    const next = order[(idx + 1) % order.length];
    setGesture({ peaceMode: next });
  };

  const peaceModeShortLabel =
    peaceMode === "facetime"
      ? "Peace: Balon FaceTime"
      : peaceMode === "blur"
        ? "Peace: Blur Layar"
        : "Peace: Auto Foto";

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("kamera");
  const settingsBtnRef = useRef<HTMLButtonElement>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const hydrated = useRef(false);

  // Hydrate from query params once (layout / template / mode)
  useEffect(() => {
    if (hydrated.current) return;
    hydrated.current = true;
    const s = usePhotoboothStore.getState();
    const layout = params.get("layout");
    const tplId = params.get("template");
    const tpl = TEMPLATES.find((t) => t.id === tplId);
    if (tpl) {
      s.setLayout(tpl.layout);
      s.setFilter(tpl.filter);
      s.setFrameStyle({ type: tpl.frameType, value: tpl.frameValue, textColor: tpl.text, customOverlayUrl: null });
      s.setCaption(tpl.caption);
    } else if (isLayoutId(layout)) {
      s.setLayout(layout);
    }
    s.setStep("capture");
  }, [params]);

  const camera = useCameraStream(videoRef, deviceId, step === "capture");

  useEffect(() => {
    return () => closeAudioEngine();
  }, []);

  const statusLine = `Timer ${timerSeconds} dtk · ${
    captureMode === "auto" ? "Otomatis" : "Manual"
  } · Filter ${FILTER_MAP[filterId].name} · Gesture ${gestureEnabled ? "aktif" : "nonaktif"}`;

  return (
    <div className="studio-root relative min-h-screen">
      <SiteTopbar />
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <h1 className="text-xl font-extrabold tracking-tight text-slate-900">Solo Booth</h1>
        <div className="flex gap-1 rounded-xl border border-slate-300 bg-white p-1" role="tablist" aria-label="Tahap">
          <button
            type="button"
            role="tab"
            aria-selected={step === "capture"}
            onClick={() => setStep("capture")}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-4 text-sm font-bold transition ${step === "capture" ? "bg-slate-900 text-white" : "text-slate-900 hover:bg-slate-100 active:bg-slate-200"}`}
          >
            <Camera size={15} aria-hidden="true" /> Foto
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={step === "edit"}
            onClick={() => {
              setSettingsOpen(false);
              setStep("edit");
            }}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-4 text-sm font-bold transition ${step === "edit" ? "bg-slate-900 text-white" : "text-slate-900 hover:bg-slate-100 active:bg-slate-200"}`}
          >
            <PenLine size={15} aria-hidden="true" /> Editor
          </button>
        </div>
      </div>

      <main className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
        {step === "capture" ? (
          <>
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="min-w-0">
                <CameraStage
                  videoRef={videoRef}
                  camera={camera}
                  statusLine={statusLine}
                  actionExtra={
                    <>
                      <button
                        type="button"
                        aria-pressed={gestureEnabled}
                        onClick={() => setGesture({ enabled: !gestureEnabled })}
                        className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-bold transition ${
                          gestureEnabled
                            ? "border-sky-800 bg-sky-700 text-white hover:bg-sky-800"
                            : "border-slate-600 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200"
                        }`}
                      >
                        <Hand size={16} aria-hidden="true" />
                        <span>{gestureEnabled ? "Gesture: Aktif" : "Gesture Magic"}</span>
                      </button>
                      {gestureEnabled && (
                        <button
                          type="button"
                          onClick={cyclePeaceMode}
                          title="Klik untuk ganti aksi gestur Peace (Balon FaceTime / Blur Layar / Auto Foto)"
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-600 bg-white px-3.5 text-xs font-bold text-slate-900 transition hover:bg-slate-100 active:bg-slate-200"
                        >
                          <span>{peaceModeShortLabel}</span>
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
              </div>

              <div className="min-w-0">
                <SlotTray />
              </div>
            </div>

            <StudioPopover
              id="studio-settings-popup"
              open={settingsOpen}
              onClose={() => setSettingsOpen(false)}
              triggerRef={settingsBtnRef}
              title="Pengaturan Booth"
              subtitle="Perubahan langsung terlihat pada pratinjau kamera"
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
    </div>
  );
}
