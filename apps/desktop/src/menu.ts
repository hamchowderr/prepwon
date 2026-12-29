import type { SoundSource } from '@prepwon/domain';
import type { MenuItemConstructorOptions } from 'electron';

/** What the web app's /api/next-call answers with. */
export interface NextCall {
  bookingId: string;
  name: string;
  /** Who booked it. Null when the booking doesn't say. */
  person: string | null;
  startsAt: string;
  meetingUrl: string | null;
}

export interface MenuActions {
  open(path?: string): void;
  join(meetingUrl: string): void;
  setup(): void;
  watch(on: boolean): void;
  /** Starts what Recall can't notice: a talk in person, or a call in another app. */
  record(source: SoundSource): void;
  /** Set once a new version is here. */
  update?: () => void;
  quit(): void;
}

/** Under a call's name: who it is with, unless that is its name, and when. */
export const detail = ({ name, person, startsAt }: NextCall, now: Date): string => (person && person !== name ? `${person}, ` : '') + when(startsAt, now);

const DAY = 24 * 60 * 60 * 1000;

/** "Today at 5:30 PM", "Tomorrow at 9:00 AM" or "Mon, Jan 4 at 10:00 AM", in the computer's own time. */
export function when(startsAt: string, now: Date): string {
  const d = new Date(startsAt);
  const midnight = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((midnight(d) - midnight(now)) / DAY);
  const day = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  return `${day} at ${time(d)}`;
}

/** "5:30 PM". */
export const time = (at: Date): string => at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

/** Windows reads & in a menu as "underline the next letter", so a name's own is doubled. */
const plain = (text: string) => text.replaceAll('&', '&&');

const isWeb = (url: string | null): url is string => url !== null && /^https?:\/\//i.test(url);

/**
 * The menu by the clock. `call` is undefined while signed out or offline, and null when nothing is booked.
 * `watching` is undefined until recording is set up.
 */
export function trayMenu(call: NextCall | null | undefined, watching: boolean | undefined, actions: MenuActions, now = new Date()): MenuItemConstructorOptions[] {
  const next: MenuItemConstructorOptions[] = [];
  if (call === null) next.push({ label: 'No Calls Booked', enabled: false }, { type: 'separator' });
  if (call) {
    const { meetingUrl } = call;
    next.push(
      { label: plain(`Next Call: ${call.name}`), enabled: false },
      { label: plain(detail(call, now)), enabled: false },
    );
    if (isWeb(meetingUrl)) next.push({ label: 'Join Call', click: () => actions.join(meetingUrl) });
    next.push({ label: 'Read Report', click: () => actions.open(`/app/report/${encodeURIComponent(call.bookingId)}`) }, { type: 'separator' });
  }
  const settings: MenuItemConstructorOptions[] = call === undefined ? [] : [{ label: 'Recording Settings', click: actions.setup }];
  if (call !== undefined && watching !== undefined)
    settings.unshift(
      { type: 'separator' },
      { label: 'Record A Conversation In Person', click: () => actions.record('room') },
      { label: 'Record A Call In Another App', click: () => actions.record('app') },
      { type: 'separator' },
      { label: watching ? 'Stop Watching For Calls Today' : 'Watch For Calls Again', click: () => actions.watch(!watching) },
    );
  return [...next, { label: 'Open Prepwon', click: () => actions.open() }, ...settings, ...(actions.update ? [{ label: 'Restart To Update', click: actions.update }] : []), { label: 'Quit Prepwon', click: actions.quit }];
}
