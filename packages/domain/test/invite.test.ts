import { describe, expect, it } from 'vitest'

import { plainInvite, readInvite, typedSite } from '../src/invite.ts'

/** The layout FluentBooking and Cal.com write: a heading, then its value on the next line. */
const stacked = (answers: string) =>
  `What: \nFree call between Rae Agent and Dana Ortiz\n\nWhen: \n4:30 pm - 5:00 pm, November 25, 2026\n\nWho: \nRae Agent - Organizer\nrae@agency.example\n\nDana Ortiz\ndana.roofs@gmail.com\n\nWhere: \nGoogle Meet\n\nNote: \nWe want help with our website and follow-up.\n\n${answers}`
/** The layout Calendly writes: "Question: answer", then its own links. */
const inline = (answers: string) =>
  `Event Name\nIntro Call\n\nLocation: This is a Google Meet web conference.\nhttps://calendly.com/events/1/google_meet\n\n${answers}\n\nNeed to make changes to this event?\nCancel: https://calendly.com/cancellations/1\nReschedule: https://calendly.com/reschedulings/1\n\nPowered by Calendly.com`

describe('readInvite', () => {
  const read = (text: string, email = 'dana.roofs@gmail.com') => readInvite(text, email, ['agency.example'])

  it('reads the name and the website answer from a booking invite', () => {
    expect(read(stacked('Company: \nRidge Roofing\n\nOrganization website: \nwww.ridgeroofing.example\n\nYour role: \nOwner'))).toEqual({ name: 'Dana Ortiz', website: 'https://www.ridgeroofing.example' })
    expect(read(inline('What is your website?: ridgeroofing.example')).website).toBe('https://ridgeroofing.example')
    expect(read(inline('Your website URL?\nhttp://ridgeroofing.example/')).website).toBe('https://ridgeroofing.example')
  })

  it('takes a website answer over the domain of a work email too', () => {
    expect(read(inline('Website: https://ridgeroofing.example'), 'dana@holding.example').website).toBe('https://ridgeroofing.example')
  })

  it('takes the one link a personal-email guest left elsewhere, and none when there are two', () => {
    expect(read(stacked('Links we should look at?: \nSee https://ridgeroofing.example/about, thanks')).website).toBe('https://ridgeroofing.example/about')
    expect(read(stacked('Links we should look at?: \nhttps://one.example and https://two.example')).website).toBeNull()
    expect(read(inline('Links?: https://ridgeroofing.example'), 'dana@holding.example').website).toBeNull()
  })

  it('finds no website when the invite has none', () => {
    for (const answers of ['', 'Website: \nN/A\n\nYour role: \nOwner', 'Website: \n\nYour role: \nOwner', 'Website: dana.roofs@gmail.com']) expect(read(stacked(answers)).website, answers).toBeNull()
    expect(read(inline('How did you hear about us?: Google')).website).toBeNull()
    expect(read('').website).toBeNull()
  })

  it("never takes a tool's link, a social page, the company's own site or a change link", () => {
    for (const link of [
      'https://us06web.zoom.us/j/1',
      'https://meet.google.com/abc-defg-hij',
      'https://teams.microsoft.com/l/meetup-join/1',
      'https://www.facebook.com/ridgeroofing',
      'https://book.agency.example/?meeting=1',
      'https://bookings.other.example/reschedule/1',
    ])
      expect(read(`Website: ${link}`).website, link).toBeNull()
  })

  it('reads HTML invites, and links Google wraps in its own', () => {
    expect(plainInvite('Company:<br>Smith &amp; Sons<br><a href="https://smith.example">Our site</a>')).toBe('Company:\nSmith & Sons\nOur site https://smith.example')
    const wrapped = '<p>Website: <a href="https://www.google.com/url?q=https://ridgeroofing.example&amp;sa=D&amp;source=calendar" target="_blank">our page</a></p>'
    expect(read(wrapped).website).toBe('https://ridgeroofing.example')
    expect(read('<div>Dana Ortiz</div><div>dana.roofs@gmail.com</div><p>Website: <a href="https://ridgeroofing.example">ridgeroofing.example</a></p>')).toEqual({ name: 'Dana Ortiz', website: 'https://ridgeroofing.example' })
  })

  it('takes no heading or address for a name', () => {
    expect(read('Who:\ndana.roofs@gmail.com').name).toBeNull()
    expect(read('sam@agency.example\ndana.roofs@gmail.com').name).toBeNull()
  })
})

describe('a website someone typed', () => {
  it('takes a business address in any of its forms', () => {
    expect(['ridgeroofing.com', ' https://www.ridgeroofing.com/ ', 'http://ridgeroofing.com'].map(typedSite)).toEqual(['https://ridgeroofing.com', 'https://www.ridgeroofing.com', 'https://ridgeroofing.com'])
  })
  it('refuses what is not the business itself', () => {
    for (const v of ['', 'ridge roofing', 'dana@gmail.com', 'gmail.com', 'facebook.com/ridgeroofing', 'https://calendly.com/dana', 'javascript:alert(1)']) expect(typedSite(v), v).toBeNull()
  })
})
