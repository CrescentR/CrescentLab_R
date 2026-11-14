"use client";

import { ReactNode, createContext, useContext, useEffect, useState } from "react";
import { listPublicSettings } from "@/lib/api/publicSettings";
import {
  defaultSiteBranding,
  mergeBrandingSettings,
  resolveSiteBranding,
  type SiteBranding,
} from "@/lib/site-settings";

const SiteBrandingContext = createContext<SiteBranding>(defaultSiteBranding);

export function useSiteBranding(): SiteBranding {
  return useContext(SiteBrandingContext);
}

export function SiteBrandingProvider({ children }: { children: ReactNode }) {
  const [branding, setBranding] = useState<SiteBranding>(defaultSiteBranding);

  useEffect(() => {
    let active = true;

    async function refresh() {
      try {
        const response = await listPublicSettings();
        if (!active) return;
        setBranding(resolveSiteBranding(mergeBrandingSettings(response.settings)));
      } catch {
        if (!active) return;
        setBranding(defaultSiteBranding);
      }
    }

    void refresh();
    const onUpdated = () => void refresh();
    window.addEventListener("crescentlab-branding-updated", onUpdated);
    return () => {
      active = false;
      window.removeEventListener("crescentlab-branding-updated", onUpdated);
    };
  }, []);

  useEffect(() => {
    const url = branding.faviconUrl?.trim();
    if (!url) return;
    let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      document.head.appendChild(link);
    }
    if (link.href !== url) {
      link.href = url;
    }
  }, [branding.faviconUrl]);

  return <SiteBrandingContext.Provider value={branding}>{children}</SiteBrandingContext.Provider>;
}
