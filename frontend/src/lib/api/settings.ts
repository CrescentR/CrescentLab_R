import { apiJson } from "@/lib/api/client";

export type PublicSetting = {
  scope: string;
  group_key: string;
  key: string;
  value: unknown;
  value_type: string;
  is_public: boolean;
};

type PublicSettingsResponse = {
  settings: PublicSetting[];
};

export function listPublicSettings() {
  return apiJson<PublicSettingsResponse>("/api/settings", { cache: "no-store" });
}
