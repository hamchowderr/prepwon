"use client";

import { useState } from "react";
import { secondaryAction } from "@/components/app/parts";
import { authClient } from "@/lib/auth-client";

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
      {busy ? "Signing Out…" : "Sign Out"}
    </button>
  );
}
