import type { FrameStyle } from "@/types/photobooth";

/**
 * Fire-and-forget client telemetry for border/frame usage when a user exports a photo strip.
 * Never throws or blocks user downloads.
 */
export function trackFrameExportUsage(
  frameStyle: Pick<FrameStyle, "type" | "value" | "customOverlayUrl">,
  source: "solo" | "ldr",
  format: "png" | "gif" | "webm",
): void {
  if (typeof window === "undefined") return;
  try {
    const safeOverlay =
      frameStyle.customOverlayUrl && !frameStyle.customOverlayUrl.startsWith("data:")
        ? frameStyle.customOverlayUrl
        : frameStyle.customOverlayUrl
          ? "uploaded-custom-png"
          : null;

    void fetch("/api/analytics/frame-usage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        frameStyle: {
          type: frameStyle.type,
          value: frameStyle.value,
          customOverlayUrl: safeOverlay,
        },
        source,
        format,
      }),
    }).catch(() => undefined);
  } catch {
    // Ignore telemetry network errors.
  }
}
