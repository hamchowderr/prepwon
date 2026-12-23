"use client";

import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { friendsJoined, loadShare, type ShareLink } from "@/lib/share";
import { primaryAction, secondaryAction } from "./parts";

/** The person's own share link, opened from the account menu. The link is read each time it opens, so the count is current. */
export function InviteFriends({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [share, setShare] = useState<ShareLink | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open) return;
    let current = true;
    setCopied(false);
    setFailed(false);
    void loadShare().then((found) => {
      if (!current) return;
      if (found) setShare(found);
      else setFailed(true);
    });
    return () => {
      current = false;
    };
  }, [open, attempt]);

  async function copy() {
    if (!share) return;
    try {
      await navigator.clipboard.writeText(share.shareUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-pw-line bg-pw-panel text-pw-ink">
        <DialogHeader>
          <DialogTitle>Invite Friends</DialogTitle>
          <DialogDescription className="text-pw-ink2">
            Share your link with people who sell on calls.
            {share?.waitlist && " They'll join the beta waitlist."}
          </DialogDescription>
        </DialogHeader>
        {failed ? (
          <div className="flex flex-wrap items-center gap-3">
            <p role="alert" className="m-0 text-sm font-semibold text-pw-warn">
              We couldn&apos;t load your link.
            </p>
            <button type="button" className={secondaryAction} onClick={() => setAttempt((n) => n + 1)}>
              Try Again
            </button>
          </div>
        ) : (
          <>
            <div className="flex gap-2 max-sm:flex-col">
              <Input
                readOnly
                aria-label="Your share link"
                value={share?.shareUrl ?? ""}
                placeholder="Loading your link…"
                onFocus={(e) => e.currentTarget.select()}
                className="min-h-10 min-w-0 flex-1"
              />
              <button type="button" className={primaryAction} disabled={!share} onClick={() => void copy()}>
                {copied ? "Copied" : "Copy Link"}
              </button>
            </div>
            <p className="m-0 min-h-5 text-sm text-pw-ink2" data-testid="friends-joined">
              {share && friendsJoined(share.friends)}
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
