# Teamspace — reference clone

**Teamspace** is an independent reference implementation inspired by Microsoft Teams web, built for learning. It is **not affiliated with or endorsed by Microsoft**. All names, people, teams, and data are fictional; no real logos or assets are used.

A full workspace collaboration app: teams and channels with threaded posts, direct and group chats, scheduled meetings with simulated join presence, a calendar, simulated files, an activity feed, global search, settings — plus creative extras (channel tabs, meeting action items, praise badges, shift rosters, approval workflows).

## Features

### Core
- **Auth** — register/login with bcryptjs (cost 12) + `jose` JWT in an httpOnly cookie; `GET /api/auth/me` returns `{user:null}` (200) when signed out.
- **Presence** — Available / Busy / Do not disturb / Away / Appear offline, shown as dots on every avatar; **Focus time** preset sets DND + status message.
- **Teams** — create/edit (owner), join public teams, leave (sole owner blocked), members with owner/member roles, add/promote/demote/remove.
- **Channels** — create/edit per team, standard/private types, teams→channels tree in the second pane.
- **Posts** — channel posts with threaded replies, emoji reactions (toggle), pin, bookmark/save, edit/delete (author-only), `@Firstname` mentions → activity notifications.
- **Chat** — 1:1 DMs (find-or-create) and group chats; send/edit/delete/react/reply-with-quote; unread counts; grouped message rows.
- **Meetings** — schedule with attendees/team/channel, RSVP (accepted/tentative/declined), join/leave simulated presence roster, live status.
- **Calendar** — your meetings grouped by day for the coming week (prev/next week paging).
- **Files** — simulated file metadata per channel/team (name, size, type, uploader); add/delete; honest "simulated" labeling.
- **Activity** — mentions, invites, praise, approval decisions; unread badge, mark-all-read, deep links; Saved tab for bookmarked posts.
- **Search** — global search across people, teams, channels, posts, chats, files, meetings; regex-escaped, min 2 chars, recent searches remembered.
- **Settings** — profile (name/title/bio/status), presence, notification preferences, people directory, change password, sign out.

### Creative enhancements
1. **Channel tabs (simulated docs/links)** — pin doc/link/website/list tabs to a channel header; each opens a simulated embed panel. Duplicate names rejected.
2. **Meeting notes → action items** — attendees edit notes and maintain an action-item checklist with owners and done state; presence roster shows who is "in" the meeting.
3. **Praise badges (simulated)** — send an emoji badge + note to a teammate from any post or the team details pane; a per-team praise wall collects them. Self-praise rejected.
4. **Shift schedule roster (simulated)** — weekly roster per team: assignee (or open shift), times, role, notes; overlapping shifts for one person rejected.
5. **Approval requests (simulated workflow)** — members request leave/budget/access/equipment; owners approve/deny with a note; requester is notified; double-decide returns 409.
6. **Focus-time auto presence** — one-click preset from the avatar menu: DND + "Focusing — please ping later"; any manual presence change clears it.

## Scalability notes
- **Modular monolith**: thin routes (`app/api/**`) → services own logic + authorization (`lib/services/*`) → Mongoose models (`models/index.ts`). UI never touches the DB.
- **Indexes match queries**: compound cursor indexes on posts/messages/activity, unique `(teamId,userId)`, `(chatId,userId)`, `(channelId,name)`, text indexes for search.
- **Cursor pagination** (opaque base64 `{createdAt,_id}`) for posts/messages; server clamps `limit` to 1–100 and `page` to 1–10000. Offset only where appropriate.
- **Lean + batched hydration**: `.lean()` + projections everywhere; foreign users hydrated with one `$in` query + `Map` (≤5 queries/request budget).
- **Stateless auth**: JWT in httpOnly cookie; no server-side session memory. Ownership-hiding 404s (non-members cannot tell a resource exists); 403 only when visible but forbidden.
- **Atomic counters** for `memberCount`/`replyCount` (`$inc`), denormalized chat previews refreshed on send.
- **Realtime-ready**: mutations publish event-shaped payloads via `lib/events.ts#publish` (currently a logged no-op seam for SSE/WebSocket later); clients poll with backoff via `useLiveQuery`.
- **Search safety**: `escapeRegex()` + trim/max-length + result caps on every query.
- Production would add: real email/push adapters behind the same service seams, object storage for files, rate limiting, and a WebSocket gateway behind `publish()`.

## Setup
Prerequisites: Node 20+, local MongoDB on `127.0.0.1:27017`.

```bash
npm install
cp .env.example .env.local   # then set a real JWT_SECRET (32+ chars)
npm run seed                 # idempotent — safe to run twice
npm run dev                  # http://localhost:4021
# or production:
npm run build && npm run start
```

## Environment

| Variable | Required | Example | Purpose |
|----------|----------|---------|---------|
| `PORT` | No (default 4021) | `4021` | Server port (pinned for this clone) |
| `MONGODB_URI` | Yes | `mongodb://127.0.0.1:27017/teams_ref` | Mongo connection string (own `_ref` database) |
| `JWT_SECRET` | Yes (32+ chars) | `change-me-…` | Signs session JWTs |
| `COOKIE_SECURE` | No | `1` | Set `Secure` on the session cookie (HTTPS deployments) |

## Demo accounts

All seeded accounts share password **`Demo1234!`** (bcrypt-hashed in DB).

| Email | Role | Try first |
|-------|------|-----------|
| `maya@northwind.example.test` | Owner, Platform Engineering | Post in #engineering, schedule a meeting, approve Liam's leave request |
| `priya@northwind.example.test` | Owner, Design Guild | Open the praise wall, review the onboarding crit thread |
| `liam@northwind.example.test` | Member | Reply to the cursor-pagination RFC, join the live standup |

Seeded world: 16 users, 2 teams, 18 memberships, 6 channels, 13 posts, 1 saved post, 3 chats (8 chat memberships, 7 messages), 4 meetings, 5 files, 3 channel tabs, 3 praise badges, 4 shifts, 3 approvals, 4 activity items.

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run seed   # counts printed
npm run seed   # identical counts — idempotence proof
PORT=4021 npm run start &
BASE_URL=http://localhost:4021 npm run smoke
```

## API

Envelope: success `{ ok: true, data, meta? }`, failure `{ ok: false, error: { code, message, details? } }`. Errors: 400 validation · 401 unauthenticated · 403 visible-but-forbidden · 404 not found or hidden · 409 conflict · 410 gone · 503 DB down.

| Method | Path | Auth | Summary |
|--------|------|------|---------|
| GET | `/api/health` | — | DB ping |
| POST | `/api/auth/register` · `/login` · `/logout` | —/—/user | Session lifecycle (httpOnly cookie) |
| GET | `/api/auth/me` | optional | `{user}` or `{user:null}` |
| GET | `/api/users` | user | People directory |
| PATCH | `/api/users/me` · `/api/users/me/presence` | user | Profile/preferences · presence (+focus preset) |
| POST | `/api/users/me` | user | Change password (current + new; wrong current 401, weak/same 400) |
| GET/POST | `/api/teams` | user | My teams · create team |
| GET/PATCH | `/api/teams/:id` | member/owner | Team detail · edit |
| POST | `/api/teams/:id/join` · `/leave` | user/member | Join public team · leave |
| GET/POST | `/api/teams/:id/members` | member/owner | List · add member |
| PATCH/DELETE | `/api/teams/:id/members/:userId` | owner | Set role · remove |
| POST | `/api/teams/:id/channels` | member | Create channel |
| PATCH | `/api/channels/:id` | owner | Edit channel |
| GET/POST | `/api/channels/:id/posts` | member | Cursor-paged posts · create post/reply |
| GET | `/api/channels/:id/pinned` · `/tabs` | member | Pinned posts · channel tabs |
| POST | `/api/channels/:id/tabs` | member | Add simulated tab |
| PATCH/DELETE | `/api/posts/:id` | author | Edit/pin · delete |
| GET | `/api/posts/:id/replies` | member | Thread replies |
| POST | `/api/posts/:id/reactions` · `/save` | member | Toggle reaction · bookmark |
| GET | `/api/posts/saved` | user | Bookmarked posts |
| GET/POST | `/api/chats` | user | My chats · DM/group create |
| GET/POST | `/api/chats/:id/messages` | member | Messages · send |
| POST | `/api/chats/:id/read` | member | Mark read |
| PATCH/DELETE | `/api/messages/:id` | author | Edit · delete |
| POST | `/api/messages/:id/reactions` | member | Toggle reaction |
| GET/POST | `/api/meetings` | user | My meetings · schedule |
| GET/PATCH/DELETE | `/api/meetings/:id` | attendee/organizer | Detail · edit · delete |
| POST | `/api/meetings/:id/join` · `/leave` | attendee | Simulated presence |
| PATCH | `/api/meetings/:id/rsvp` · `/notes` | attendee | RSVP · notes + action items |
| GET | `/api/calendar` | user | Meetings in date range |
| GET/POST | `/api/files` | member | List (filter channel/team) · add metadata |
| DELETE | `/api/files/:id` | uploader | Remove |
| GET | `/api/activity` | user | Feed + unread count |
| POST | `/api/activity/read-all` | user | Mark all read |
| GET | `/api/search?q=` | user | Global search (escaped, ≥2 chars) |
| POST/GET | `/api/praise` | user/member | Send badge · praise wall |
| DELETE | `/api/tabs/:id` | creator | Remove tab |
| GET/POST | `/api/shifts` | member | Roster · add shift |
| DELETE | `/api/shifts/:id` | creator | Remove shift |
| GET/POST | `/api/approvals` | member | List · request |
| PATCH | `/api/approvals/:id/decide` | owner | Approve/deny |

## Simulation boundary
- **Real**: auth (bcrypt + JWT cookie), all CRUD, permissions/ownership hiding, pagination, search, activity notifications, approval state machine, seed idempotence.
- **Simulated** (labeled in UI with badges/banners): meeting/call presence (no audio/video), file storage (metadata only, `simulated://` URLs), channel tab embeds, email/push delivery (in-app activity only), shift roster notifications.
- Seams: `lib/events.ts#publish` for realtime fan-out; services are the only place adapters would be swapped.

## Known limitations
- No realtime push — lists poll every 12–30s with backoff (by design; swap `useLiveQuery` internals for SSE later).
- Private channels are a label only — visibility still follows team membership.
- Mentions match by first/full name substring; no autocomplete dropdown.
- File "download" is intentionally a no-op toast explaining the simulation.
- Meeting join does not enforce time windows; anyone invited can join anytime (presence demo).
- Single workspace; no multi-tenancy, SSO, or password-reset flow (signed-in users can change their password in Settings).
