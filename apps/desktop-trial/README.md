# Desktop trial

Checks on Windows whether Recall's Desktop Recording SDK tells us enough about a meeting to know which booking it is. It has no window: it runs in a terminal and writes a log. The log, with its links and names, stays in `prepwon-desktop-trial` in the home folder.

Put the test bookings in `bookings.json` in that folder:

```json
[{ "id": "a", "name": "Dana Ortiz", "title": "Intro call", "startsAt": "2027-01-05T09:00:00-08:00", "endsAt": "2027-01-05T09:30:00-08:00", "url": "https://meet.google.com/abc-defg-hij" }]
```

From the repo root on 64-bit Windows, after `npm ci`:

```bash
npm run watch -w @prepwon/desktop-trial -- --minutes 60   # log every meeting Recall notices
npm run join -w @prepwon/desktop-trial -- a               # open booking a's link, as Join in Prepwon would
npm run report -w @prepwon/desktop-trial -- --rep "Alex"  # when each link appeared, and the booking it points to
```

- `--setup meet,teams,zoom` turns on Recall's recording setup for those apps. It can restart the browser or meeting app, so run it before a call.
- Names appear only while recording. To record one meeting, put a Recall upload token in `PREPWON_TRIAL_UPLOAD_TOKEN` for that run. The token comes from Recall's Create Desktop SDK Upload, with a `desktop_sdk_callback` endpoint for `participant_events.join` and `participant_events.update`. The Recall API key is never given to the trial.

`src/match.ts` holds the rules. Only Join or the meeting's link picks a booking. The time, title and names suggest one for the rep to confirm; otherwise the rep is asked.
