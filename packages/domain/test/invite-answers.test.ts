import { describe, expect, it } from 'vitest'

import { readFormAnswers } from '../src/invite-answers.ts'

/** The layout FluentBooking and Cal.com write: a heading, then its value on the next line. */
const stacked = (answers: string) =>
  `What: \nFree call between Rae Agent and Dana Ortiz\n\nWhen: \n4:30 pm - 5:00 pm, November 25, 2026\n\nWho: \nRae Agent - Organizer\nrae@agency.example\n\nDana Ortiz\ndana@roofs.example\n\nWhere: \nhttps://meet.google.com/abc-defg-hij\n\n${answers}`
/** The layout Calendly writes: "Question: answer", then its own links. */
const inline = (answers: string) =>
  `Event Name\nIntro Call\n\nLocation: This is a Google Meet web conference.\nhttps://calendly.com/events/1/google_meet\n\n${answers}\n\nNeed to make changes to this event?\nCancel: https://calendly.com/cancellations/1\nReschedule: https://calendly.com/reschedulings/1\n\nPowered by Calendly.com`

describe('readFormAnswers', () => {
  it('reads each question and answer below its heading, word for word', () => {
    expect(readFormAnswers(stacked('Note: \nWe miss calls.\nBudget: about 5k, is that ok?\n\nAlso, no rush.\n\nCompany: \nRidge Roofing\n\nWhat do you need help with?: \nFollow-up & quotes'))).toEqual([
      { question: 'Note', answer: 'We miss calls.\nBudget: about 5k, is that ok?\n\nAlso, no rush.' },
      { question: 'Company', answer: 'Ridge Roofing' },
      { question: 'What do you need help with?', answer: 'Follow-up & quotes' },
    ])
  })

  it('reads answers on the question\'s own line, with longer ones running on below', () => {
    expect(readFormAnswers(inline('What is your website?: ridgeroofing.example\n\nPlease share anything that will help prepare for our meeting.: We miss calls\nwhen on a roof at 10:30.'))).toEqual([
      { question: 'What is your website?', answer: 'ridgeroofing.example' },
      { question: 'Please share anything that will help prepare for our meeting.', answer: 'We miss calls\nwhen on a roof at 10:30.' },
    ])
  })

  it('reads an invite sent as HTML, with or without empty lines', () => {
    const html = '<p>What:</p><p>Free call</p><p>Who:</p><p>Dana Ortiz</p><p>dana@roofs.example</p><p>Your role:</p><p>Owner &amp; estimator</p>'
    expect(readFormAnswers(html)).toEqual([{ question: 'Your role', answer: 'Owner & estimator' }])
    expect(readFormAnswers('<b>What:</b><br>Free call<br><br><b>Who:</b><br>Dana Ortiz<br><br><b>Your role:</b><br>Owner')).toEqual([{ question: 'Your role', answer: 'Owner' }])
  })

  it('never takes a meeting, cancel or reschedule link for an answer', () => {
    const links = [
      'https://meet.google.com/abc-defg-hij', 'Join: https://us02web.zoom.us/j/123', 'https://teams.microsoft.com/l/meetup-join/1', 'Cancel here: https://hub.agency.example/?booking=1&type=cancel',
      'https://hub.agency.example/reschedule/1', 'https://cal.com/reschedule/abc', 'Reschedule: https://calendly.com/reschedulings/1',
    ]
    for (const link of links) {
      expect(readFormAnswers(stacked(`Your role: \nOwner\n${link}`)), link).toEqual([{ question: 'Your role', answer: 'Owner' }])
      expect(readFormAnswers(stacked(`Change it: \n${link}`)), link).toEqual([])
      expect(readFormAnswers(inline(link)), link).toEqual([])
    }
    expect(readFormAnswers(stacked('Your role: \nOwner\n\nNeed to make a change?\nhttps://cal.com/booking/abc'))).toEqual([{ question: 'Your role', answer: 'Owner' }])
    expect(readFormAnswers(stacked('Your role: \nOwner\n\n-::~:~::~:~:~:~\nJoin with Google Meet: https://meet.google.com/x'))).toEqual([{ question: 'Your role', answer: 'Owner' }])
  })

  it('keeps every line of an answer that reads like a question or a closing line', () => {
    const answer = 'Need to change our CRM.\n\nQuotes are slow.\n\nCan you fix that?'
    expect(readFormAnswers(stacked(`Note: \n${answer}\n\nYour role: \nOwner`))).toEqual([{ question: 'Note', answer }, { question: 'Your role', answer: 'Owner' }])
    expect(readFormAnswers(inline(`Notes: ${answer}`))).toEqual([{ question: 'Notes', answer }])
  })

  it('keeps a link the prospect gave', () => {
    expect(readFormAnswers(stacked('Your website: \nhttps://ridgeroofing.example/about'))).toEqual([{ question: 'Your website', answer: 'https://ridgeroofing.example/about' }])
    expect(readFormAnswers(inline('LinkedIn: https://linkedin.com/in/dana'))).toEqual([{ question: 'LinkedIn', answer: 'https://linkedin.com/in/dana' }])
  })

  it('finds none where nothing was answered, or a person wrote the invite', () => {
    for (const text of ['', stacked(''), inline(''), stacked('Your role: \n\nCompany: \n'), 'Hi Dana,\n\nAgenda: pricing\n\nQuestions:\nWho decides?', 'When:\nFriday\n\nBring:\nlast month\'s numbers']) expect(readFormAnswers(text), text).toEqual([])
  })
})
