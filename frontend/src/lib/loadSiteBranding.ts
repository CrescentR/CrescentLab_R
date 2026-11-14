import { listPublicSettings } from "@/lib/api/settings";
import { brandingSettingRows, mergeBrandingSettings, resolveSiteBranding, type SiteBranding } from "@/lib/site-settings";

export async function loadSiteBranding(): Promise<SiteBranding> {
  try {
    const response = await listPublicSettings();
    return resolveSiteBranding(mergeBrandingSettings(response.settings));
  } catch {
    return resolveSiteBranding(brandingSettingRows);
  }
}
