"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SPOTS_PER_FRIEND } from "@/lib/sign-in-flow";

/**
 * After joining the waitlist: the person's place in line and the link to share.
 * Each friend who joins through the link moves them up SPOTS_PER_FRIEND places.
 */
export function WaitlistPlace({ place, friends, shareUrl }: { place: number; friends: number; shareUrl: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-col gap-[12px] border-t border-[#2a2c44] pt-[18px]">
      <p className="m-0 text-[15px] text-[#9a96aa]">
        Your place in line
        <span className="mt-[2px] block font-serif text-[44px] leading-none text-[#f4efe6]" data-testid="waitlist-place">
          #{place}
        </span>
      </p>
      <p className="m-0 text-[15px] text-[#c9c5d6]">
        Move up {SPOTS_PER_FRIEND} spots for every friend who joins with your link.
        {friends > 0 && ` ${friends === 1 ? "1 friend has" : `${friends} friends have`} joined so far.`}
      </p>
      <div className="flex gap-[8px] max-[420px]:flex-col">
        <Input readOnly aria-label="Your share link" value={shareUrl} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1" />
        <Button type="button" onClick={() => void copy()} className="b bp h-auto min-h-[40px] cursor-pointer rounded-[6px] px-[16px] font-bold text-[#1e2033]">
          {copied ? "Copied" : "Copy Link"}
        </Button>
      </div>
    </div>
  );
}
