import { describe, expect, it, vi } from 'vitest';

import type { ToolRunner } from '@prepwon/crm';

import { applyIntake, insertBooking } from '../src/bookings/intake.ts';
import { listAcuityAppointments, listHubspotMeetings, listZohoAppointments, schedulingFromComposio, syncScheduling, zohoTime } from '../src/bookings/scheduling.ts';
import { testServer } from './helpers.ts';

const NOW = new Date('2026-12-17T22:00:00Z');

const appointment = (over: Record<string, unknown> = {}) => ({
  booking_id: 'ZB-1',
  status: 'UPCOMING',
  customer_name: 'Ada Example',
  customer_email: 'ada@acme-dental.test',
  iso_start_time: '2026-12-20T10:00:00-08:00',
  time_zone: 'America/Los_Angeles',
  customer_more_info: {},
  ...over,
});

/** A Zoho account whose list answers with these appointments, on one page. */
function zoho(rows: () => unknown[]) {
  const calls: Record<string, unknown>[] = [];
  const run: ToolRunner = {
    async execute(slug, args) {
      expect(slug).toBe('ZOHO_BOOKINGS_LIST_APPOINTMENTS');
      calls.push(args);
      return { data: { page: 1, items: rows(), has_more: false } };
    },
  };
  return { run, calls };
}

async function setup(rows: () => unknown[]) {
  const server = await testServer();
  const org = await server.control.createOrg({ name: 'Example Automation Co' });
  const other = await server.control.createOrg({ name: 'Not Connected Co' });
  const account = zoho(rows);
  const created: string[] = [];
  const changed: [string, string][] = [];
  const deps = {
    control: server.control,
    accountsFor: async (orgId: string) => (orgId === org.id ? [{ tool: 'zoho' as const, run: account.run }] : []),
    apply: (db: Parameters<typeof applyIntake>[0], _orgId: string, intake: Parameters<typeof applyIntake>[1]) =>
      applyIntake(db, intake, { created: (id) => created.push(id), changed: (id, c) => changed.push([id, c]) }, () => NOW),
    now: () => NOW,
  };
  const db = await server.control.openOrgDb(org.id);
  const bookings = async () =>
    (await db.execute('SELECT id, prospect_email, prospect_website, starts_at, meeting_url, cancelled_at, booking_key FROM bookings ORDER BY created_at')).rows;
  return { server, org, other, account, created, changed, deps, db, bookings };
}

describe('Zoho Bookings through a connected account', () => {
  it('books a new appointment once, with a report started, however often it is read', async () => {
    let rows = [appointment()];
    const t = await setup(() => rows);
    expect(await syncScheduling(t.deps)).toEqual({ orgs: 1, applied: 1, failed: 0 });
    await syncScheduling(t.deps);
    const [row] = await t.bookings();
    expect(await t.bookings()).toHaveLength(1);
    expect(row).toMatchObject({ prospect_email: 'ada@acme-dental.test', prospect_website: 'https://acme-dental.test', starts_at: '2026-12-20T18:00:00.000Z', meeting_url: '', cancelled_at: null, booking_key: 'id:zoho:ZB-1' });
    expect(t.created).toEqual([String(row!.id)]);
    expect(t.changed).toEqual([]);

    // Read the window from a day back to 60 days ahead, with form answers.
    expect(t.account.calls[0]).toMatchObject({ from_time: '16-Dec-2026 22:00:00', to_time: '15-Feb-2027 22:00:00', need_customer_more_info: true });
    rows = [];
    await syncScheduling(t.deps);
    expect((await t.bookings())[0]!.cancelled_at).toBeNull();
  });

  it('moves the booking on a new start time and cancels it on a cancelled appointment', async () => {
    let rows = [appointment()];
    const t = await setup(() => rows);
    await syncScheduling(t.deps);
    const id = String((await t.bookings())[0]!.id);

    rows = [appointment({ iso_start_time: '2026-12-21T09:00:00-08:00' })];
    await syncScheduling(t.deps);
    expect((await t.bookings())[0]).toMatchObject({ id, starts_at: '2026-12-21T17:00:00.000Z' });

    rows = [appointment({ iso_start_time: '2026-12-21T09:00:00-08:00', status: 'CANCEL' })];
    await syncScheduling(t.deps);
    expect((await t.bookings())[0]!.cancelled_at).not.toBeNull();
    expect(t.changed).toEqual([[id, 'moved'], [id, 'cancelled']]);
    expect(await t.bookings()).toHaveLength(1);
  });

  it('fills a meeting the calendar booked first and keeps its meeting link', async () => {
    const t = await setup(() => [appointment()]);
    const calendarId = await insertBooking(
      t.db,
      { prospectEmail: 'ada@acme-dental.test', prospectName: 'Ada', website: '', meetingUrl: 'https://meet.google.com/abc-defg-hij', startAt: '2026-12-20T18:00:00.000Z' },
      'calendar:ev-1',
      () => NOW,
    );
    await syncScheduling(t.deps);
    await syncScheduling(t.deps);
    expect(await t.bookings()).toEqual([
      expect.objectContaining({ id: calendarId, meeting_url: 'https://meet.google.com/abc-defg-hij', prospect_website: 'https://acme-dental.test', booking_key: 'id:zoho:ZB-1' }),
    ]);
    // The report is made again once, from the form's website; a second read is not a move.
    expect(t.created).toEqual([calendarId]);
    expect(t.changed).toEqual([]);
  });

  it('skips appointments it cannot book and finished ones, and carries on past a failing org', async () => {
    const t = await setup(() => [appointment({ booking_id: 'ZB-2', customer_email: 'pat@gmail.com' }), appointment({ booking_id: 'ZB-3', status: 'COMPLETED' })]);
    expect(await syncScheduling(t.deps)).toEqual({ orgs: 1, applied: 0, failed: 0 });
    expect(await t.bookings()).toEqual([]);

    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failing = { ...t.deps, accountsFor: async (orgId: string) => (orgId === t.org.id ? Promise.reject(new Error('Composio down')) : []) };
    expect(await syncScheduling(failing)).toEqual({ orgs: 0, applied: 0, failed: 1 });
    expect(error).toHaveBeenCalledWith(`[SCHEDULING] ${t.org.id}: Composio down`);
    error.mockRestore();
  });
});

describe('reading Zoho', () => {
  it('follows the cursor page by page', async () => {
    const pages = [
      { items: [appointment({ booking_id: 'a' })], has_more: true, next_cursor: 'c2' },
      { data: { items: [appointment({ booking_id: 'b' })], has_more: false, next_cursor: null } },
    ];
    const seen: Record<string, unknown>[] = [];
    const run: ToolRunner = { execute: async (_s, args) => (seen.push(args), pages.shift()!) };
    const rows = (await listZohoAppointments(run, NOW)) as { booking_id: string }[];
    expect(rows.map((r) => r.booking_id)).toEqual(['a', 'b']);
    expect(seen[1]).toMatchObject({ next_cursor: 'c2' });
  });

  it('writes Zoho times in UTC', () => {
    expect(zohoTime(new Date('2027-01-05T09:05:03Z'))).toBe('05-Jan-2027 09:05:03');
  });

  it('finds only the org own active Zoho account', async () => {
    const list = vi.fn(async () => ({ items: [{ id: 'ca_1', status: 'ACTIVE', authConfig: { id: 'ac_zoho' } }, { id: 'ca_2', status: 'ACTIVE', authConfig: { id: 'ac_other' } }] }));
    const execute = vi.fn(async () => ({ data: { items: [] }, error: null, successful: true }));
    const accountsFor = schedulingFromComposio({ connectedAccounts: { list }, tools: { execute } }, { zoho: 'ac_zoho' });
    const accounts = await accountsFor('org-1');
    expect(list).toHaveBeenCalledWith({ userIds: ['org-1:scheduling'], authConfigIds: ['ac_zoho'], statuses: ['ACTIVE'] });
    expect(accounts.map((a) => a.tool)).toEqual(['zoho']);
    await accounts[0]!.run.execute('ZOHO_BOOKINGS_LIST_APPOINTMENTS', {});
    expect(execute).toHaveBeenCalledWith('ZOHO_BOOKINGS_LIST_APPOINTMENTS', { userId: 'org-1:scheduling', connectedAccountId: 'ca_1', arguments: {} });
    expect(await schedulingFromComposio({ connectedAccounts: { list }, tools: { execute } }, {})('org-1')).toEqual([]);
  });
});

/** A HubSpot account: the meetings search answers with these meetings, each linked to contact c-<id>. */
function hubspot(meetings: () => Record<string, unknown>[]) {
  const calls: [string, Record<string, unknown>][] = [];
  const run: ToolRunner = {
    async execute(slug, args) {
      calls.push([slug, args]);
      if (slug === 'HUBSPOT_SEARCH_CRM_OBJECTS_BY_CRITERIA') return { data: { results: meetings(), total: meetings().length } };
      if (slug === 'HUBSPOT_READ_CRM_OBJECT_BY_ID') return { data: { id: args.objectId, associations: { contacts: { results: [{ id: `c-${args.objectId}`, type: 'meeting_event_to_contact' }] } } } };
      if (slug === 'HUBSPOT_READ_BATCH_OF_CRM_OBJECTS_BY_ID_OR_PROPERTY_VALUES') {
        return {
          data: {
            results: (args.inputs as { id: string }[]).map(({ id }) => ({
              id,
              properties: { email: 'ada@acme-dental.test', firstname: 'Ada', lastname: 'Example', website: 'acme-dental.test' },
            })),
          },
        };
      }
      throw new Error(`unexpected ${slug}`);
    },
  };
  return { run, calls };
}

const hsMeeting = (props: Record<string, unknown> = {}) => ({
  id: '9001',
  archived: false,
  properties: { hs_meeting_start_time: '2026-12-20T18:00:00Z', hs_meeting_outcome: 'SCHEDULED', hs_meeting_external_url: 'https://us02web.zoom.us/j/123', hs_meeting_source: 'MEETINGS_PUBLIC', ...props },
});

describe('HubSpot Meetings through the HubSpot connection', () => {
  it('books a HubSpot Meetings booking with its contact, moves it, then cancels it', async () => {
    let meetings = [hsMeeting()];
    const t = await setup(() => []);
    const hs = hubspot(() => meetings);
    const deps = { ...t.deps, accountsFor: async (orgId: string) => (orgId === t.org.id ? [{ tool: 'hubspot' as const, run: hs.run }] : []) };

    expect(await syncScheduling(deps)).toEqual({ orgs: 1, applied: 1, failed: 0 });
    await syncScheduling(deps);
    const [row] = await t.bookings();
    expect(await t.bookings()).toHaveLength(1);
    expect(row).toMatchObject({ prospect_email: 'ada@acme-dental.test', prospect_website: 'https://acme-dental.test', starts_at: '2026-12-20T18:00:00.000Z', meeting_url: 'https://us02web.zoom.us/j/123', booking_key: 'id:hubspot:9001' });
    const id = String(row!.id);
    expect(t.created).toEqual([id]);

    meetings = [hsMeeting({ hs_meeting_start_time: '2026-12-21T18:00:00Z' })];
    await syncScheduling(deps);
    meetings = [hsMeeting({ hs_meeting_start_time: '2026-12-21T18:00:00Z', hs_meeting_outcome: 'CANCELED' })];
    await syncScheduling(deps);
    expect((await t.bookings())[0]).toMatchObject({ id, starts_at: '2026-12-21T18:00:00.000Z' });
    expect((await t.bookings())[0]!.cancelled_at).not.toBeNull();
    expect(t.changed).toEqual([[id, 'moved'], [id, 'cancelled']]);
  });

  it('searches only HubSpot Meetings bookings in the window and reads each contact once', async () => {
    const hs = hubspot(() => [hsMeeting(), hsMeeting({}), { ...hsMeeting(), id: '9002' }]);
    const rows = (await listHubspotMeetings(hs.run, NOW)) as { meeting: { id: string }; contact: { id: string } }[];
    expect(rows.map((r) => [r.meeting.id, r.contact.id])).toEqual([['9001', 'c-9001'], ['9001', 'c-9001'], ['9002', 'c-9002']]);
    const [search] = hs.calls;
    expect(search![1]).toMatchObject({
      objectType: 'meetings',
      filterGroups: [
        {
          filters: [
            { propertyName: 'hs_meeting_start_time', operator: 'BETWEEN', value: String(NOW.getTime() - 24 * 3600_000), highValue: String(NOW.getTime() + 60 * 24 * 3600_000) },
            { propertyName: 'hs_meeting_source', operator: 'EQ', value: 'MEETINGS_PUBLIC' },
          ],
        },
      ],
    });
    const batch = hs.calls.filter(([slug]) => slug === 'HUBSPOT_READ_BATCH_OF_CRM_OBJECTS_BY_ID_OR_PROPERTY_VALUES');
    expect(batch).toHaveLength(1);
    expect(batch[0]![1].inputs).toEqual([{ id: 'c-9001' }, { id: 'c-9002' }]);
  });

  it('follows the search paging', async () => {
    const pages = [
      { data: { results: [hsMeeting()], paging: { next: { after: '100' } } } },
      { data: { results: [{ ...hsMeeting(), id: '9002' }] } },
    ];
    const seen: Record<string, unknown>[] = [];
    const run: ToolRunner = {
      execute: async (slug, args) => {
        if (slug === 'HUBSPOT_SEARCH_CRM_OBJECTS_BY_CRITERIA') return (seen.push(args), pages.shift()!);
        return { data: { results: [] } };
      },
    };
    const rows = (await listHubspotMeetings(run, NOW)) as { meeting: { id: string }; contact: unknown }[];
    expect(rows.map((r) => [r.meeting.id, r.contact])).toEqual([['9001', null], ['9002', null]]);
    expect(seen[1]).toMatchObject({ after: '100' });
  });

  it('uses the HubSpot CRM connection and the Zoho one, each under its own user id', async () => {
    const list = vi.fn(async (q: { userIds: string[] }) => ({
      items: q.userIds[0] === 'org-1:crm' ? [{ id: 'ca_hs', status: 'ACTIVE', authConfig: { id: 'ac_hub' } }] : [{ id: 'ca_z', status: 'ACTIVE', authConfig: { id: 'ac_zoho' } }],
    }));
    const execute = vi.fn(async () => ({ data: {}, error: null, successful: true }));
    const accounts = await schedulingFromComposio({ connectedAccounts: { list }, tools: { execute } }, { zoho: 'ac_zoho', hubspot: 'ac_hub' })('org-1');
    expect(list).toHaveBeenCalledWith({ userIds: ['org-1:scheduling'], authConfigIds: ['ac_zoho'], statuses: ['ACTIVE'] });
    expect(list).toHaveBeenCalledWith({ userIds: ['org-1:crm'], authConfigIds: ['ac_hub'], statuses: ['ACTIVE'] });
    expect(accounts.map((a) => a.tool).sort()).toEqual(['hubspot', 'zoho']);
    await accounts.find((a) => a.tool === 'hubspot')!.run.execute('HUBSPOT_SEARCH_CRM_OBJECTS_BY_CRITERIA', {});
    expect(execute).toHaveBeenCalledWith('HUBSPOT_SEARCH_CRM_OBJECTS_BY_CRITERIA', { userId: 'org-1:crm', connectedAccountId: 'ca_hs', arguments: {} });
  });
});

describe('Acuity through a connected account', () => {
  const acuityRow = (over: Record<string, unknown> = {}) => ({
    id: 777,
    first_name: 'Ada',
    last_name: 'Example',
    email: 'ada@acme-dental.test',
    datetime: '2026-12-20T10:00:00-0800',
    location: 'https://us02web.zoom.us/j/555',
    forms: [],
    ...over,
  });

  it('books, moves and cancels an appointment, reading the booked and cancelled lists', async () => {
    let booked: unknown[] = [acuityRow()];
    let canceled: unknown[] = [];
    const seen: Record<string, unknown>[] = [];
    const run: ToolRunner = {
      async execute(slug, args) {
        expect(slug).toBe('ACUITY_SCHEDULING_LIST_APPOINTMENTS');
        seen.push(args);
        return { data: { appointments: args.canceled ? canceled : booked } };
      },
    };
    const t = await setup(() => []);
    const deps = { ...t.deps, accountsFor: async (orgId: string) => (orgId === t.org.id ? [{ tool: 'acuity' as const, run }] : []) };

    expect(await syncScheduling(deps)).toEqual({ orgs: 1, applied: 1, failed: 0 });
    await syncScheduling(deps);
    const [row] = await t.bookings();
    expect(row).toMatchObject({ prospect_email: 'ada@acme-dental.test', starts_at: '2026-12-20T18:00:00.000Z', meeting_url: 'https://us02web.zoom.us/j/555', booking_key: 'id:acuity:777' });
    const id = String(row!.id);
    expect(seen.slice(0, 2)).toEqual([
      { min_date: '2026-12-16', max_date: '2027-02-15', max_results: 1000 },
      { min_date: '2026-12-16', max_date: '2027-02-15', max_results: 1000, canceled: true },
    ]);

    booked = [acuityRow({ datetime: '2026-12-21T10:00:00-0800' })];
    await syncScheduling(deps);
    booked = [];
    canceled = [acuityRow({ datetime: '2026-12-21T10:00:00-0800' })];
    await syncScheduling(deps);
    expect((await t.bookings())[0]).toMatchObject({ id, starts_at: '2026-12-21T18:00:00.000Z' });
    expect((await t.bookings())[0]!.cancelled_at).not.toBeNull();
    expect(t.changed).toEqual([[id, 'moved'], [id, 'cancelled']]);
    expect(t.created).toEqual([id]);
  });

  it('marks each row with the list it came from', async () => {
    const run: ToolRunner = { execute: async (_s, args) => ({ data: { appointments: [{ id: args.canceled ? 2 : 1 }] } }) };
    expect(await listAcuityAppointments(run, NOW)).toEqual([
      { appointment: { id: 1 }, canceled: false },
      { appointment: { id: 2 }, canceled: true },
    ]);
  });

  it('finds Acuity under <orgId>:scheduling beside Zoho', async () => {
    const list = vi.fn(async () => ({ items: [{ id: 'ca_a', status: 'ACTIVE', authConfig: { id: 'ac_acuity' } }, { id: 'ca_z', status: 'ACTIVE', authConfig: { id: 'ac_zoho' } }] }));
    const execute = vi.fn(async () => ({ data: {}, error: null, successful: true }));
    const accounts = await schedulingFromComposio({ connectedAccounts: { list }, tools: { execute } }, { zoho: 'ac_zoho', acuity: 'ac_acuity' })('org-1');
    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith({ userIds: ['org-1:scheduling'], authConfigIds: ['ac_zoho', 'ac_acuity'], statuses: ['ACTIVE'] });
    expect(accounts.map((a) => a.tool)).toEqual(['acuity', 'zoho']);
  });
});
