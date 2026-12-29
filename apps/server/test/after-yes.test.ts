import { describe, expect, it } from 'vitest';

import { callNotesNote, writeCallNotes } from '../src/aftercall/notes.ts';

const review = { step: 'contract review', who: 'their lawyer', quote: 'Our lawyer reads the contract first' };
const invented = { step: 'board vote', who: null, quote: 'The board votes on it' };
const agent = { generate: async () => ({ object: { summary: 'They want to start.', goal: null, problems: [], agreed: [], nextSteps: [], openQuestions: [], decider: null, afterYes: [review, invented], example: null, tried: null, answered: [] } }) } as never;
const input = { prospect: { name: 'Dana', company: null }, reportProblems: [] };

describe('steps after the yes in the notes', () => {
  it('keeps a step the owner named and drops one not in the transcript', async () => {
    const notes = await writeCallNotes(agent, { ...input, transcript: 'Dana: Our lawyer reads the contract first.', owner: ['Our lawyer reads the contract first.'] });
    expect(notes.afterYes).toEqual([review]);
    expect(callNotesNote(notes, 'Sam').html).toContain('<strong>Before they can start</strong></p><ul><li>Contract review (their lawyer)</li></ul>');
    // Said by the rep, not the owner.
    expect((await writeCallNotes(agent, { ...input, transcript: 'Sam: Our lawyer reads the contract first.', owner: ['Okay.'] })).afterYes).toEqual([]);
  });

  it('takes a step from the rep’s typed notes, and leaves the part out when there is none', async () => {
    expect((await writeCallNotes(agent, { ...input, transcript: 'She said: our lawyer reads the contract first', typed: true })).afterYes).toEqual([review]);
    const none = await writeCallNotes(agent, { ...input, transcript: 'x', owner: [] });
    expect(callNotesNote(none, null).html).not.toContain('Before they can start');
  });
});
