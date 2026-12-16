"use client";

import { useEffect, useState, type RefObject } from "react";

export type CameraStatus = "idle" | "starting" | "ready" | "error";

export interface CameraInfo {
  devices: MediaDeviceInfo[];
  status: CameraStatus;
  error: string | null;
  activeDeviceId: string | null;
}

function describeError(e: unknown): string {
  const name = e instanceof DOMException || e instanceof Error ? e.name : "";
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      return "Izin kamera ditolak. Izinkan akses kamera di browser, atau gunakan Upload dari Galeri.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "Kamera tidak ditemukan. Gunakan Upload dari Galeri atau Foto Demo.";
    case "NotReadableError":
      return "Kamera sedang dipakai aplikasi lain.";
    default:
      return "Kamera tidak dapat dijalankan di perangkat ini.";
  }
}

/**
 * WebRTC camera hook. Stops every MediaStreamTrack and detaches the stream
 * on device change, when `enabled` turns false and on unmount.
 */
export function useCameraStream(
  videoRef: RefObject<HTMLVideoElement | null>,
  deviceId: string | null,
  enabled: boolean,
): CameraInfo {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [activeDeviceId, setActiveDeviceId] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    const video = videoRef.current;

    const stop = () => {
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
      if (video) {
        video.pause();
        video.srcObject = null;
      }
    };

    const start = async () => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setStatus("error");
        setError("Browser/koneksi ini tidak mendukung kamera (butuh HTTPS atau localhost).");
        return;
      }
      setStatus("starting");
      setError(null);
      const base: MediaTrackConstraints = { width: { ideal: 1280 }, height: { ideal: 720 } };
      try {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: deviceId ? { ...base, deviceId: { exact: deviceId } } : { ...base, facingMode: "user" },
            audio: false,
          });
        } catch (e) {
          if (deviceId && e instanceof DOMException && e.name === "OverconstrainedError") {
            stream = await navigator.mediaDevices.getUserMedia({ video: base, audio: false });
          } else {
            throw e;
          }
        }
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          stream = null;
          return;
        }
        if (video) {
          video.srcObject = stream;
          video.muted = true;
          await video.play().catch(() => undefined);
        }
        if (cancelled) {
          stop();
          return;
        }
        const track = stream.getVideoTracks()[0];
        setActiveDeviceId(track?.getSettings().deviceId ?? null);
        const list = await navigator.mediaDevices.enumerateDevices();
        if (!cancelled) {
          setDevices(list.filter((d) => d.kind === "videoinput"));
          setStatus("ready");
        }
      } catch (e) {
        if (cancelled) return;
        stop();
        setStatus("error");
        setError(describeError(e));
      }
    };

    void start();

    return () => {
      cancelled = true;
      stop();
      setStatus("idle");
    };
  }, [videoRef, deviceId, enabled]);

  return { devices, status, error, activeDeviceId };
}
