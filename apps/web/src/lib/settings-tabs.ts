export const SETTINGS_TABS = [
  { id: "account", label: "Account And Team" },
  { id: "page", label: "Prospect Page" },
  { id: "appearance", label: "Appearance" },
] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number]["id"];

/** The tab named in `?tab=`, or Account (which also holds the team and this month's use, so ?tab=team and ?tab=usage land on it). */
export function openTab(value: string | string[] | undefined): SettingsTab {
  const v = Array.isArray(value) ? value[0] : value;
  return SETTINGS_TABS.find((t) => t.id === v)?.id ?? "account";
}
