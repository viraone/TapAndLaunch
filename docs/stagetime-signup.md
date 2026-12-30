# StageTime PNW sign-up (Read The Room)

_Last checked: 2026-10-03._ The weekly open-mic sign-up for the Read The Room show, moving from stagetimepnw.com to
`https://stagetimepnw.tapandlaunch.com/signup`. **Planned full launch: Friday Oct 23, 2026** (final test round Thu Oct 22).

## What a comic sees

- Requests are open from **Friday 9:40 PM until Thursday 10:00 PM** (Seattle time). The page shows the next show date and an
  "Open" pill.
- They sign in with an **emailed 6-digit code** (no password), then fill one request form (stage name, Instagram, performed
  before, two agreements) and see the "on the request list" card.
- Thursday 10 PM to Friday 6 AM: requests are closed and the page says so.
- Friday from 6 AM until requests reopen, signed-in comics see their status ("You're in!", or a kind not-selected message) and
  the lineup. Signed-out visitors never see names.
- Each Friday at 9:40 PM a scheduled job clears last week's requests.

## How it is built

| Part | Where |
|---|---|
| The page (a block of type `open_mic_signup` on the StageTime app) | `src/components/pwa-runtime/OpenMicSignupRuntime.tsx`; window and show-day logic in `src/lib/openmic/` |
| The request list, sign-in, settings | Supabase project **rickshaw-open-mic** (table `signups`). A database trigger rejects requests outside the window. Visitors can only read request ids; a signed-in comic reads only their own request (2026-10-03) |
| Lineup (who is on, how long, what time) | The host fills in a Google Sheet. The `lineup-feed` edge function reads it with a service account and returns only names, set lengths and times |
| Scheduled jobs (pg_cron in rickshaw-open-mic) | `rickshaw-weekly-signup-reset` (every 30 min, acts after Fri 9:40 PM), `sync-verified-signups` (every minute, copies verified requests to the sheet), `notify-selected-comics` (every 2 min; **kept switched off**, the host emails selections by hand) |
| Edge functions and their migrations | The separate StageTime repo (`slotted-killer`), not this one |

The block's settings (in the app's page JSON) include `supabase_url`, `anon_key` (public), `time_zone`, open/close weekday and
minute, and `lineup_url`. A one-off `closed_until` (ISO 8601 with offset) keeps requests closed past the weekly
reopening until that moment, e.g. reopen Saturday noon after one show; it expires by itself. `lineup_preview_emails`
(an array of emails) lets those signed-in test accounts see the show-day lineup screen at any time, before Friday;
everyone else sees the usual screen. The database side has the same
weekday rule in `is_signup_window_open` (rickshaw-open-mic), so a one-off hold needs a dated clause there too
(`docs/private/stagetime-reopen-sat-oct24-db.sql` is the pattern). **The show-day lineup stays off until `lineup_url` is set on the live block.**

The app's theme can carry `home_redirect` (an http(s) address): visitors to the home page ("/") get a 307 there, while /lineup, /remote, /profile and the rest keep working. StageTime used it from Oct 23, 2026 to send everyone to stagetimepnw.com/halloween for the costume-contest week (docs/private/stagetime-halloween-redirect.sql turns it on and off; removing the key brings the app back with no deploy; `home_redirect_until`, an ISO time with offset, ends it by itself: set to Thu Oct 29, 2026 11:00 PM so comics get the show-day screen and lineup back for the Halloween show). `home_redirect_unless: "openmic-hosts"` keeps the hosts out of it: every tab switch (lib/pwa/nav-flags.ts) is mirrored in a cookie `tl_nav_<switch>`, and the home page is served as usual when that cookie is "1". Without the cookie the page is served with one line of script that reads the same switch from localStorage before drawing and leaves unless it is on, so a host's Home Screen app (own storage, no address bar) works with nothing to do; the "/" address answers 200 now, not 307. `home_redirect_notice` ({title, text, button, seconds}) shows a full-screen card first ("Halloween Costume Contest this week… regular open mic continues after the 10/30/2026 contest show"), then goes on after the countdown or the button.

**Lineup page for the venue** (block view `"lineup"`, `src/components/pwa-runtime/OpenMicLineupRuntime.tsx`, branch
`rickshaw-lineup`, 2026-10-21): `/lineup` is a full-screen website page, not the phone column. It covers the app's header
and tab bar and fills a laptop or TV at the Rickshaw: the show, the date and the clock across the top, then the lineup
from the sheet (names, set lengths, start times; two columns on a wide screen, numbered) in type that reads across the
room, with the comic whose start time has passed marked "On stage". Shown on show day from 6 AM until requests reopen;
the rest of the week it names the next show. Refreshes from the sheet every minute (the function caches 30 seconds).
Not in the tab bar; opened by its address. `docs/stagetime-lineup-page.sql` adds the page to the live app with its own
`lineup_url`; the Sign-Up block's `lineup_url` is still unset, so what comics see is unchanged. Rows the host doesn't want
shown (a test row, say) have to be deleted from the sheet. Local preview: `http://stagetimepnw.localhost:3100/lineup?preview=1`
(as if it were Friday 7:30 PM, mid-show; compiled out of production).

**Remote tab** (block view `"remote"`, `src/components/pwa-runtime/OpenMicRemoteRuntime.tsx`, hosts only, 2026-10-21):
the remote control for the lineup screen. Next / Back / tap a comic moves the **lineup spotlight**, one row in
rickshaw-open-mic (`lineup_spotlight`, slotted-killer migration `20261021000000`: anyone can read it, only
`host_chat_members` can update it, realtime on; `src/lib/openmic/spotlight.ts`). The board at /lineup shows the
highlighted comic as a solid row with no words. The comic's own phone (the show-day screen, `mine` row from the
feed, which needs the `lineup-feed` function at slotted-killer commit 2a70d4f or later) shows a "You're up next!"
card, buzzes, and posts a system notification if that browser already allows them; there is no push to a closed
app. The spotlight is kept per show date, so last week's never shows. `docs/stagetime-remote-tab.sql` adds the
page, the tab (`show_if: "openmic-hosts"`, after Profile) and sets `lineup_url` on the Sign-Up block, which turns
the comics' show-day screen on. Local preview of the comic's card: `/signup?preview=up-next`.

**Up-next push to a closed phone** (2026-10-23): the page-side card above only reaches a phone with the app open, so
the Remote tab also has the server push. A comic turns it on once from the "Get buzzed when you're up next" card
(`OpenMicPushOptIn.tsx`, on the show-day screen while they're on or may still be put on the lineup, and on the
Profile tab); on iPhone that needs the app on the Home Screen first, and the card says so. The phone's subscription
goes to `POST /openmic/push/subscribe` with the comic's own token from the show's project and their stage name, into
`openmic_push_subscriptions` (TapAndLaunch DB, migration 0048; service role only, nothing to do with `app_members`).
After `setSpotlight` succeeds the Remote tab calls `POST /openmic/up-next` with the host's token and the lineup row's
name; the server checks `is_host_chat_member` against the show's project (`src/lib/openmic/push-server.ts`), then
pushes "You're up next!" (tap opens `/`) to every phone whose `name_key` (lower-cased, spaces collapsed) matches,
dropping subscriptions the push service says are gone. A phone that is on re-sends its subscription whenever its
name changes, so on show day it is stored under the exact lineup-row name (`feed.lineup[mine].name`). The host sees
"Buzzed X's phone." / "X hasn't turned on notifications on a phone." under the buttons. Pure parts and tests:
`src/lib/openmic/push.ts`. Needs the VAPID env vars (already on Vercel). Not yet seen end to end on a real phone.

The **Profile** tab (stage name, Instagram, email, and the Sign Out button) is the same block type with `"view": "profile"`
in its settings (`src/components/pwa-runtime/OpenMicProfileRuntime.tsx`). The Sign-Up page's "Signed in as" row has no
Sign Out button. `docs/stagetime-profile-tab.sql` added the Profile page and its tab to the live app on 2026-10-18; the
Sign-Up & Lineup tab is still added at launch.

Since 2026-10-18 (`docs/stagetime-signup-home.sql`) **Sign-Up is the home page** and the tab bar is just Sign-Up & Lineup
and Profile; the open mic list (Home) and Submit Your Open Mic left the bar (the list lives on stagetimepnw.com; their
pages still exist). `/signup` forwards to `/`. The test sign-out link is now `/?signout` (a bare `?signout` is dropped by
the forward; `?signout=1` survives it).

**Hosts tab** (2026-10-18): a group chat for the show's three hosts, text and photos, no alerts. Same block type
with `"view": "hosts"` (`src/components/pwa-runtime/OpenMicHostsRuntime.tsx`), added by `docs/stagetime-hosts-tab.sql`.
Data lives in rickshaw-open-mic (slotted-killer migration `20261018000000_host_chat.sql`): `host_chat_members` (email
and shown name: Viradeth, Nick, Noah; to add a host, insert a row), `host_messages` (members only, author set by a
trigger), private bucket `host-chat`, realtime on. The tab carries `show_if: "openmic-hosts"`: the bar shows it only
once the StageTime screens have asked `is_host_chat_member()` for the signed-in person (`src/lib/pwa/nav-flags.ts`,
`src/lib/openmic/host-chat.ts`); everyone else sees two tabs. The page itself tells a non-host it is hosts only.
For hosts the first tab reads **Home** with a house icon instead of the pencil (`label_if` on the Sign-Up tab:
`{"flag": "openmic-hosts", "label": "Home", "icon": "home"}`, `docs/stagetime-host-home-label.sql`); everyone else sees Sign-Up & Lineup. The Sign-Up screen for a host also has a
**Messages** card under "Signed in as" (`OpenMicHostInbox.tsx`): "0 new" when nothing is waiting, otherwise the
comedian threads with unread messages (from `comedian_threads()`) and new hosts-chat messages. The hosts chat has no read
marks in the database, so "new" there is counted from what that phone last showed (`localStorage`,
`host-chat-seen:<user id>` in `src/lib/openmic/host-chat.ts`). Previews: `/?preview=host` and `/?preview=host-empty`.
The builder API's tab schema (`src/app/api/apps/[appId]/route.ts`) now keeps `show_if` and `label_if`; before, a Save
settings in the builder would have dropped them.

**Message the Hosts tab** (2026-10-18): a signed-in comedian's private line to the hosts (running late, "can I go
later?"). Block view `"messages"` (`OpenMicMessagesRuntime.tsx`), added by `docs/stagetime-message-hosts-tab.sql`; its
tab carries `show_if: "openmic-comic"` (any signed-in non-host). One thread per comedian in `comedian_messages`
(rickshaw-open-mic, migrations `20261018010000` and `20261018020000`): a comedian reads and posts only their own
thread, hosts every thread; the author is set by a trigger. The hosts read and answer in the **Hosts tab**, which now
has two parts: "Hosts chat" and "Comedians" (an inbox from `comedian_threads()`, with per-host unread counts kept in
`comedian_thread_reads`). New comedian messages email all hosts: the `notify-hosts` function runs every minute
(cron `notify-hosts-of-comedian-messages`, same secret as the signup sync) and sets `hosts_notified_at`;
`{"test_to": "you@example.com"}` sends a sample. Photos: private bucket `comedian-chat`, a folder per comedian. The
thread screen is shared code: `OpenMicChatThread.tsx`.

**AI tab** (block view `"ai"`, `src/components/pwa-runtime/OpenMicAiRuntime.tsx`, hosts only, 2026-11-03): the lineup
helper, a chat about the show-night lineup that also understands lineup edit commands. The route
`src/app/published-apps/[appSlug]/openmic/ai/route.ts` reads `lineup_url` on the server (names, set lengths and times
only, never emails or the viewer's own row). It asks OpenRouter first with `OPENROUTER_API_KEY` (`OPENROUTER_MODEL`
is optional, default `deepseek/deepseek-v4.1-flash`), then DeepSeek with `DEEPSEEK_API_KEY` (`DEEPSEEK_MODEL` is
optional, default `deepseek-flash`), then the Studio's Qwen when `STUDIO_AI_URL` and `STUDIO_AI_KEY` are set, then
Gemini with `GEMINI_API_KEY`. Without any of them the tab says "The AI isn't connected yet." It allows 20 messages a
minute per host. It is **preview only until the in-app lineup ships**: every change it understands comes back as
"Would …" plus the same line pointing at the sheet, and nothing is written to the sheet, the database or the lineup.
`docs/private/stagetime-ai-tab.sql` swaps the Tally tab for AI in the bar (same position) and deletes the Votes page.
Local preview: `/ai?preview=1` (compiled out of production).

A page opened from the tab bar used to stay invisible until a refresh (the fade-in observer only looked once); fixed
2026-10-18 in `src/components/pwa-runtime/Look.tsx` with a MutationObserver.

## Testing

- A local-only preview shows every show-day screen with a made-up comic:
  `http://localhost:3100/signup?preview=selected` (also `not-selected`, `no-request`, `pending`, `closed-night`, `signed-out`).
  It is compiled out of production builds.
- Profile tab preview: `/profile?preview=signed-in` and `/profile?preview=signed-out` (local only, same rule).
- On a phone on the same Wi-Fi: `npm run dev:phone`, then open `http://{Mac IP}:3101/signup?preview=selected`.
- The manual test plan ("StageTime PNW · Open-mic sign-up - Pass 1.0") is on the `preview-links` branch:
  `docs/stagetime-regression-tests.csv` and `docs/stagetime-regression-report.html`.

## Wording rules

Say "selections", never "picks". There is no standby list. Comics who are not selected get no email; the page tells them.
