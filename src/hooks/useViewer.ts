"use client";

import { useCallback, useEffect, useState } from "react";
import type { AssetRecord, ViewerEntitlements } from "@/types/saas";

const GUEST_DEFAULT: ViewerEntitlements = {
  tier: "guest",
  user: null,
  includeWatermark: true,
  canUseLdr: false,
  canUseProAssets: false,
  canUseBokeh: false,
  canUploadCustomAssets: false,
  canExportLiveMoment: false,
  ldrExpiryHours: 72,
  isAdmin: false,
};

export function useViewer() {
  const [viewer, setViewer] = useState<ViewerEntitlements>(GUEST_DEFAULT);
  const [loading, setLoading] = useState(true);
  const [allowDevMock, setAllowDevMock] = useState(false);
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        viewer?: ViewerEntitlements;
        allowDevMock?: boolean;
        supabaseConfigured?: boolean;
      };
      if (json.viewer) setViewer(json.viewer);
      setAllowDevMock(Boolean(json.allowDevMock));
      setSupabaseConfigured(Boolean(json.supabaseConfigured));
    } catch {
      // Keep guest fallback on transient network failure.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok || !active) return;
        const json = (await res.json()) as {
          viewer?: ViewerEntitlements;
          allowDevMock?: boolean;
          supabaseConfigured?: boolean;
        };
        if (!active) return;
        if (json.viewer) setViewer(json.viewer);
        setAllowDevMock(Boolean(json.allowDevMock));
        setSupabaseConfigured(Boolean(json.supabaseConfigured));
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    await refresh();
  }, [refresh]);

  return {
    viewer,
    loading,
    allowDevMock,
    supabaseConfigured,
    refresh,
    logout,
    setViewer,
  };
}

export function usePublicAssets() {
  const [assets, setAssets] = useState<AssetRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/assets", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) return;
        const json = (await r.json()) as { assets?: AssetRecord[] };
        if (active && Array.isArray(json.assets)) {
          setAssets(json.assets);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { assets, loading };
}
