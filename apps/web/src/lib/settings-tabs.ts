export const SETTINGS_TABS = [
  { id: "account", label: "Account" },
  { id: "team", label: "Team" },
  { id: "page", label: "Prospect Page" },
  { id: "usage", label: "Usage" },
  { id: "appearance", label: "Appearance" },
] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number]["id"];

/** The tab named in `?tab=`, or Account. */
export function openTab(value: string | string[] | undefined): SettingsTab {
  const v = Array.isArray(value) ? value[0] : value;
  return SETTINGS_TABS.find((t) => t.id === v)?.id ?? "account";
}
