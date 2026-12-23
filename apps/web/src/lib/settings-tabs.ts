export const SETTINGS_TABS = [
  { id: "account", label: "Account" },
  { id: "team", label: "Team" },
  { id: "page", label: "Prospect Page" },
  { id: "appearance", label: "Appearance" },
] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number]["id"];

/** The tab named in `?tab=`, or Account (which also holds this month's use, so an old ?tab=usage lands on it). */
export function openTab(value: string | string[] | undefined): SettingsTab {
  const v = Array.isArray(value) ? value[0] : value;
  return SETTINGS_TABS.find((t) => t.id === v)?.id ?? "account";
}
