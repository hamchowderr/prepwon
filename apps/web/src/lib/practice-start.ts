/**
 * Carries a rep's click on Start The Call from the Practice page to the call's own page, so the
 * call starts there without a second click. It lives in memory: opening or reloading that address
 * starts nothing.
 */
let asked: string | null = null;

export const startOnArrival = (address: string | null): void => {
  asked = address;
};

/** Whether the call at this address was just asked for. True once. */
export function startNow(address: string): boolean {
  const yes = asked === address;
  asked = null;
  return yes;
}
