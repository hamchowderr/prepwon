import { describe, expect, it } from 'vitest'

import { type ContactCounts, countContacts, isServiceName } from '../src/contact-list.ts'

const NOW = new Date('2026-12-28T12:00:00Z')
const count = (rows: Record<string, string>[]): ContactCounts => {
  const r = countContacts(rows, NOW)
  if ('error' in r) throw new Error(r.error)
  return r.counts
}
let n = 0
/** A contact with every column a full export has, all of it recent and clean unless told otherwise. */
const person = (over: Record<string, string> = {}) => ({
  Name: `Person ${++n}`, Email: `p${n}@mail.example`, Phone: '', Tags: '', 'Products Purchased': '', 'Last Order Date': '',
  Created: '2026-12-01', 'Last Contacted': '2026-12-20', 'Emails Sent': '0', Subscribed: 'yes', ...over,
})

describe('countContacts', () => {
  it('gives the expected count for every check in one file', () => {
    const roof = { 'Products Purchased': 'Roof Repair' }
    const rows = [
      // Leads: two forgotten, one contacted last week, one too new to count.
      person({ Tags: 'Roof Repair - Interested', Created: '2026-01-05', 'Last Contacted': '' }),
      person({ Tags: 'Roof Repair - Interested', Created: '2026-01-05', 'Last Contacted': '2026-02-01' }),
      person({ Tags: 'Roof Repair - Interested', Created: '2026-01-05' }),
      person({ Tags: 'Roof Repair - Interested', 'Last Contacted': '' }),
      // Customers: one active, two past, one of those contacted lately.
      person({ ...roof, 'Last Order Date': '2026-11-01' }),
      person({ ...roof, 'Last Order Date': '2024-05-01', 'Last Contacted': '2024-06-01' }),
      person({ ...roof, 'Last Order Date': '2024-05-01' }),
      // Bought, still tagged as a lead.
      person({ ...roof, 'Last Order Date': '2026-10-01', Tags: 'Roof Repair - Interested' }),
      // Nothing to go on, and tags that say two things.
      person({ Tags: 'Newsletter' }),
      person({ Tags: 'Roof Repair - Active, Roof Repair - Past, Trade Show 2019' }),
      // Emailed after saying no, and the same person twice.
      person({ Email: 'Twice@mail.example', Tags: 'Newsletter', Subscribed: 'no', 'Emails Sent': '12' }),
      person({ Email: 'twice@mail.example ', Subscribed: 'no' }),
    ]
    expect(count(rows)).toEqual({
      people: 11,
      stages: { interested: 4, active: 2, past: 2, unsorted: 3 },
      services: [{ name: 'Roof Repair', interested: 4, active: 2, past: 2, unsorted: 1 }],
      oldLeads: 2,
      pastQuiet: 1,
      conflicts: 2,
      loneTags: 3,
      duplicates: 1,
      emailedNoSignup: 1,
    })
  })

  it('never counts someone who bought as only interested', () => {
    const bought = [
      person({ Tags: 'Lead', 'Products Purchased': 'Tune-Up' }),
      person({ Tags: 'Lead', 'Last Order Date': '2026-12-01' }),
      person({ Tags: 'Lead, Customer' }),
      person({ Tags: 'Lead', 'Total Spent': '$1,250.00' }),
      // The purchase and the lead tag are on two records of one person.
      person({ Email: 'a@mail.example', Tags: 'Lead' }),
      person({ Email: 'a@mail.example', 'Products Purchased': 'Tune-Up' }),
      person({ Email: '', Phone: '(555) 010-2030', Tags: 'Lead' }),
      person({ Email: 'b@mail.example', Phone: '+1 555 010 2030', 'Orders': '2' }),
    ]
    expect(count(bought).stages.interested).toBe(0)
    // Interested in one service while a customer of another: a customer, with the interest kept on its own service.
    const both = count([1, 2, 3].map(() => person({ Tags: 'Gutters - Interested, Roofing - Active' })))
    expect(both.stages).toEqual({ interested: 0, active: 3, past: 0, unsorted: 0 })
    expect(both.services).toEqual([
      { name: 'Gutters', interested: 3, active: 0, past: 0, unsorted: 0 },
      { name: 'Roofing', interested: 0, active: 3, past: 0, unsorted: 0 },
    ])
    // They bought something unnamed, so interest in a service is not certain either.
    expect(count([1, 2, 3].map(() => person({ Tags: 'Gutters - Interested', 'Total Spent': '90' }))).services[0]).toMatchObject({ interested: 0, unsorted: 3 })
  })

  it('leaves an unclear record unsorted', () => {
    const unclear = [
      person({ Tags: 'Customer' }),
      person({ 'Products Purchased': 'Tune-Up' }),
      person({ Tags: 'Active, Past' }),
      person({ Tags: 'VIP' }),
      person(),
      person({ Tags: 'Active', 'Total Spent': '0' }),
    ]
    expect(count(unclear).stages).toEqual({ interested: 0, active: 0, past: 0, unsorted: 6 })
    // One date over two products: a customer, but nobody can say of which.
    const two = count([1, 2, 3].map(() => person({ 'Products Purchased': 'Tune-Up; Repair', 'Last Order Date': '2026-12-01' })))
    expect(two.stages.active).toBe(3)
    expect(two.services.map((s) => s.unsorted)).toEqual([3, 3])
  })

  it('lets no name, email or phone number out', () => {
    const rows = [1, 2, 3].flatMap(() => [
      person({ Name: 'Dana Ortiz', Tags: 'Dana Ortiz - Interested, dana@mail.example lead, 555 010 2030 lead, Referred By Dana Ortiz Lead, Roofing Lead', Phone: '555 010 2030' }),
    ])
    const out = count(rows)
    expect(out.services.map((s) => s.name)).toEqual(['Roofing'])
    expect(JSON.stringify(out)).not.toMatch(/dana|ortiz|@|555/i)
    // Too few people in it to be sure it is a service.
    expect(count([person({ Tags: 'Blue House On Elm - Interested' })]).services).toEqual([])
    expect([isServiceName('24/7 Repair 2026'), isServiceName('call 555-010-2030'), isServiceName('a@b.c'), isServiceName('')]).toEqual([true, false, false, false])
  })

  it('says a check has no answer when its column is missing', () => {
    expect(count([{ email: 'a@mail.example', tags: 'lead' }])).toMatchObject({ people: 1, oldLeads: null, pastQuiet: null, conflicts: 0, emailedNoSignup: null })
    expect(count([{ email: 'a@mail.example', orders: '3' }])).toMatchObject({ conflicts: null, loneTags: null })
  })

  it('reads the columns and dates other exports use', () => {
    // A status that is about signing up, and dates with the day first.
    const signup = [
      { Email: 'a@mail.example', Status: 'unsubscribed', 'Last Email Sent': '20/12/2026', 'Last Purchase Date': '03/04/2024' },
      { Email: 'b@mail.example', Status: 'subscribed', 'Last Email Sent': '20/12/2026', 'Last Purchase Date': '25/04/2026' },
    ]
    expect(count(signup)).toMatchObject({ stages: { active: 1, past: 1 }, emailedNoSignup: 1, conflicts: null, pastQuiet: 0 })
    // A status that is about the customer.
    expect(count([{ Email: 'a@mail.example', Status: 'Lead' }, { Email: 'b@mail.example', Status: 'Former Customer' }]).stages).toMatchObject({ interested: 1, past: 1 })
    expect(count([{ Email: 'a@mail.example', Tags: 'Lead', 'Unsubscribed From All Email': 'true', 'Emails Delivered': '4' }]).emailedNoSignup).toBe(1)
    // A household shares a phone; two different emails are two people.
    expect(count([{ Email: 'a@mail.example', Phone: '5550102030', Tags: '' }, { Email: 'b@mail.example', Phone: '5550102030', Tags: '' }])).toMatchObject({ people: 2, duplicates: 0 })
  })

  it('says why a file cannot be counted', () => {
    expect(countContacts([])).toEqual({ error: 'There is nobody in that file.' })
    expect(countContacts([{ Company: 'x', Tags: 'lead' }])).toMatchObject({ error: expect.stringContaining('no email or phone column') })
    expect(countContacts([{ Email: 'a@mail.example' }])).toMatchObject({ error: expect.stringContaining('no tags and no purchases') })
  })
})
