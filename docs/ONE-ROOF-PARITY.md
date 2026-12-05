# One roof — feature parity

Inventory for the first shell PR. Nothing in this list has been relocated.
Status is only `not started`, `moved`, or `verified`.

| Status | Meaning |
| --- | --- |
| not started | Still at its source. This PR did not relocate it. |
| moved | Relocated into the planned home in this app. |
| verified | Relocated and checked against the source. |

This PR adds the `/host` shell, re-skins pages that already live here, and adds placeholder tabs. Re-skin is not a move. Player routes are frozen on purpose and stay `not started`.

Planned homes are inside this app (`dcbolt/media-haven`), which serves `host.`, `tv.`, and `media.thefloridahavens.com`. Production branch confirmed from the live Vercel deployment: `claude/media-haven`.

Read on 2026-12-05 from `dcbolt/dcbolt-str` (`main`, `index.html` build stamp `2026-08-09-authfix-b72abc7`) and `dcbolt/havenops` (`apps/ops`). `havenops` also contains `apps/web` (public marketing pages). That app is not an ops surface and is not in the tables below.

No source was unread. Nothing is marked "needs access".

## Counts

| Source | Rows |
| --- | --- |
| media-haven pages, previews, and route handlers | 58 |
| dcbolt-str ops board | 21 |
| havenops `apps/ops` | 20 |
| Target features requested for the unified app | 6 |
| **Total** | **105** |
| moved | 0 |
| verified | 0 |
| not started | 105 |

## (a) media-haven

Shell note, where it applies: the page still does the same work, and it now sits in the dark Haven Ops shell. `/tv`, `/welcome`, `/go`, middleware, and every `/api` route do not.

### Pages and previews

| Route | What it is | Planned home | Status |
| --- | --- | --- | --- |
| `/` | Landing page. Unknown hosts keep it. `host.` and `media.` rewrite only `/` to `/host`; `tv.` rewrites only `/` to `/tv`. | Stay the public front door. Not the admin shell. | not started |
| `/tv` | Guest and signage player. Pairing, guide, standby, farewell. | Stays the player. Must not enter the shell. | not started |
| `/tv?class=` | Player class, including signage. Query is preserved by the root rewrite. | Same player URL. A device's exact address is its identity. | not started |
| `/tv?device=` | Device id. Existing id is kept unless `repair=1`. | Same player URL. | not started |
| `/tv?property=` | Property hint on the player, including fleet thumbnails that iframe a relative `/tv?property=`. | Same player URL. | not started |
| `/tv?preview=standby` and `/tv?preview=lastnight` | Host preview shortcuts for standby and farewell. | Same player URLs, opened from the shell's Preview group. | not started |
| `/welcome?token=` | Guest welcome portal for one stay token. | Stays the guest portal. | not started |
| `/go/[slug]` | Public QR hop. Counts the scan, then redirects. | Stays the public hop. | not started |
| `/host` | Host dashboard: needs-attention list, villa / rented / open counts, check-ins and check-outs, next-14-nights chart, booking source mix, QR scans, Guesty sync, TV pairing, guest-link mint. This PR re-skins it and adds a per-property tonight row from those same loads. | HUD | not started |
| `/host/calendar` | Multi-calendar of synced stays. | Calendar | not started |
| `/host/properties` | Property index, including joined-stay nesting. | Properties | not started |
| `/host/properties/[id]` | Property editor (Wi-Fi, guide sections, feeds, ambience, streaming toggles). This PR adds Overview, Signage and TVs, Tech, and Maintenance tabs. Overview is the editor. The other tabs are placeholders. With no database, a real id shows that shell instead of bouncing to the index. | Property drill-down | not started |
| `/host/tvs` | Screens and devices: fleet grid, pairing, metrics, audio, read-only climate. Device commands stay behind the existing node-control gate. | Property drill-down → Signage and TVs, and Tech, until those panels move. The URL keeps working. | not started |
| `/host/tvs/fixture-preview` | Fleet fixture preview. | Stays with Screens and devices. | not started |
| `/host/signage` | Signage editor and property picker. | Property drill-down → Signage and TVs. The URL keeps working. | not started |
| `/host/media` | Media library, upload, rotation. | Media | not started |
| `/host/turnover` | Turnover checklist. | Maintenance. The nav group is Maintenance; the checklist is still this page. | not started |
| `/host/users` | Host users. | Users | not started |
| `/host/print/[token]` | Printable guest card. | Stays a print view. The shell nav hides when printing. | not started |
| `/host/qr/[token]` | Guest-card QR image. | Stays this route. | not started |
| `/host/login` and `/host/login/google` | Access code plus the existing Google sign-in. One sign-in for the shell. | The shell's only sign-in. | not started |
| `/host/logout` | Clears the host session. | Same. | not started |
| `/host/messages` | New placeholder. Does not read a second inbox. | Messages and Alerts | not started |
| `/roadmap.html` | Living roadmap board (data is in the database; this PR does not write a row). | Roadmap | not started |
| `/tv-sw.js` and `/tv-sw-policy.js` | Player service worker. | Stays with the player. | not started |

### API routes

Every API stays where it is. Planned home is "unchanged" until a later PR has a reason to version one. None of these get the shell.

| Route | What it is | Planned home | Status |
| --- | --- | --- | --- |
| `/api/tv/state` | Player poll. | Unchanged | not started |
| `/api/tv/command` | Player command queue. | Unchanged | not started |
| `/api/tv/command/[id]` | One player command. | Unchanged | not started |
| `/api/tv/offline-alerts` | Offline-screen alerts. | Unchanged | not started |
| `/api/guesty/fields` | Guesty field check. | Unchanged. No second Guesty reader. | not started |
| `/api/guesty/health` | Guesty health. | Unchanged | not started |
| `/api/guesty/sync` | Guesty sync. | Unchanged | not started |
| `/api/guesty/webhook` | Guesty webhook. | Unchanged | not started |
| `/api/host/dashboard` | Dashboard actions (sync, pair, mint, rename). | HUD actions | not started |
| `/api/host/tvs` | Fleet list for the screens page. | Signage and TVs | not started |
| `/api/host/device-action` | Host device action. Gated with the node-control flag. | Tech, after SECURITY and a GO for control. | not started |
| `/api/host/signage` | Signage save. | Signage and TVs | not started |
| `/api/host/property` | Property editor save. | Property Overview | not started |
| `/api/host/joined` | Joined-stay groups. | Properties | not started |
| `/api/host/media/health` | Browser-shaped media health check. | Media | not started |
| `/api/host/media/listing-check` | Listing media check. | Media | not started |
| `/api/host/media/meta` | Media metadata. | Media | not started |
| `/api/host/media/pull-upload` | Pull upload. | Media | not started |
| `/api/host/media/rotation` | Rotation save. | Media | not started |
| `/api/host/media/upload` | Upload. | Media | not started |
| `/api/host/media/upload-verify` | Upload verify. | Media | not started |
| `/api/host/campaigns` | Campaigns. | Media / signage | not started |
| `/api/host/channels` | Channels. | Signage and TVs | not started |
| `/api/host/mode-hooks` | Mode hooks. | Signage and TVs | not started |
| `/api/host/takeover` | Emergency takeover. | HUD | not started |
| `/api/host/users` | Host users API. | Users | not started |
| `/api/media/upload` | Media upload (non-host path). | Media | not started |
| `/api/alerts/run` | Alert runner. | Messages and Alerts, later | not started |
| `/api/auth/google` | Google verifier. | The existing host sign-in. | not started |
| `/api/subscribe` | Subscribe. | Unchanged | not started |
| `/api/subscribe/unsubscribe` | Unsubscribe. | Unchanged | not started |
| `/api/roadmap` | Roadmap board API. | Roadmap | not started |
| `/api/admin/migrate` | Migration helper. | Unchanged. This PR runs no migration. | not started |

Page and route rows above: 25 pages/previews/assets + 33 API routes = 58.

## (b) dcbolt-str — ops.thefloridahavens.com

One `index.html` plus three API files. Google sign-in is an allowlist gate in `data/access.js`. Names and addresses from that file are not copied here.

| Feature | Source | Planned home | Status |
| --- | --- | --- | --- |
| Property board | `index.html` `#panel-board` | HUD, then property drill-down | not started |
| Alert banners (bookings, booking inquiries, website inquiries, guest messages) | `#alertBanners` | Messages and Alerts | not started |
| Alerts list with filters (all, bookings, inquiries, website, messages, ops), mark seen, browser alerts | `#panel-alerts` | Messages and Alerts | not started |
| Tab-title count when alerts are open | `document.title` set to a count plus the product name | Messages and Alerts | not started |
| Tasks and todos | `#panel-tasks` | Maintenance | not started |
| Maintenance by trade | `#maintCats` | Maintenance, and the property Maintenance tab | not started |
| Schedule, holds, and maintenance | `#maintSched` | Maintenance | not started |
| Booking Gantt on the board (compact) and the Gantt tab (8 weeks): bookings, open nights, service days | `#boardCal`, `#calendarFull` | Calendar | not started |
| Service week on office signage: next 14 days of labor and openings | signage slide labeled Service | Calendar, and office signage | not started |
| Insights (readiness, pace, risk) | `#panel-insights` | HUD. Financial fields stay in the source app. | not started |
| Needs-attention column | `#alerts` | HUD and Messages and Alerts | not started |
| This week | `#week` | HUD | not started |
| Portfolio snapshot | `#snap` | HUD | not started |
| Office TV signage `?signage=1`, optional `rotate` seconds | `#signage`, TV Feed button | Property Signage and TVs. Not the guest `/tv` player. | not started |
| Feed-stale banner | `#feedStaleBanner` | HUD | not started |
| Sign-in, who-am-I, sign out, refresh | header | The existing host sign-in. One session, not a second gate. | not started |
| `api/feed.js` | Device-key gate, then a server-side relay of the HavenOps summary, reduced by the allowlist | Read-only feed behind the existing host session, later | not started |
| `api/feed-tv-subset.js` | Allowlist: property id, name, status, counts; task title, due, priority, status. Drops financial count keys. | Same relay. Do not widen it in the shell. | not started |
| `api/tv-device-auth.js` | Per-device key check for that relay | Device auth for office signage, later. Not the guest player. | not started |
| Supporting checks | `scripts/feed-fetch.behavior.mjs`, `scripts/feed-proxy.behavior.mjs`, `scripts/no-pii-in-public-data.mjs` | Keep beside the relay when it moves. | not started |
| Property id list used by the board | `data/properties.js` | Properties already synced in this app. Do not fork a second list. | not started |

21 rows.

## (c) havenops `apps/ops`

Host in the ops board's own links: `https://havenops.vercel.app`. Sensitive pages sit behind `enforceSensitivePageAccess`.

| Feature | Source | Planned home | Status |
| --- | --- | --- | --- |
| Dashboard: tasks due, property cards, turnover ticker, new task, photo capture button | `app/(sensitive)/page.tsx`, `dashboard-client.tsx` | HUD | not started |
| Properties grouped by collection | `app/(sensitive)/properties/page.tsx` | Properties | not started |
| Property detail | `app/(sensitive)/properties/[id]/page.tsx` (page file present; body not line-read) | Property drill-down Overview | not started |
| Multi-calendar | `app/(sensitive)/calendar/page.tsx` | Calendar. This app already has its own multi-calendar; do not add a second Guesty reader. | not started |
| Task list | `app/tasks/page.tsx` | Maintenance | not started |
| Task detail with before/after camera photos, including complete-with-photo | `app/tasks/[id]/task-detail-client.tsx` | Maintenance, per property | not started |
| Vendor directory | `app/directory/page.tsx` | Maintenance, or a later Directory group | not started |
| Gated static ops board | `app/board/[[...path]]/route.ts` serves `content/board` | HUD / the ops board merge. Do not mount it on `/tv`. | not started |
| Unlock gate: family password, optional Google or email so task sync can run | `app/unlock/page.tsx` | The existing host sign-in. Do not add a second password. | not started |
| Auth callback | `app/auth/callback/route.ts` (file present) | Existing Google callback on `/host/login/google` | not started |
| Session probe | `app/api/auth/session/route.ts` (called by the unlock page) | Existing host session | not started |
| Unlock API | `app/api/unlock/route.ts` (called by the unlock page) | Do not port the second gate | not started |
| Feed summary: properties, tasks, task photos, inbox counts, calendar segments | `app/api/feed/summary/route.ts` | Read-only HUD feed, later, through one reader | not started |
| Feed inbox: messages, complaints, inquiries | `app/api/feed/inbox/route.ts` | Messages and Alerts | not started |
| Feed health: open-task count and latency | `app/api/feed/health/route.ts` | HUD | not started |
| Board summary API | `app/api/board/summary/route.ts` (file present; shares the summary builder per the feed file's comment) | HUD | not started |
| Tasks API: list, upsert with photos, status patch | `app/api/tasks/route.ts` | Maintenance | not started |
| Task migrate route | `app/api/tasks/migrate/route.ts` (file present; body not line-read) | Maintenance, only with an explicit migration GO | not started |
| Google Sheet task sync, both directions | `app/api/sheet/tasks/route.ts` and `apps-script/Code.gs` | Maintenance. Sheet token stays in the source deploy. | not started |
| App proxy | `proxy.ts` (file present; body not line-read) | Revisit when the ops app is mounted. Not this shell. | not started |

20 rows.

## Target features

These are the outcomes Devin asked for. They are not extra apps.

| Feature | Source today | Planned home | Status |
| --- | --- | --- | --- |
| Master HUD for hosts | This app's `/host` dashboard, plus the ops board's snapshot, week, and alerts, plus the HavenOps dashboard | `/host` | not started |
| Per-property drill-down: Overview, Signage and TVs, Tech, Maintenance | Editor is `/host/properties/[id]`. Signage and TVs are `/host/signage` and `/host/tvs`. Other panes are placeholders that link to today's URL. | `/host/properties/[id]` | not started |
| Phone-photo maintenance: tasks assigned per property | HavenOps `/tasks` and `/tasks/[id]` (camera, before/after). Ops board maintenance and tasks tabs. This app's turnover checklist. | Maintenance, and the property Maintenance tab | not started |
| Schedule those tasks into vacant windows from the booking calendar | Not found as its own function in the files read. Open nights exist on the ops Gantt and in this app's calendar. The scheduler that writes tasks into those windows does not. | Maintenance, fed by Calendar | not started |
| Two-way Dunes node link | This app's screens page already shows sample metrics, audio, and read-only climate, and keeps device commands off until the node gate is on. No two-way link is in this PR. | Property Tech tab. Read-only reporting first. Control only behind SECURITY and a GO. | not started |
| Pool, climate, and audio panels | Audio and read-only climate bands exist on `/host/tvs` as sample data until a node syncs. No pool panel was found. | Property Tech tab | not started |

6 rows.

## This PR, on purpose

- Shell, nav, and dark tokens: `app/host/haven-ops.css`, `app/host/layout.tsx`, `app/host/nav.tsx`. Tokens are scoped to `.haven-ops`.
- HUD property row uses `lib/host-property-status.ts` and the dashboard's existing property, reservation, and TV loads.
- Placeholder copy lives in `app/host/shell-ui.tsx` and `app/host/messages/page.tsx`.
- Player freeze: `tests/player-surface-freeze.mjs`.
