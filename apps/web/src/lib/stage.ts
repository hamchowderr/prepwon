import type { DealStage } from "@prepwon/domain";

/** The chip colour of each outcome. A no-show or a poor fit is neither good nor bad. */
export const STAGE_TONES: Record<DealStage, "good" | "warn" | "accent" | "plain"> = { won: "good", lost: "warn", open: "accent", no_show: "plain", not_fit: "plain" };
