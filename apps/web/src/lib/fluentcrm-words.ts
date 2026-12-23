import type { FluentCrmFailure } from "./server/fluentcrm";

/** Why FluentCRM could not be connected, and what to do about it. */
export const FLUENTCRM_FAILED: Record<FluentCrmFailure, string> = {
  address: "No WordPress site answered at that address. Check it, and that it opens with https.",
  "no-fluentcrm": "That site is on WordPress, but FluentCRM isn't active on it.",
  "passwords-off": "That site has application passwords turned off. Turn them on in WordPress or its security plugin, then try again.",
  rejected: "Your site didn't accept the approval. A security plugin or the host may be blocking application passwords.",
  permission: "That WordPress user can't manage FluentCRM. Approve with an administrator.",
  failed: "FluentCRM didn't answer. Nothing was connected. Try again in a minute.",
  declined: "Prepwon wasn't approved on your site, so nothing was connected.",
  expired: "The approval took too long or was already used. Connect FluentCRM again.",
};

export const fluentCrmFailed = (why: unknown): string => FLUENTCRM_FAILED[why as FluentCrmFailure] ?? FLUENTCRM_FAILED.failed;
