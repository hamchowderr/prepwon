import { describe, expect, it } from 'vitest'

import { parseTranscript, speakersIn, transcriptText } from '../src/index.ts'

const CALL = [
  { speaker: 'Sam Rivera', text: 'Who answers while you are on a roof?', at: 5 },
  { speaker: 'Dana Owner', text: 'Nobody. Half our calls go to voicemail.', at: 72 },
]
const timeless = CALL.map((t) => ({ ...t, at: 0 }))

describe('a pasted transcript', () => {
  it.each([
    ['names in front', 'Sam Rivera: Who answers while you are on a roof?\nDana Owner: Nobody.\nHalf our calls go to voicemail.', timeless],
    ['times and names in front', '[00:00:05] Sam Rivera: Who answers while you are on a roof?\n[00:01:12] Dana Owner: Nobody. Half our calls go to voicemail.', CALL],
    ['name and time above the words', 'Sam Rivera  0:05\nWho answers while you are on a roof?\n\nDana Owner  1:12\nNobody. Half our calls go to voicemail.', CALL],
    ['time and name above the words', '0:05 - Sam Rivera\n  Who answers while you are on a roof?\n\n1:12 - Dana Owner\n  Nobody. Half our calls go to voicemail.', CALL],
    ['name in brackets and a time', '[Sam Rivera] 00:00:05\nWho answers while you are on a roof?\n[Dana Owner] 00:01:12\nNobody. Half our calls go to voicemail.', CALL],
    ['name and time on the line', 'Sam Rivera (0:05): Who answers while you are on a roof?\nDana Owner (1:12): Nobody. Half our calls go to voicemail.', CALL],
    ['VTT captions', 'WEBVTT\n\n1\n00:00:05.100 --> 00:00:07.000\nSam Rivera: Who answers\n\n2\n00:00:07.000 --> 00:00:09.000\nSam Rivera: while you are on a roof?\n\n3\n00:01:12.000 --> 00:01:15.000\n<v Dana Owner>Nobody. Half our calls go to voicemail.</v>', CALL],
    ['SRT captions', '1\r\n00:00:05,100 --> 00:00:07,000\r\nSam Rivera: Who answers while you are on a roof?\r\n\r\n2\r\n00:01:12,000 --> 00:01:15,000\r\nDana Owner: Nobody. Half our calls go to voicemail.', CALL],
  ])('is read with %s', (_, text, turns) => {
    expect(parseTranscript(text)).toEqual(turns)
  })

  it('keeps a sentence with a colon or a time in it inside its turn', () => {
    const text = 'Dana: We tried two things: ads and flyers.\nHere is the thing: nobody called back.\nAt 9:30 we open.\nSam: And then?'
    expect(parseTranscript(text)).toEqual([
      { speaker: 'Dana', text: 'We tried two things: ads and flyers. Here is the thing: nobody called back. At 9:30 we open.', at: 0 },
      { speaker: 'Sam', text: 'And then?', at: 0 },
    ])
  })

  it('has no turns when nobody is named', () => {
    expect(parseTranscript('we talked about the phones and she wants more jobs')).toEqual([])
    expect(parseTranscript('')).toEqual([])
  })

  it('lists who speaks with the first thing they say', () => {
    expect(speakersIn(parseTranscript('A: One\nB: Two\nA: Three'))).toEqual([{ name: 'A', first: 'One' }, { name: 'B', first: 'Two' }])
  })

  it('reads back what it writes', () => {
    const long = [{ ...CALL[0]!, speaker: 'Speaker 1' }, { ...CALL[1]!, speaker: 'Speaker 2', at: 3_725 }]
    expect(parseTranscript(transcriptText(long))).toEqual(long)
  })
})
