import type { CSSProperties } from "react";

export const SITE_SETTINGS_SCOPE = "site";
export const BRANDING_SETTINGS_GROUP_KEY = "branding";

export const brandingSettingKeys = [
  "siteLogoUrl",
  "adminLogoUrl",
  "defaultAvatarUrl",
  "heroImageUrl",
  "faviconUrl",
] as const;

export type BrandingSettingKey = (typeof brandingSettingKeys)[number];

export type SiteSettingRow = {
  scope: typeof SITE_SETTINGS_SCOPE;
  group_key: typeof BRANDING_SETTINGS_GROUP_KEY;
  key: BrandingSettingKey;
  value: string;
  value_type: "string";
  is_public: true;
};

export type SiteBranding = Record<BrandingSettingKey, string>;

export type PublicSettingLike = {
  scope: string;
  group_key: string;
  key: string;
  value: unknown;
  value_type: string;
};

/** 数据库无记录或接口失败时使用的默认品牌资源。 */
export const brandingSettingRows: SiteSettingRow[] = [
  {
    scope: SITE_SETTINGS_SCOPE,
    group_key: BRANDING_SETTINGS_GROUP_KEY,
    key: "siteLogoUrl",
    value: "https://api.iconify.design/lucide:moon.svg?color=%2347d6e8",
    value_type: "string",
    is_public: true,
  },
  {
    scope: SITE_SETTINGS_SCOPE,
    group_key: BRANDING_SETTINGS_GROUP_KEY,
    key: "adminLogoUrl",
    value: "https://api.iconify.design/lucide:layout-dashboard.svg?color=%2347d6e8",
    value_type: "string",
    is_public: true,
  },
  {
    scope: SITE_SETTINGS_SCOPE,
    group_key: BRANDING_SETTINGS_GROUP_KEY,
    key: "defaultAvatarUrl",
    value: "https://api.dicebear.com/9.x/initials/svg?seed=Crescent%20Index%20User&backgroundColor=2d3532&textColor=f6fbf8",
    value_type: "string",
    is_public: true,
  },
  {
    scope: SITE_SETTINGS_SCOPE,
    group_key: BRANDING_SETTINGS_GROUP_KEY,
    key: "heroImageUrl",
    value: "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1400&q=82",
    value_type: "string",
    is_public: true,
  },
  {
    scope: SITE_SETTINGS_SCOPE,
    group_key: BRANDING_SETTINGS_GROUP_KEY,
    key: "faviconUrl",
    value: "https://api.iconify.design/lucide:moon.svg?color=%2347d6e8",
    value_type: "string",
    is_public: true,
  },
];

export const defaultSiteBranding = resolveSiteBranding(brandingSettingRows);

export function mergeBrandingSettings(settings: PublicSettingLike[]): SiteSettingRow[] {
  return brandingSettingRows.map((row) => {
    const saved = settings.find(
      (item) =>
        item.scope === SITE_SETTINGS_SCOPE &&
        item.group_key === BRANDING_SETTINGS_GROUP_KEY &&
        isBrandingSettingKey(item.key) &&
        item.key === row.key,
    );

    if (!saved || saved.value_type !== "string" || typeof saved.value !== "string") {
      return row;
    }

    return {
      ...row,
      value: saved.value,
    };
  });
}

export function resolveSiteBranding(rows: SiteSettingRow[]): SiteBranding {
  const branding = {} as SiteBranding;
  const defaults = defaultSiteBranding;

  for (const key of brandingSettingKeys) {
    const row = rows.find(
      (item) => item.scope === SITE_SETTINGS_SCOPE && item.group_key === BRANDING_SETTINGS_GROUP_KEY && item.key === key,
    );
    const value = row?.value?.trim() ?? "";
    branding[key] = value || defaults[key];
  }

  return branding;
}

function isBrandingSettingKey(value: string): value is BrandingSettingKey {
  return brandingSettingKeys.includes(value as BrandingSettingKey);
}

export function backgroundImageStyle(url: string) {
  if (!url.trim()) return undefined;
  return { backgroundImage: `url("${url}")` } as CSSProperties;
}
