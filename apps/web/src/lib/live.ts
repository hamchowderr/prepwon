import type { prospectView, repView } from "@prepwon/domain";

/** What the API server sends the rep for one live call. */
export type RepView = ReturnType<typeof repView> & { source: "booking" | "calendar"; screenUrl: string };

/** What the prospect's screen may show: only numbers they said, only while the rep shows the math. */
export type ProspectView = ReturnType<typeof prospectView>;
