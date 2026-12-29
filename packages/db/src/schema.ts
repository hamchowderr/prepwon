/**
 * Append-only migration lists, run with `migrate`. Add a statement at the end;
 * never edit or remove one that has shipped. Keep every change additive
 * (new tables, nullable columns, columns with defaults, non-unique indexes),
 * because a deploy migrates while the previous version still serves traffic.
 */

/** The control database: organisations and who belongs to them. Better Auth's tables live here too, migrated by `migrateAuth`. */
export const CONTROL_MIGRATIONS: readonly string[] = [
  `CREATE TABLE orgs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    website TEXT,
    db_url TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE org_members (
    org_id TEXT NOT NULL REFERENCES orgs(id),
    user_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
    created_at TEXT NOT NULL,
    PRIMARY KEY (org_id, user_id)
  )`,
  'CREATE INDEX org_members_user ON org_members (user_id)',
  // The SHA-256 (hex) of the organisation's bookings webhook secret; null until one is set.
  'ALTER TABLE orgs ADD COLUMN bookings_secret TEXT',
  // An owner's invite of a teammate by email. Signing in with that email joins the organisation.
  `CREATE TABLE org_invites (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES orgs(id),
    email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
    invited_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    accepted_at TEXT
  )`,
  'CREATE INDEX org_invites_email ON org_invites (email)',
  // Prepwon's Slack app in each workspace it is installed in: the bot token, encrypted (AES-256-GCM, Chat SDK's encryptToken).
  `CREATE TABLE slack_installs (
    team_id TEXT PRIMARY KEY,
    bot_token TEXT NOT NULL CHECK (json_valid(bot_token)),
    bot_user_id TEXT,
    team_name TEXT,
    enterprise_install INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  )`,
  // A rep's one-time code that links a chat app to their account: sent to the Telegram or Teams bot,
  // or carried through Slack's sign-in as its state. `code_hash` is the SHA-256 (hex) of the code.
  `CREATE TABLE notice_links (
    code_hash TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    platform TEXT NOT NULL CHECK (platform IN ('slack', 'teams', 'telegram')),
    expires_at TEXT NOT NULL
  )`,
  // What each company used of the platform's keys in a calendar month (UTC, 'YYYY-MM').
  // told: the kinds whose cap the company was already told about this month.
  `CREATE TABLE org_usage (
    org_id TEXT NOT NULL,
    month TEXT NOT NULL,
    bot_minutes REAL NOT NULL DEFAULT 0,
    research_runs INTEGER NOT NULL DEFAULT 0,
    model_tokens INTEGER NOT NULL DEFAULT 0,
    told TEXT NOT NULL DEFAULT '[]',
    PRIMARY KEY (org_id, month)
  )`,
  // A company's own monthly caps. NULL uses the server's default; a negative value means no cap.
  `CREATE TABLE org_limits (
    org_id TEXT PRIMARY KEY,
    bot_minutes INTEGER,
    research_runs INTEGER,
    model_tokens INTEGER,
    updated_at TEXT NOT NULL
  )`,
  // The closed beta's waitlist: one row per email, waiting until an admin approves or declines it.
  `CREATE TABLE beta_signups (
    email TEXT PRIMARY KEY,
    website TEXT,
    status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'approved', 'declined')),
    created_at TEXT NOT NULL,
    decided_at TEXT,
    decided_by TEXT
  )`,
  // Each waitlist row's share code, and the code of the friend whose link it joined through.
  `ALTER TABLE beta_signups ADD COLUMN referral_code TEXT`,
  `ALTER TABLE beta_signups ADD COLUMN referred_by TEXT`,
  `CREATE UNIQUE INDEX beta_signups_referral_code ON beta_signups (referral_code)`,
  // The beta form's three answers: what they build, booked sales calls a month, their CRM.
  `ALTER TABLE beta_signups ADD COLUMN builds TEXT`,
  `ALTER TABLE beta_signups ADD COLUMN calls_per_month TEXT`,
  `ALTER TABLE beta_signups ADD COLUMN crm TEXT`,
  // Minutes of practice calls each company used this month, and its own cap on them.
  'ALTER TABLE org_usage ADD COLUMN practice_minutes REAL NOT NULL DEFAULT 0',
  'ALTER TABLE org_limits ADD COLUMN practice_minutes INTEGER',
  // Finds the company of a practice call when the voice worker writes to us. `code_hash` is the
  // SHA-256 of the room's name in hex; `call_id` is the name itself, once the worker has joined.
  `CREATE TABLE practice_links (
    code_hash TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    practice_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    call_id TEXT
  )`,
  'CREATE INDEX practice_links_call ON practice_links (call_id)',
  // Discord joins the chat apps a code can link. SQLite cannot change a CHECK in place, so the table is
  // made again under the same name with the same columns; the server's NoticePlatform says which are valid.
  `CREATE TABLE notice_links_next (
    code_hash TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    expires_at TEXT NOT NULL
  )`,
  'INSERT INTO notice_links_next (code_hash, org_id, user_id, platform, expires_at) SELECT code_hash, org_id, user_id, platform, expires_at FROM notice_links',
  'DROP TABLE notice_links',
  'ALTER TABLE notice_links_next RENAME TO notice_links',
  // Share codes for people in the app who never had a waitlist row (admins, teammates, open sign-ups),
  // and the code of the friend whose link an open sign-up came through.
  `CREATE TABLE member_shares (
    email TEXT PRIMARY KEY,
    referral_code TEXT NOT NULL UNIQUE,
    referred_by TEXT,
    created_at TEXT NOT NULL
  )`,
  // What a company's website says it sells, read before the company is set up. `draft` is a CompanyDraft.
  `CREATE TABLE company_research (
    website TEXT PRIMARY KEY,
    status TEXT NOT NULL CHECK (status IN ('reading', 'ready', 'failed')),
    draft TEXT CHECK (draft IS NULL OR json_valid(draft)),
    started_at TEXT NOT NULL
  )`,
];

/** Each organisation's own database. */
export const ORG_MIGRATIONS: readonly string[] = [
  `CREATE TABLE bookings (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    payload TEXT NOT NULL CHECK (json_valid(payload)),
    prospect_email TEXT,
    prospect_website TEXT,
    meeting_url TEXT,
    starts_at TEXT
  )`,
  'CREATE INDEX bookings_starts_at ON bookings (starts_at)',
  // One pre-call report per booking. `content` is the report JSON once research ends.
  `CREATE TABLE reports (
    id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL UNIQUE REFERENCES bookings(id),
    status TEXT NOT NULL CHECK (status IN ('researching', 'ready', 'incomplete')),
    content TEXT CHECK (content IS NULL OR json_valid(content)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // One meeting bot per booking. `hook_secret` is the SHA-256 (hex) of the secret in the transcript webhook URL.
  `CREATE TABLE calls (
    id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL UNIQUE REFERENCES bookings(id),
    status TEXT NOT NULL CHECK (status IN ('pending', 'scheduled', 'no_bot', 'failed')),
    bot_id TEXT,
    join_at TEXT,
    hook_secret TEXT,
    note TEXT,
    created_at TEXT NOT NULL
  )`,
  // The org's own playbooks: usual numbers for an industry its prospects work in, copied from a template or its own.
  `CREATE TABLE playbooks (
    id TEXT PRIMARY KEY,
    template_id TEXT,
    name TEXT NOT NULL,
    match TEXT NOT NULL CHECK (json_valid(match)),
    numbers TEXT NOT NULL CHECK (json_valid(numbers)),
    sources TEXT NOT NULL CHECK (json_valid(sources)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // What the org sells, the lever each fixes, and its own price (null until set).
  `CREATE TABLE services (
    id TEXT PRIMARY KEY,
    template_id TEXT,
    name TEXT NOT NULL,
    lever TEXT NOT NULL CHECK (lever IN ('leads', 'conv', 'tx', 'sale', 'margin')),
    does TEXT NOT NULL,
    price REAL CHECK (price IS NULL OR price >= 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // Names one booking across repeated webhook deliveries. Null on older rows and
  // on rows older code writes, so the partial unique index never sees them.
  'ALTER TABLE bookings ADD COLUMN booking_key TEXT',
  'CREATE UNIQUE INDEX bookings_key ON bookings (booking_key) WHERE booking_key IS NOT NULL',
  // What the org sells, drafted from its own website. Used only once someone approves it.
  `CREATE TABLE company_profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    website TEXT NOT NULL,
    draft TEXT CHECK (draft IS NULL OR json_valid(draft)),
    approved TEXT CHECK (approved IS NULL OR json_valid(approved)),
    drafted_at TEXT,
    approved_at TEXT,
    approved_by TEXT
  )`,
  // A rep's calendar sign-in in progress: the hashed OAuth state and its PKCE verifier, used once.
  `CREATE TABLE calendar_connects (
    state_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    platform TEXT NOT NULL CHECK (platform IN ('google_calendar', 'microsoft_outlook')),
    verifier TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  // Reps' connected calendars, by their Recall Calendar V2 id.
  `CREATE TABLE calendars (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    platform TEXT NOT NULL CHECK (platform IN ('google_calendar', 'microsoft_outlook')),
    email TEXT,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // The bot each synced calendar event has, if any.
  `CREATE TABLE calendar_bots (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL UNIQUE,
    calendar_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('pending', 'scheduled', 'failed', 'removed')),
    bot_id TEXT,
    meeting_url TEXT,
    starts_at TEXT,
    hook_secret TEXT,
    note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // The report's push to the org's CRM, one per booking, claimed before the CRM is called.
  `CREATE TABLE crm_syncs (
    booking_id TEXT PRIMARY KEY REFERENCES bookings(id),
    status TEXT NOT NULL CHECK (status IN ('pending', 'done', 'failed')),
    contact_id TEXT,
    note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // A call's live state while its bot listens: the transcript, what the prospect said, the next question.
  // `id` is the call's id in `calls` (a booking's bot) or `calendar_bots` (a calendar event's bot).
  `CREATE TABLE live_calls (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL CHECK (source IN ('booking', 'calendar')),
    state TEXT NOT NULL CHECK (json_valid(state)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // How each booked call ended, as the rep recorded it. `playbook` and `lever` are copied
  // from the report's focus when the outcome is saved, so win rates per playbook stay put.
  `CREATE TABLE deals (
    booking_id TEXT PRIMARY KEY REFERENCES bookings(id),
    stage TEXT NOT NULL CHECK (stage IN ('open', 'won', 'lost')),
    reason TEXT,
    next_step TEXT,
    next_at TEXT,
    value REAL CHECK (value IS NULL OR value >= 0),
    playbook TEXT,
    lever TEXT,
    updated_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // The follow-up page for a booking. Its words live in the org's workspace files; this row holds its state.
  `CREATE TABLE follow_ups (
    booking_id TEXT PRIMARY KEY REFERENCES bookings(id),
    status TEXT NOT NULL CHECK (status IN ('draft', 'published')),
    published_at TEXT,
    accepted_at TEXT,
    accepted_name TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // Each time the prospect opens the page or accepts it.
  `CREATE TABLE follow_up_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id TEXT NOT NULL REFERENCES bookings(id),
    kind TEXT NOT NULL CHECK (kind IN ('open', 'accept')),
    at TEXT NOT NULL
  )`,
  'CREATE INDEX follow_up_events_booking ON follow_up_events (booking_id, at)',
  // The page's pay link: made in the org's Stripe ('stripe', with its link id and the
  // total it charges) or pasted by the rep ('rep').
  'ALTER TABLE follow_ups ADD COLUMN pay_url TEXT',
  "ALTER TABLE follow_ups ADD COLUMN pay_source TEXT CHECK (pay_source IS NULL OR pay_source IN ('stripe', 'rep'))",
  'ALTER TABLE follow_ups ADD COLUMN pay_link_id TEXT',
  'ALTER TABLE follow_ups ADD COLUMN pay_amount REAL',
  // The follow-up email draft the rep copies and sends from their own mail.
  'ALTER TABLE follow_ups ADD COLUMN email_subject TEXT',
  'ALTER TABLE follow_ups ADD COLUMN email_body TEXT',
  'ALTER TABLE follow_ups ADD COLUMN email_at TEXT',
  // booking_hook and booking_deliveries held booking-tool webhooks. Nothing reads or writes them: bookings come from calendars.
  `CREATE TABLE booking_hook (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    tool TEXT NOT NULL,
    mapping TEXT NOT NULL CHECK (json_valid(mapping)),
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE booking_deliveries (
    id TEXT PRIMARY KEY,
    received_at TEXT NOT NULL,
    body TEXT NOT NULL CHECK (json_valid(body)),
    status TEXT NOT NULL CHECK (status IN ('booked', 'repeated', 'incomplete', 'moved', 'cancelled', 'ignored')),
    booking_id TEXT,
    missing TEXT CHECK (missing IS NULL OR json_valid(missing))
  )`,
  'CREATE INDEX booking_deliveries_received ON booking_deliveries (received_at)',
  'ALTER TABLE booking_hook ADD COLUMN signing_secret TEXT',
  // Set when the calendar meeting is called off, or a rep removes the call.
  'ALTER TABLE bookings ADD COLUMN cancelled_at TEXT',
  // The booking a calendar event belongs to: made from the event, or shared with another rep's calendar.
  'ALTER TABLE calendar_bots ADD COLUMN booking_id TEXT',
  // Meetings a rep told Prepwon to leave alone: key is event:<Recall event id> or series:<provider series id>.
  `CREATE TABLE calendar_skips (
    calendar_id TEXT NOT NULL,
    key TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (calendar_id, key)
  )`,
  // After the call: the transcript Recall made from the recording, the notes written from it,
  // and what was done with them. `id` is the call's id in `calls` or `calendar_bots`.
  `CREATE TABLE call_notes (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL CHECK (source IN ('booking', 'calendar')),
    booking_id TEXT,
    user_id TEXT,
    bot_id TEXT NOT NULL,
    recording_id TEXT,
    transcript_id TEXT,
    status TEXT NOT NULL CHECK (status IN ('transcribing', 'writing', 'ready', 'failed')),
    transcript TEXT,
    notes TEXT CHECK (notes IS NULL OR json_valid(notes)),
    follow_up TEXT CHECK (follow_up IS NULL OR follow_up IN ('drafted', 'kept', 'skipped', 'failed')),
    crm TEXT CHECK (crm IS NULL OR crm IN ('written', 'skipped', 'failed')),
    error TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  'CREATE INDEX call_notes_booking ON call_notes (booking_id)',
  'CREATE INDEX call_notes_bot ON call_notes (bot_id)',
  // What the app tells reps (notes ready, notes failed). `user_id` null: every member of the org.
  `CREATE TABLE notices (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    kind TEXT NOT NULL,
    text TEXT NOT NULL,
    link TEXT,
    created_at TEXT NOT NULL
  )`,
  'CREATE INDEX notices_created ON notices (created_at)',
  // Where each rep gets a copy of their notices: a Chat SDK channel id on Slack, Teams or Telegram.
  // `install` is the Slack workspace (team id) whose bot token posts there; null on the other platforms.
  `CREATE TABLE notice_channels (
    user_id TEXT NOT NULL,
    platform TEXT NOT NULL CHECK (platform IN ('slack', 'teams', 'telegram')),
    destination TEXT NOT NULL,
    install TEXT,
    label TEXT,
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, platform)
  )`,
  // A meeting bot's time in the call, for the monthly notetaker minutes: start from bot.in_call_recording,
  // minutes once recording.done arrives.
  `CREATE TABLE bot_sessions (
    bot_id TEXT PRIMARY KEY,
    started_at TEXT,
    minutes REAL
  )`,
  // A rep's own answer to "is this meeting a sales call?", over the guess from its guests.
  // sales 1: research the guest and write a report; 0: the bot may join, but no report.
  `CREATE TABLE calendar_marks (
    calendar_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    sales INTEGER NOT NULL CHECK (sales IN (0, 1)),
    created_at TEXT NOT NULL,
    PRIMARY KEY (calendar_id, event_id)
  )`,
  // A rep's rehearsal with an AI playing the owner. `owner` is who it played (hidden problem and numbers
  // included), kept to compare with what the rep found. `booking_id` is null for a call with no booking.
  `CREATE TABLE practice_calls (
    id TEXT PRIMARY KEY,
    booking_id TEXT REFERENCES bookings(id),
    user_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('waiting', 'live', 'done')),
    owner TEXT NOT NULL CHECK (json_valid(owner)),
    transcript TEXT CHECK (transcript IS NULL OR json_valid(transcript)),
    seconds INTEGER,
    end_reason TEXT,
    created_at TEXT NOT NULL,
    started_at TEXT,
    ended_at TEXT
  )`,
  // What the rep found and missed, written once the call is done. `reviewed_at` is the last change of status.
  "ALTER TABLE practice_calls ADD COLUMN review_status TEXT CHECK (review_status IN ('writing', 'ready', 'failed', 'short'))",
  'ALTER TABLE practice_calls ADD COLUMN review TEXT CHECK (review IS NULL OR json_valid(review))',
  'ALTER TABLE practice_calls ADD COLUMN reviewed_at TEXT',
  // The different businesses a playbook covers, copied from its template. Null on the org's own playbooks and older copies.
  'ALTER TABLE playbooks ADD COLUMN variants TEXT CHECK (variants IS NULL OR json_valid(variants))',
  // Margin means what a sale leaves before overhead. Copies still holding the library's old margin take the new one,
  // null where only net profit or a guess was held. A margin the org set has no source and a later updated_at: it stays.
  `UPDATE playbooks SET numbers = json_set(numbers, '$.margin', NULL), sources = json_set(sources, '$.margin', NULL)
    WHERE template_id IN ('injury', 'realestate', 'clinic', 'gym', 'restaurant', 'property', 'moving', 'detailing', 'trucking', 'cleaning', 'roadside', 'salon', 'law', 'online')
      AND (json_extract(sources, '$.margin') IS NOT NULL OR updated_at = created_at)`,
  `UPDATE playbooks SET numbers = json_set(numbers, '$.margin', 0.5), sources = json_set(sources, '$.margin', 'https://www.buzzsprout.com/1056367/19315292/transcript')
    WHERE template_id = 'medspa' AND (json_extract(sources, '$.margin') IS NOT NULL OR updated_at = created_at)`,
  `UPDATE playbooks SET numbers = json_set(numbers, '$.margin', 0.3), sources = json_set(sources, '$.margin', 'https://eyeonhousing.org/2026/04/remodelers-saw-profit-margin-gains-in-2024/')
    WHERE template_id = 'contractor' AND (json_extract(sources, '$.margin') IS NOT NULL OR updated_at = created_at)`,
  // A real call's review against the five numbers and its report's problems. `lines` is the transcript with each side
  // marked, null on calls from before this. `skipped`: the two sides could not be told apart. `reviewed_at` is the last change of status.
  "ALTER TABLE call_notes ADD COLUMN lines TEXT CHECK (lines IS NULL OR json_valid(lines))",
  "ALTER TABLE call_notes ADD COLUMN review_status TEXT CHECK (review_status IN ('writing', 'ready', 'failed', 'skipped'))",
  'ALTER TABLE call_notes ADD COLUMN review TEXT CHECK (review IS NULL OR json_valid(review))',
  'ALTER TABLE call_notes ADD COLUMN reviewed_at TEXT',
  // The GoHighLevel sub-account an owner picked, per connection, when the agency has several.
  `CREATE TABLE crm_sub_accounts (
    account_id TEXT PRIMARY KEY,
    sub_account_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // What the rep typed about a call with no usable recording. Kept apart from `transcript`, so nothing in it is quoted as the owner's words.
  'ALTER TABLE call_notes ADD COLUMN typed TEXT',
  // How the org's prospect pages look: logo, two colours, who to ask. One row.
  `CREATE TABLE page_look (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    look TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // Charged every month, apart from the one-time price and value.
  'ALTER TABLE services ADD COLUMN monthly REAL CHECK (monthly IS NULL OR monthly >= 0)',
  'ALTER TABLE deals ADD COLUMN monthly REAL CHECK (monthly IS NULL OR monthly >= 0)',
  // What the page's Stripe link charges every month, beside pay_amount. NULL on a link made before it could.
  'ALTER TABLE follow_ups ADD COLUMN pay_monthly REAL',
  // A report being made again, or why its last run could not replace it: ReportRun in the server's report/keep.ts.
  'ALTER TABLE reports ADD COLUMN run TEXT CHECK (run IS NULL OR json_valid(run))',
  // Why a booking is left out of the lists though its meeting may well be on: ruled out as a sales call, skipped,
  // or removed by a rep. NULL is listed; a meeting really called off has cancelled_at and no reason here.
  "ALTER TABLE bookings ADD COLUMN hidden TEXT CHECK (hidden IN ('not_sales', 'skipped', 'removed'))",
  // The rep asked for a bot on a meeting that is no sales call; without this, such a meeting gets none.
  'ALTER TABLE calendar_marks ADD COLUMN bot INTEGER NOT NULL DEFAULT 0 CHECK (bot IN (0, 1))',
  // Guests a rep said are no sales call: later meetings with only them are ruled out too.
  `CREATE TABLE not_sales_guests (
    email TEXT PRIMARY KEY,
    created_at TEXT NOT NULL
  )`,
  // Every finished run of a report that found something. `reports` holds a copy of the one in use, named by `version_id`.
  `CREATE TABLE report_versions (
    id TEXT PRIMARY KEY,
    booking_id TEXT NOT NULL REFERENCES bookings(id),
    status TEXT NOT NULL CHECK (status IN ('ready', 'incomplete')),
    content TEXT NOT NULL CHECK (json_valid(content)),
    made_at TEXT NOT NULL
  )`,
  'CREATE INDEX report_versions_booking ON report_versions (booking_id, made_at)',
  'ALTER TABLE reports ADD COLUMN version_id TEXT',
  // Reports from before runs were kept are their call's first saved run.
  `INSERT INTO report_versions (id, booking_id, status, content, made_at)
    SELECT id, booking_id, status, content, updated_at FROM reports WHERE status != 'researching' AND json_array_length(content, '$.facts') > 0`,
  'UPDATE reports SET version_id = id WHERE id IN (SELECT id FROM report_versions)',
  // The company's own FluentCRM, one row. `access` is its WordPress sign-in, encrypted for this company only.
  `CREATE TABLE fluentcrm_connection (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    site TEXT NOT NULL,
    access TEXT NOT NULL,
    connected_at TEXT NOT NULL
  )`,
  // Discord joins the chat apps a rep's notices are copied to: the same table without its CHECK, as notice_links above.
  `CREATE TABLE notice_channels_next (
    user_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    destination TEXT NOT NULL,
    install TEXT,
    label TEXT,
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, platform)
  )`,
  'INSERT INTO notice_channels_next (user_id, platform, destination, install, label, created_at) SELECT user_id, platform, destination, install, label, created_at FROM notice_channels',
  'DROP TABLE notice_channels',
  'ALTER TABLE notice_channels_next RENAME TO notice_channels',
  // A practice call's sound, null when none was recorded. `audio_id` is LiveKit's recording; `audio_offset` is how many
  // seconds into the call it began. The file's place follows from the org and the call.
  "ALTER TABLE practice_calls ADD COLUMN audio_status TEXT CHECK (audio_status IN ('recording', 'ready', 'failed', 'deleted'))",
  'ALTER TABLE practice_calls ADD COLUMN audio_id TEXT',
  'ALTER TABLE practice_calls ADD COLUMN audio_offset REAL',
  // When an owner deleted a real call's recording from Recall. Its words, notes and review stay.
  'ALTER TABLE call_notes ADD COLUMN recording_deleted_at TEXT',
  // The newest notice each member has read; anything newer counts as new to them.
  `CREATE TABLE notices_seen (
    user_id TEXT PRIMARY KEY,
    seen_at TEXT NOT NULL
  )`,
  // The lead leak audit an owner gets after a call. `evidence` is what the page may use from the report and the call, copied
  // when it is made; `inputs` is the owner's numbers and the rep's choices; `live` is the page as it was shared, null before.
  `CREATE TABLE audits (
    booking_id TEXT PRIMARY KEY REFERENCES bookings(id),
    evidence TEXT NOT NULL,
    inputs TEXT NOT NULL,
    live TEXT,
    published_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // What the company charges for an audit, and how many days it comes off the build. No row: no fee.
  `CREATE TABLE audit_fee (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    amount REAL NOT NULL,
    days INTEGER NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // The people a member knows, to find a first client through. Each member sees only their own, and nobody here is researched.
  `CREATE TABLE contacts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    link TEXT,
    closeness TEXT CHECK (closeness IN ('close', 'know', 'while')),
    written_at TEXT,
    followed_up_at TEXT,
    replied_at TEXT,
    created_at TEXT NOT NULL
  )`,
  'CREATE INDEX contacts_user ON contacts (user_id)',
  // What a member says about their work, and the drafts they changed: { close?, know?, while?, follow? }.
  `CREATE TABLE contact_messages (
    user_id TEXT PRIMARY KEY,
    about TEXT NOT NULL CHECK (json_valid(about)),
    drafts TEXT NOT NULL CHECK (json_valid(drafts)),
    updated_at TEXT NOT NULL
  )`,
  // What the daily check has told reps, by what each notice was about, so none is sent twice.
  `CREATE TABLE reminders_sent (
    key TEXT PRIMARY KEY,
    sent_at TEXT NOT NULL
  )`,
  // What a service costs to run, billed by others: the owner's note, and the most it comes to in a month.
  `ALTER TABLE services ADD COLUMN running_note TEXT`,
  `ALTER TABLE services ADD COLUMN running_limit REAL`,
  // A service's paid trial as JSON: price, days, what counts as working, what happens after.
  `ALTER TABLE services ADD COLUMN trial TEXT`,
  // Trials prospects accepted, for the reminder before each ends.
  `CREATE TABLE trials (
    booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    service_id TEXT NOT NULL,
    service TEXT NOT NULL,
    who TEXT NOT NULL,
    days INTEGER NOT NULL,
    ends_at TEXT NOT NULL,
    PRIMARY KEY (booking_id, service_id)
  )`,
  // When the event is booked to end, so the live screen knows the time is nearly over.
  'ALTER TABLE calendar_bots ADD COLUMN ends_at TEXT',
  // The company's own answer to each kind of pushback, copied from a reply on a call. No row: the standard question.
  `CREATE TABLE team_answers (
    kind TEXT PRIMARY KEY,
    answer TEXT NOT NULL,
    saved_by TEXT NOT NULL,
    saved_at TEXT NOT NULL
  )`,
  // Emails drafted some time after a call, for the rep to send from their own mail. `kind` says why: LaterKind in the server's followup/later.ts.
  `CREATE TABLE later_emails (
    booking_id TEXT NOT NULL REFERENCES bookings(id),
    kind TEXT NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (booking_id, kind)
  )`,
  // The service a next offer is for.
  'ALTER TABLE later_emails ADD COLUMN about TEXT',
  // What the company tells every client about accounts, data, cancelling and cover, as JSON in its own words.
  `CREATE TABLE client_keeps (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    answers TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // The company's own finished work, newest first, as JSON: industry, business, what was automated, result, link.
  `CREATE TABLE past_work (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    work TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // A won client's numbers before and after the work, as JSON, and the day they agreed to share the result.
  `CREATE TABLE deal_results (
    booking_id TEXT PRIMARY KEY REFERENCES bookings(id) ON DELETE CASCADE,
    numbers TEXT NOT NULL CHECK (json_valid(numbers)),
    business TEXT NOT NULL,
    did TEXT NOT NULL,
    agreed_on TEXT,
    won_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // The company's own first lines for a live call, as JSON by OpeningKey. No row, or a key left out: the standard line.
  `CREATE TABLE call_opening (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    lines TEXT NOT NULL CHECK (json_valid(lines)),
    updated_at TEXT NOT NULL
  )`,
  // What a rep confirmed by phone before a booked call, as JSON (Confirmed).
  `CREATE TABLE confirm_calls (
    booking_id TEXT PRIMARY KEY REFERENCES bookings(id) ON DELETE CASCADE,
    confirmed TEXT NOT NULL CHECK (json_valid(confirmed)),
    saved_by TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // Deals again without the fixed list of stages, which the app checks: a call can also end with nobody there or a poor fit.
  `CREATE TABLE deals_next (
    booking_id TEXT PRIMARY KEY REFERENCES bookings(id),
    stage TEXT NOT NULL,
    reason TEXT,
    next_step TEXT,
    next_at TEXT,
    value REAL CHECK (value IS NULL OR value >= 0),
    playbook TEXT,
    lever TEXT,
    updated_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    monthly REAL CHECK (monthly IS NULL OR monthly >= 0)
  )`,
  `INSERT INTO deals_next (booking_id, stage, reason, next_step, next_at, value, playbook, lever, updated_by, created_at, updated_at, monthly)
    SELECT booking_id, stage, reason, next_step, next_at, value, playbook, lever, updated_by, created_at, updated_at, monthly FROM deals`,
  'DROP TABLE deals',
  'ALTER TABLE deals_next RENAME TO deals',
  // 1 when only the rep's side joined the call.
  'ALTER TABLE call_notes ADD COLUMN missed INTEGER',
  // When an accepted page's pay link was paid: Stripe said so, or the rep did.
  'ALTER TABLE follow_ups ADD COLUMN paid_at TEXT',
  // Why an owner booked, where the rep changed it. NULL takes it off the list. No row: what was heard on the call.
  `CREATE TABLE why_booked (
    booking_id TEXT PRIMARY KEY REFERENCES bookings(id) ON DELETE CASCADE,
    reason TEXT,
    updated_by TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // What the prospect wrote on the booking form, as JSON (FormAnswer[]). NULL: the invite has none.
  'ALTER TABLE bookings ADD COLUMN form_answers TEXT CHECK (form_answers IS NULL OR json_valid(form_answers))',
  // A call recorded on a rep's own computer. A call can have several: recording may stop and start again.
  // `booking_id` is null until the call is known; `upload_id` is Recall's, null until it gives one.
  // `status` is checked by the app: RecordingStatus in the server's desktop/recordings.ts.
  `CREATE TABLE desktop_recordings (
    id TEXT PRIMARY KEY,
    booking_id TEXT REFERENCES bookings(id),
    user_id TEXT NOT NULL,
    upload_id TEXT UNIQUE,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    started_at TEXT,
    ended_at TEXT,
    minutes REAL
  )`,
  'CREATE INDEX desktop_recordings_booking ON desktop_recordings (booking_id)',
  // SHA-256 (hex) of the secret in the address its live speech is sent to.
  'ALTER TABLE desktop_recordings ADD COLUMN hook_secret TEXT',
  // How a rep chose to record a call: on their computer, or not at all. NULL: the meeting bot.
  "ALTER TABLE bookings ADD COLUMN record_by TEXT CHECK (record_by IN ('computer', 'none'))",
  // Recall's ids for a computer recording once it is uploaded, and for the transcript made from it.
  'ALTER TABLE desktop_recordings ADD COLUMN recording_id TEXT',
  'ALTER TABLE desktop_recordings ADD COLUMN transcript_id TEXT',
  // The note added to the CRM, so it can be taken away again: JSON {crm, contactId, noteId}. `follow_up_at` is when the follow-up
  // page drafted from the notes was last changed by Prepwon: a page changed later was edited by the rep.
  'ALTER TABLE call_notes ADD COLUMN crm_note TEXT CHECK (crm_note IS NULL OR json_valid(crm_note))',
  'ALTER TABLE call_notes ADD COLUMN follow_up_at TEXT',
  // What a rep recorded without a meeting Recall noticed: SoundSource in the domain's call.ts. NULL: a meeting it noticed.
  'ALTER TABLE desktop_recordings ADD COLUMN source TEXT',
];
