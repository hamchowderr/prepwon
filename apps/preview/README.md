# Preview

The whole app on made-up data, for walking through sign-up and for looking at filled-in pages.

It runs the real web app and the real API handlers and workflows. Every outside service (calendars, CRMs, payments, research, models, the meeting bot and the voice) is a stand-in in `src/`, so it needs no keys and reaches nobody.

- `/` offers two ways in: start as a new user, or open the filled-in app.
- The Preview box on every page shows sign-in codes, approves a waitlisted email and switches between the two.
- A new user's calendar holds the example meetings from `src/calendar.ts`. The filled-in company is made by `src/seed.ts`, with dates counted from today; it is made again when it is over 12 hours old.
- Practice calls have no voice here: the call screen shows fixed lines, and the review reads the script in `src/script.ts`.

```bash
PREPWON_FAKE_VOICE=1 npm run build -w @prepwon/web   # from the repository root
npm run build:preview -w @prepwon/preview
npm run test:e2e -w @prepwon/preview                 # copies the web app's static files into place, then walks both halves
npm start -w @prepwon/preview                        # http://localhost:3000
```

| Setting | Meaning |
| --- | --- |
| `PUBLIC_URL` | The address people open. |
| `PREVIEW_KEY` | When set, only a link with `?key=` opens the preview; a cookie remembers it. |
| `PREVIEW_WEB_DIR` | The web app's standalone folder. Defaults to the one `next build` makes. |
