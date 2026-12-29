import { describe, expect, it, vi } from 'vitest';

import { type NextCall, trayMenu, when } from '../src/menu.ts';

const NOW = new Date(2026, 11, 29, 9, 0);
const call: NextCall = {
  bookingId: 'b 1',
  name: 'Heating & Cooling Co',
  person: 'Dana Ortiz',
  startsAt: new Date(2026, 11, 29, 17, 30).toISOString(),
  meetingUrl: 'https://meet.google.com/abc-defg-hij',
};
const actions = () => ({ open: vi.fn(), join: vi.fn(), setup: vi.fn(), watch: vi.fn(), record: vi.fn(), quit: vi.fn() });
const labels = (c: NextCall | null | undefined, watching?: boolean) => trayMenu(c, watching, actions(), NOW).map((i) => i.label ?? i.type);
const press = (menu: ReturnType<typeof trayMenu>, label: string) => (menu.find((i) => i.label === label)!.click as () => void)();

describe('the menu by the clock', () => {
  it('shows the next call and what can be done with it', () => {
    expect(labels(call)).toEqual(['Next Call: Heating && Cooling Co', 'Dana Ortiz, Today at 5:30 PM', 'Join Call', 'Read Report', 'separator', 'Open Prepwon', 'Recording Settings', 'Quit Prepwon']);
  });

  it('joins, opens the report, opens the app and quits', () => {
    const a = actions();
    const menu = trayMenu(call, true, a, NOW);
    for (const label of ['Join Call', 'Read Report', 'Open Prepwon', 'Recording Settings', 'Quit Prepwon']) press(menu, label);
    expect(a.join).toHaveBeenCalledExactlyOnceWith('https://meet.google.com/abc-defg-hij');
    expect(a.open.mock.calls).toEqual([['/app/report/b%201'], []]);
    expect(a.setup).toHaveBeenCalledOnce();
    expect(a.quit).toHaveBeenCalledOnce();
  });

  it('stops watching for calls and starts again, once recording is set up', () => {
    const [stop, again] = ['Stop Watching For Calls Today', 'Watch For Calls Again'];
    expect(labels(null, true)).toContain(stop);
    expect(labels(null, false)).toContain(again);
    for (const l of [labels(null), labels(undefined, true)]) expect(l).not.toEqual(expect.arrayContaining([expect.stringMatching(/Watch/)]));
    const a = actions();
    press(trayMenu(null, true, a, NOW), stop);
    press(trayMenu(null, false, a, NOW), again);
    expect(a.watch.mock.calls).toEqual([[false], [true]]);
  });

  it('starts a recording of what Prepwon cannot notice, once recording is set up', () => {
    const own = ['Record A Conversation In Person', 'Record A Call In Another App'];
    expect(labels(null, true)).toEqual(['No Calls Booked', 'separator', 'Open Prepwon', 'separator', ...own, 'separator', 'Stop Watching For Calls Today', 'Recording Settings', 'Quit Prepwon']);
    // Also while not watching for calls.
    expect(labels(null, false)).toEqual(expect.arrayContaining(own));
    for (const l of [labels(null), labels(undefined, true)]) expect(l).not.toEqual(expect.arrayContaining([expect.stringMatching(/^Record A/)]));
    const a = actions();
    for (const label of own) press(trayMenu(call, true, a, NOW), label);
    expect(a.record.mock.calls).toEqual([['room'], ['app']]);
  });

  it('offers a restart only once a new version is here', () => {
    expect(labels(null)).not.toContain('Restart To Update');
    const a = { ...actions(), update: vi.fn() };
    const menu = trayMenu(undefined, undefined, a, NOW);
    expect(menu.map((i) => i.label)).toEqual(['Open Prepwon', 'Restart To Update', 'Quit Prepwon']);
    press(menu, 'Restart To Update');
    expect(a.update).toHaveBeenCalledOnce();
  });

  it.each([null, 'file:///C:/bad.exe', 'zoommtg://zoom.us/join'])('offers no Join Call for the link %j', (meetingUrl) => {
    expect(labels({ ...call, meetingUrl })).not.toContain('Join Call');
  });

  it('says when nothing is booked, and says nothing about calls while signed out', () => {
    expect(labels(null)).toEqual(['No Calls Booked', 'separator', 'Open Prepwon', 'Recording Settings', 'Quit Prepwon']);
    expect(labels(undefined)).toEqual(['Open Prepwon', 'Quit Prepwon']);
  });

  it('names the day in the time of this computer', () => {
    const at = (day: number, hour: number) => when(new Date(2026, 11, day, hour).toISOString(), new Date(2026, 11, 29, 23, 50));
    expect([at(29, 23), at(30, 0), at(31, 10)]).toEqual(['Today at 11:00 PM', 'Tomorrow at 12:00 AM', 'Thu, Dec 31 at 10:00 AM']);
  });
});
