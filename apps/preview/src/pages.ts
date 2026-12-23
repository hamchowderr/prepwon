const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const page = (title: string, body: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escape(title)}</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#0b0f14;color:#e8edf2;font:16px/1.5 system-ui,sans-serif}
main{width:100%;max-width:760px}h1{font-size:28px;line-height:1.2;margin:0 0 8px}h2{font-size:18px;margin:0 0 8px}p{margin:0 0 16px;color:#a9b4c0}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin-top:24px}
.card{display:flex;flex-direction:column;border:1px solid #232c36;border-radius:14px;background:#121820;padding:24px}.card p{flex:1}
button,.go{display:inline-block;width:100%;border:0;border-radius:10px;background:#e8edf2;color:#0b0f14;font:600 15px/1 system-ui,sans-serif;padding:14px 18px;text-align:center;text-decoration:none;cursor:pointer}
button:hover,.go:hover{background:#fff}button:focus-visible,.go:focus-visible{outline:2px solid #7cc4ff;outline-offset:2px}button[disabled]{opacity:.6;cursor:wait}
</style></head><body><main>${body}</main></body></html>`;

/** The first page: the two ways into the preview. */
export const startPage = () =>
  page(
    'prepwon Preview',
    `<h1>prepwon Preview</h1><p>Everything here is made up. Nothing you do touches your live account, a real calendar or a real prospect.</p>
<div class="two">
<form class="card" method="post" action="/preview/new"><h2>Walk Through Onboarding</h2><p>Sign up with any email, name a company, pick services and industries, then connect a calendar. Codes show in the Preview box on the page.</p><button>Start As A New User</button></form>
<form class="card" method="post" action="/preview/filled" onsubmit="this.querySelector('button').disabled=true"><h2>See Every Page Filled In</h2><p>An agency with calls coming up, deals won and lost, reports, practice calls, follow-up pages and a call going on right now.</p><button>Open The Filled-In App</button></form>
</div>`,
  );

/** Stands where another company's sign-in or checkout would open. */
export const connectPage = (tool: string, back: string) =>
  page(
    `${tool} In The Preview`,
    `<div class="card" style="max-width:460px;margin:auto"><h2>${escape(tool)} Opens Here</h2><p>On the live app you would now be on ${escape(tool)}'s own page. The preview skips it and carries on as if you finished there.</p><a class="go" href="${escape(back)}">Continue</a></div>`,
  );

/** The Preview box on every page: the newest sign-in code, the waitlist step, and the way to the other half. */
export const barScript = () => `(() => {
  if (window.__prepwonPreview || window.top !== window) return;
  window.__prepwonPreview = true;
  const host = document.createElement('div');
  host.id = 'preview-bar';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = \`<style>
    :host{all:initial;position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:2147483000;font:14px/1.45 system-ui,sans-serif}
    :host(.low){top:auto;left:auto;right:12px;bottom:12px;transform:none}:host(.low) #wrap{flex-direction:column}
    #wrap{display:flex;flex-direction:column-reverse;align-items:center;gap:8px}:host(.low) #wrap{align-items:flex-end}
    *{box-sizing:border-box}
    button{font:600 13px/1 system-ui,sans-serif;border:0;border-radius:8px;padding:10px 12px;cursor:pointer;background:#e8edf2;color:#0b0f14}
    button:focus-visible{outline:2px solid #7cc4ff;outline-offset:2px}
    #tab{background:#121820;color:#e8edf2;border:1px solid #38434f}
    #box{width:264px;padding:14px;border-radius:12px;background:#121820;color:#e8edf2;border:1px solid #38434f;box-shadow:0 8px 30px #0008}
    #box[hidden]{display:none}
    #box form{margin:0}#box form+form{margin-top:8px}#box form button{width:100%}
    #news:not(:empty){margin-bottom:12px;padding-bottom:12px;border-bottom:1px solid #2a343f}
    #news p{margin:0 0 6px;color:#a9b4c0;overflow-wrap:anywhere}#news b{display:block;font-size:26px;letter-spacing:.12em;color:#fff}
  </style>
  <div id="wrap"><div id="box" hidden><div id="news"></div>
    <form method="post" action="/preview/new"><button>Start As A New User</button></form>
    <form method="post" action="/preview/filled"><button>Open The Filled-In App</button></form></div>
  <button id="tab" aria-expanded="false">Preview</button></div>\`;
  document.documentElement.append(host);
  const box = root.getElementById('box'), tab = root.getElementById('tab'), news = root.getElementById('news');
  const show = (open) => { box.hidden = !open; tab.setAttribute('aria-expanded', String(open)); };
  tab.addEventListener('click', () => show(box.hidden));
  document.addEventListener('pointerdown', (e) => { if (!e.composedPath().includes(host)) show(false); });
  let seen = '';
  const tell = (key, words, extra) => {
    if (seen === key) return;
    seen = key;
    const p = document.createElement('p');
    p.textContent = words;
    news.replaceChildren(p, ...(extra ? [extra] : []));
    show(true);
  };
  const look = async () => {
    // The app's own buttons are at the foot of its pages; the sign-in form is in the middle of its page.
    host.className = location.pathname.startsWith('/sign-in') ? 'low' : '';
    if (!location.pathname.startsWith('/sign-in')) { if (seen) { seen = ''; news.replaceChildren(); show(false); } return; }
    const res = await fetch('/preview/state').catch(() => null);
    if (!res || !res.ok) return;
    const { code, waiting } = await res.json();
    if (waiting) {
      const form = document.createElement('form');
      form.method = 'post';
      form.action = '/preview/approve?email=' + encodeURIComponent(waiting);
      const button = document.createElement('button');
      button.textContent = 'Approve This Email';
      form.append(button);
      tell('w' + waiting, waiting + ' is on the waitlist. On the live app you approve people from the Beta page.', form);
    } else if (code) {
      const b = document.createElement('b');
      b.textContent = code.code;
      tell('c' + code.code, 'Sign-in code emailed to ' + code.email, b);
    }
  };
  look();
  setInterval(look, 1500);
})();`;
