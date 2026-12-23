/** A signed-in person's share link; `waitlist` is true while friends who use it wait for a spot. */
export interface ShareLink {
  shareUrl: string;
  friends: number;
  waitlist: boolean;
}

export function friendsJoined(friends: number): string {
  if (friends === 0) return "Nobody has joined with your link yet.";
  return friends === 1 ? "1 friend has joined with your link." : `${friends} friends have joined with your link.`;
}

/** Reads the signed-in person's link, or null when it could not be read. */
export async function loadShare(fetcher: typeof fetch = fetch): Promise<ShareLink | null> {
  try {
    const res = await fetcher("/api/share");
    if (!res.ok) return null;
    const body = (await res.json()) as Partial<ShareLink>;
    if (typeof body.shareUrl !== "string") return null;
    return { shareUrl: body.shareUrl, friends: body.friends ?? 0, waitlist: body.waitlist === true };
  } catch {
    return null;
  }
}

/** Tells the server whose link brought a new sign-up. Signing in goes on whether or not this works. */
export async function creditFriend(ref: string, fetcher: typeof fetch = fetch): Promise<void> {
  if (!ref) return;
  try {
    await fetcher("/api/share", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ref }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // The friend goes uncredited; the person signing in is not held up.
  }
}
