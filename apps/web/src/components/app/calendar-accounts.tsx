import { connectCalendar, disconnectCalendar } from "@/app/app/(main)/calendar/actions";
import { Chip, Logo, primaryAction, secondaryAction } from "@/components/app/parts";
import { type CalendarPlatform, type CalendarsView, PLATFORM_NAME } from "@/lib/calendars";
import { CALENDAR_TOOLS } from "@/lib/connection-directory";

const DOES: Record<CalendarPlatform, string> = {
  google_calendar: "Sees your meetings with a link, so the bot can join.",
  microsoft_outlook: "Microsoft 365 and Outlook.com calendars, so the bot can join meetings with a link.",
};

/**
 * The signed-in person's calendars: connected ones with Disconnect, and a
 * sign-in button for each calendar this server can connect. The Calendar page
 * lists every platform; a Connections card shows one.
 */
export function CalendarAccounts({ view, from, platform: only }: { view: CalendarsView | null; from: "calendar" | "connections" | "setup"; platform?: CalendarPlatform }) {
  const platforms = (Object.keys(CALENDAR_TOOLS) as CalendarPlatform[]).filter((p) => (only ? p === only : view?.platforms.includes(p)));
  return (
    <ul className="m-0 list-none p-0" aria-label="Your Calendars">
      {platforms.map((platform) => {
        const mine = view?.calendars.filter((c) => c.mine && c.platform === platform) ?? [];
        return (
          <li key={platform} className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-pw-line px-4 py-4 first:border-t-0 sm:px-5">
            {!only && <Logo src={CALENDAR_TOOLS[platform].logo} alt="" />}
            <div className="min-w-[12rem] flex-1 leading-snug">
              {!only && (
                <p className="m-0 flex flex-wrap items-center gap-2">
                  <span className="font-bold text-pw-ink">{PLATFORM_NAME[platform]}</span>
                  {mine.length === 0 && <Chip>Not Connected</Chip>}
                </p>
              )}
              <p className="m-0 text-sm text-pw-ink2">{DOES[platform]}</p>
              {mine.map((c) => (
                <div key={c.id} className="mt-2 flex flex-wrap items-center gap-2">
                  {c.status === "connected" ? <Chip tone="good">Connected</Chip> : <Chip tone="warn">Needs Attention</Chip>}
                  <span className="text-sm break-all text-pw-ink">{c.email ?? "Calendar"}</span>
                  <form action={disconnectCalendar}>
                    <input type="hidden" name="calendar" value={c.id} />
                    <input type="hidden" name="platform" value={platform} />
                    <input type="hidden" name="from" value={from} />
                    <button type="submit" className={secondaryAction}>
                      Disconnect
                    </button>
                  </form>
                </div>
              ))}
            </div>
            {view?.platforms.includes(platform) && (
              <form action={connectCalendar}>
                <input type="hidden" name="platform" value={platform} />
                <input type="hidden" name="from" value={from} />
                <button type="submit" className={mine.length ? secondaryAction : primaryAction}>
                  {mine.length ? "Connect Another" : `Connect ${PLATFORM_NAME[platform]}`}
                </button>
              </form>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Every teammate with the calendars they connected, for an owner. */
export function TeamCalendars({ members, view }: { members: { userId: string; name: string; email: string }[]; view: CalendarsView }) {
  return (
    <ul className="m-0 list-none p-0" aria-label="Team Calendars">
      {members.map((m) => {
        const calendars = view.calendars.filter((c) => c.userId === m.userId);
        return (
          <li key={m.userId} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-pw-line px-4 py-3 sm:px-5">
            <span className="min-w-[10rem] flex-1 text-sm font-semibold break-all text-pw-ink">{m.name || m.email}</span>
            {calendars.length === 0 && <Chip>Not Connected</Chip>}
            {calendars.map((c) => (
              <span key={c.id} className="flex flex-wrap items-center gap-2 text-sm break-all text-pw-ink2">
                {PLATFORM_NAME[c.platform]}
                {c.email && c.email !== m.email && ` · ${c.email}`}
                {c.status === "connected" ? <Chip tone="good">Connected</Chip> : <Chip tone="warn">Needs Attention</Chip>}
              </span>
            ))}
          </li>
        );
      })}
    </ul>
  );
}
