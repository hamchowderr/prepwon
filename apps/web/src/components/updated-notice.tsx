"use client";

import { useEffect, useState } from "react";
import { justReloaded } from "@/lib/stale-page";

/** After a page reloaded itself because a new version went live: what happened, and that the last click did not count. */
export function UpdatedNotice() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!justReloaded(window.sessionStorage, Date.now())) return;
    setShown(true);
    const timer = setTimeout(() => setShown(false), 8000);
    return () => clearTimeout(timer);
  }, []);
  if (!shown) return null;
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 top-4 z-50 flex justify-center">
      <p className="m-0 rounded-pw-10 border border-pw-line bg-pw-panel px-3 py-2 text-sm font-semibold text-pw-ink shadow-lg">This page was updated. Please try that again.</p>
    </div>
  );
}
