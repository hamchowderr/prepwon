import { createServer, type Server, type ServerResponse } from "node:http";
import { applyExtraction, type CallState, type Extraction, liftGain, newCall, type Offer, prospectView, repView, type Values } from "@prepwon/domain";

/**
 * A stand-in for the API server's live call routes, built on the same domain
 * functions the server uses. It replays a recorded call one step at a time
 * (POST /__step) and checks what the web app forwards: the rep's session
 * cookie on rep routes, the link's token on the prospect's.
 */
export const SCREEN_TOKEN = "screen-token-for-tests";
export const CALL_ID = "call1";

const ESTIMATES: Values = { leads: 600, conv: 0.2, tx: 1.2, sale: 9000, margin: 0.3 };
const OFFERS: Offer[] = [
  { id: "sv1", name: "Missed-Call Text Back", lever: "conv", price: 1500, value: (v) => liftGain(v, "conv", 0.1) },
  { id: "sv2", name: "Review Requests", lever: "leads", price: 900, value: (v) => liftGain(v, "leads", 0.04) },
];

type Step = { lines: { speaker: string; text: string; rep: boolean }[]; extraction: Extraction };

/** The recorded call: the prospect gives their leads, then the gap, then the rest. */
const REPLAY: Step[] = [
  {
    lines: [
      { speaker: "Sam Rivera", text: "How many people reach out to you in a month?", rep: true },
      { speaker: "Dana Ortiz", text: "About fifty a month, so six hundred a year.", rep: false },
    ],
    extraction: {
      numbers: [{ lever: "leads", value: 600, quote: "About fifty a month, so six hundred a year." }],
      goal: { amount: 250000, why: "Hire a second crew next spring" },
      gap: null,
      moneyQuestion: null,
      step: 2,
      askNext: { question: "When you're on a roof and the phone rings, what happens to that call?", reason: "She gets 600 enquiries a year; find where they slip.", alternates: ["Who answers the phone after five?"] },
    },
  },
  {
    lines: [{ speaker: "Dana Ortiz", text: "Honestly most go to voicemail, and maybe one in ten of those call back.", rep: false }],
    extraction: {
      numbers: [{ lever: "conv", value: 0.15, quote: "we close maybe fifteen percent" }],
      goal: null,
      gap: { lever: "conv", evidence: "Calls during jobs go to voicemail and few call back." },
      moneyQuestion: "What would fixing that be worth?",
      step: 3,
      askNext: { question: "If every missed call got a text in a minute, how many would book?", reason: "The gap is confirmed; weigh the fix.", alternates: [] },
    },
  },
];

export function startApiStub(appUrl: string): Promise<{ url: string; close: () => Promise<void> }> {
  let state: CallState = newCall({ repName: "Sam Rivera", prospect: "Dana Ortiz" });
  let step = 0;
  const listeners = new Set<ServerResponse>();
  const repJson = () => ({ ...repView(state, OFFERS, ESTIMATES), source: "booking", screenUrl: `${appUrl}/screen/org/${CALL_ID}?token=${SCREEN_TOKEN}` });
  const views = new Map<ServerResponse, () => unknown>();
  const push = () => {
    for (const res of listeners) res.write(`data: ${JSON.stringify(views.get(res)!())}\n\n`);
  };

  const server: Server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://stub");
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    const body = await new Promise<string>((r) => {
      let b = "";
      req.on("data", (c) => (b += c));
      req.on("end", () => r(b));
    });
    if (url.pathname === "/__step") {
      const s = REPLAY[step++];
      if (!s) return send(409, { error: "done" });
      const at = state.transcript.length * 5;
      state = { ...state, transcript: [...state.transcript, ...s.lines.map((l, i) => ({ ...l, at: at + i * 5 }))] };
      state = applyExtraction(state, s.extraction, state.transcript.length);
      push();
      return send(200, { step });
    }
    const m = url.pathname.match(/^\/orgs\/([^/]+)\/calls\/([^/]+)\/(live|live\/stream|math|screen|screen\/stream)$/);
    if (!m) return send(404, { error: "not_found" });
    const callId = m[2]!;
    const action = m[3]!;
    const rep = action === "live" || action === "live/stream" || action === "math";
    if (rep) {
      if (!/better-auth/.test(req.headers.cookie ?? "")) return send(401, { error: "unauthorized" });
    } else if (url.searchParams.get("token") !== SCREEN_TOKEN) return send(401, { error: "unauthorized" });
    if (callId !== CALL_ID) return send(404, { error: "not_found" });
    if (action === "math") {
      state = { ...state, showMath: (JSON.parse(body) as { show: boolean }).show };
      push();
      return send(200, prospectView(state));
    }
    const view = rep ? repJson : () => prospectView(state);
    if (!action.endsWith("stream")) return send(200, view());
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
    views.set(res, view);
    listeners.add(res);
    res.write(`data: ${JSON.stringify(view())}\n\n`);
    req.on("close", () => {
      listeners.delete(res);
      views.delete(res);
    });
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise<void>((r) => {
            for (const res of listeners) res.end();
            server.close(() => r());
          }),
      });
    });
  });
}
