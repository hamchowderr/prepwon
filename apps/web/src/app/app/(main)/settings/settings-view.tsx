"use client";

import { useState } from "react";
import { CustomizeOptions } from "@/components/app/customizer";
import { Panel, PanelHead, secondaryAction } from "@/components/app/parts";
import { authClient } from "@/lib/auth-client";

/** The Customize options on the Settings page (the same ones the user menu opens). */
export function AppearanceSettings() {
  return (
    <Panel>
      <PanelHead title="Appearance" aside="Saved on this device" />
      <div className="px-5 pb-5">
        <CustomizeOptions wide />
      </div>
    </Panel>
  );
}

export function SignOutButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className={secondaryAction}
      onClick={async () => {
        setBusy(true);
        await authClient.signOut();
        window.location.assign("/sign-in");
      }}
    >
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}
