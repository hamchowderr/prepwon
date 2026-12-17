import { connectCalendar, disconnectCalendar } from "@/app/app/(main)/calendar/actions";
import { Chip, Logo, primaryAction, secondaryAction } from "@/components/app/parts";
import { TOOLS } from "@/lib/integrations";
import { type CalendarPlatform, type CalendarsView, PLATFORM_NAME } from "@/lib/calendars";

const ROWS: { platform: CalendarPlatform; tool: (typeof TOOLS)[keyof typeof TOOLS]; does: string }[] = [
  { platform: "google_calendar", tool: TOOLS.googleCalendar, does: "Sees your meetings with a link, so the bot can join." },
  { platform: "microsoft_outlook", tool: TOOLS.outlookCalendar, does: "Microsoft 365 or Outlook.com calendars, the same way." },
];

/**
 * Each rep's own calendars: connected ones with Disconnect, the rest with a
 * sign-in button, or Coming Next where this server cannot sign in to them.
 * Shown on the Calendar page and under Connections.
 */
export function CalendarAccounts({ view, from }: { view: CalendarsView | null; from: "calendar" | "connections" }) {
  return (
    <ul className="m-0 list-none p-0" aria-label="Your Calendars">
      {ROWS.map(({ platform, tool, does }) => {
        const mine = view?.calendars.filter((c) => c.platform === platform) ?? [];
        const available = view?.platforms.includes(platform) ?? false;
        return (
          <li key={platform} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-pw-line px-5 py-4 first:border-t-0">
            <Logo src={tool.logo} alt="" />
            <div className="min-w-[12rem] flex-1 leading-snug">
              <p className="m-0 flex flex-wrap items-center gap-2">
                <span className="font-bold text-pw-ink">{PLATFORM_NAME[platform]}</span>
                {mine.length === 0 && <Chip>Not connected</Chip>}
              </p>
              <p className="m-0 text-sm text-pw-ink2">{does}</p>
              {mine.map((c) => (
                <div key={c.id} className="mt-2 flex flex-wrap items-center gap-2">
                  {c.status === "connected" ? <Chip tone="good">Connected</Chip> : <Chip tone="warn">Needs Attention</Chip>}
                  <span className="text-sm break-all text-pw-ink">{c.email ?? "Calendar"}</span>
                  <form action={disconnectCalendar}>
                    <input type="hidden" name="calendar" value={c.id} />
                    <input type="hidden" name="from" value={from} />
                    <button type="submit" className={secondaryAction}>
                      Disconnect
                    </button>
                  </form>
                </div>
              ))}
            </div>
            {available ? (
              <form action={connectCalendar}>
                <input type="hidden" name="platform" value={platform} />
                <input type="hidden" name="from" value={from} />
                <button type="submit" className={mine.length ? secondaryAction : primaryAction}>
                  {mine.length ? "Connect Another" : `Connect ${PLATFORM_NAME[platform]}`}
                </button>
              </form>
            ) : (
              <button type="button" disabled className={secondaryAction}>
                Coming Next
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
