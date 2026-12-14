# Teamspace — reference clone

Teamspace is an independent reference implementation inspired by Microsoft Teams, built for learning. It is **not affiliated with or endorsed by Microsoft**. All people, teams, companies, and data are fictional; no real logos, artwork, or assets are used.

A full-stack collaboration workspace: teams and channels with threaded posts, 1:1 and group chat, meetings with simulated presence, a calendar, simulated files, an activity feed, global search, and settings — plus creative enhancements (channel tabs, praise badges, meeting action items, shift rosters, approval workflows).

## Features

### Auth & presence
- Register / login / logout with bcryptjs password hashing and a `jose` JWT in an httpOnly cookie (7-day expiry).
- Presence statuses (Available, Busy, Do not disturb, Away, Appear offline) plus a **Focus time** preset that sets DND with a status message.
- Profile editing (name, title, bio, status message) and notification preferences.

### Teams & channels
- Create teams (public/private, tile color), join public teams, leave teams (sole owner blocked).
- Member management: add members, promote/demote owner/member roles, remove members (last-owner protections).
- Channels per team with create/edit, standard/private type, duplicate-name protection.
- Ownership hiding: non-members get 404, never existence leaks.

### Channel posts
- Threaded posts with cursor pagination, threaded replies (reply-to-reply flattens to root), reply counts.
- Edit/delete own posts (soft delete, 410 on re-delete), pin/unpin, bookmark/save posts.
- Emoji reactions (toggle), @mentions that notify teammates in the Activity feed.

### Chat
- 1:1 DMs (find-or-create) and group chats with names.
- Send / edit / delete messages, quote-replies, reactions, @mentions.
- Unread counts from per-member `lastReadAt`; opening a chat marks it read.

### Meetings, calls & calendar (simulated presence)
- Schedule meetings with attendees, team/channel links, RSVP (accepted/tentative/declined).
- Join/leave updates a simulated presence roster — **no audio or video is transmitted** (labeled in the UI).
- Meeting notes with action items (owner + done state).
- Calendar view lists your meetings as events.

### Files (simulated)
- Per-channel and per-team file metadata (name, size, MIME type) — metadata only, no bytes uploaded.
- Add/delete files (uploader-only delete), filters by team/channel.

### Activity, search & settings
- Activity feed (mentions, praise, meeting invites, approval events) with unread badge and mark-all-read.
- Global search across people, teams, channels, posts, messages, files, and meetings — regex-escaped, min 2 chars, membership-scoped.
- Settings: profile, presence, preferences, people directory.

## Creative enhancements

Beyond the core Teams surface, Teamspace adds five invented features:

1. **Channel tabs ★** — pin doc/link/website tabs to a channel header (e.g. "RFC index", "Roadmap") with duplicate protection.
2. **Praise badges ★** — send emoji praise badges with a note to a teammate; a per-team praise wall shows them in team details. Self-praise is rejected.
3. **Meeting notes → action items ★** — capture notes during a (simulated) meeting and maintain an action-item checklist with owners and done states.
4. **Shift schedule roster ★** — a weekly support roster per team: assign users to shifts with roles and notes; overlapping assignments are rejected with 409; open shifts are visible for claiming by coordinators.
5. **Approval requests ★** — members submit leave/budget/access/equipment requests; team owners approve or deny with a note; decisions are terminal (double-decide → 409) and notify the requester.
6. **Focus-time auto presence ★** — one-click preset that sets Do-not-disturb plus a "Focusing" status message.

## Scalability notes

- **Modular monolith**: thin route handlers → services (business logic + authorization) → Mongoose models. UI never touches the DB; routes never import models directly.
- **Indexes match queries**: compound cursor indexes (`{channelId, parentId, createdAt:-1, _id:-1}`, `{chatId, createdAt:-1, _id:-1}`, `{userId, read, createdAt:-1}`), unique indexes on emails, memberships, tabs, saved posts.
- **Cursor pagination** (opaque base64 `{createdAt,_id}`) for post/message feeds; server-clamped limits (1–100) everywhere.
- **Lean + batched hydration**: `.lean()` projections, one `$in` query per hydration, no `populate()` on hot paths, ≤5 queries per request.
- **Stateless auth**: JWT in httpOnly cookie; no server-side session memory. Connection pooled via a `globalThis` cache (HMR-safe).
- **Denormalized counters** (`memberCount`, `replyCount`, chat `lastMessagePreview`) maintained by services with `$inc`/`$push` — no hot-path `countDocuments` except unread counts.
- **Realtime seam**: services `publish()` event-shaped payloads (`lib/events.ts`); the client polls via `useLiveQuery` with backoff. Swapping in SSE/WebSocket later touches only the seam.
- **Search safety**: `escapeRegex()` on every user query, trimmed/sliced to 100 chars, min 2 chars, membership-scoped results.
- For production: swap the simulated adapters (files → object storage, calls → real media service, email → provider), add rate limiting and a Redis-backed event fan-out; the service layer stays unchanged.

## Setup

Prerequisites: Node 20+, a local MongoDB on `127.0.0.1:27017`.

```bash
npm install
cp .env.example .env.local   # set MONGODB_URI and a 32+ char JWT_SECRET
npm run seed                 # idempotent — safe to run twice
npm run dev                  # http://localhost:4021
# or production:
npm run build && npm run start
```

## Environment

| Variable | Required | Example | Purpose |
|---|---|---|---|
| `PORT` | No (default 4021) | `4021` | Server port |
| `MONGODB_URI` | Yes | `mongodb://127.0.0.1:27017/teams_ref` | MongoDB connection string (database must end in `_ref`) |
| `JWT_SECRET` | Yes (≥32 chars) | `change-me-...` | Signing secret for session JWTs |
| `COOKIE_SECURE` | No | `1` | Set `Secure` on the session cookie (HTTPS deployments) |

## Demo accounts

All seeded accounts share the password **`Demo1234!`** (bcrypt-hashed in the DB).

| Email | Role | Suggested first action |
|---|---|---|
| `maya@northwind.example.test` | Owner, Platform Engineering | Open Teams → engineering; pin a post; approve Liam's leave request in Approvals |
| `priya@northwind.example.test` | Owner, Design Guild | Open the critique channel; send praise from team details |
| `liam@northwind.example.test` | Member | Reply to the cursor-pagination RFC; join the live standup in Calls |

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run seed   # counts printed
npm run seed   # identical counts — idempotence proof
PORT=4021 npm run start &
BASE_URL=http://127.0.0.1:4021 npm run smoke
```

## API

All responses use the envelope `{ ok: true, data, meta? }` / `{ ok: false, error: { code, message, details? } }`. Auth required unless noted.

| Method | Path | Auth | Summary |
|---|---|---|---|
| POST | `/api/auth/register` | No | Create account, set cookie (201) |
| POST | `/api/auth/login` | No | Login, set httpOnly cookie |
| POST | `/api/auth/logout` | Yes | Clear cookie |
| GET | `/api/auth/me` | No | `{user}` or `{user:null}` (always 200) |
| GET | `/api/health` | No | DB ping |
| GET | `/api/users` | Yes | People directory |
| PATCH | `/api/users/me` | Yes | Profile + preferences |
| PATCH | `/api/users/me/presence` | Yes | Presence / focus preset |
| GET/POST | `/api/teams` | Yes | My teams + channels / create team |
| GET/PATCH | `/api/teams/:id` | Member/Owner | Team detail / edit |
| POST | `/api/teams/:id/join` · `/leave` | Yes | Join public team / leave |
| GET/POST | `/api/teams/:id/members` | Member/Owner | List / add member |
| PATCH/DELETE | `/api/teams/:id/members/:userId` | Owner | Change role / remove |
| POST | `/api/teams/:id/channels` | Member | Create channel |
| PATCH | `/api/channels/:id` | Owner | Edit channel |
| GET/POST | `/api/channels/:id/posts` | Member | Cursor-paginated posts / create (+reply via `parentId`) |
| GET | `/api/channels/:id/pinned` · `/tabs` | Member | Pinned posts / channel tabs |
| POST | `/api/channels/:id/tabs` | Member | Add channel tab ★ |
| GET | `/api/posts/:id/replies` | Member | Thread replies |
| PATCH/DELETE | `/api/posts/:id` | Author | Edit (pin too) / delete |
| POST | `/api/posts/:id/reactions` · `/save` | Member | Toggle reaction / bookmark |
| GET | `/api/posts/saved` | Yes | Saved posts |
| GET/POST | `/api/chats` | Yes | My chats / create DM or group |
| GET/POST | `/api/chats/:id/messages` | Participant | List (cursor) / send (+quote reply) |
| POST | `/api/chats/:id/read` | Participant | Mark read |
| PATCH/DELETE | `/api/messages/:id` | Author | Edit / delete |
| POST | `/api/messages/:id/reactions` | Participant | Toggle reaction |
| GET/POST | `/api/meetings` | Yes | My meetings / schedule |
| GET/PATCH/DELETE | `/api/meetings/:id` | Attendee/Organizer | Detail / edit / cancel |
| POST | `/api/meetings/:id/join` · `/leave` | Attendee | Simulated presence join/leave |
| PATCH | `/api/meetings/:id/rsvp` · `/notes` | Attendee | RSVP / notes + action items ★ |
| GET | `/api/calendar` | Yes | Meetings in a date range |
| GET/POST | `/api/files` | Member | List (by channel/team) / add metadata |
| DELETE | `/api/files/:id` | Uploader | Delete file metadata |
| GET/POST | `/api/praise` | Yes | Praise wall / send praise ★ |
| GET/POST | `/api/shifts` | Member | Roster / create shift ★ |
| DELETE | `/api/shifts/:id` | Creator | Delete shift |
| GET/POST | `/api/approvals` | Member | List by team / submit request ★ |
| PATCH | `/api/approvals/:id/decide` | Owner | Approve/deny ★ |
| GET | `/api/activity` | Yes | Activity feed + unread count |
| POST | `/api/activity/read-all` | Yes | Mark all read |
| GET | `/api/search?q=` | Yes | Global search (escaped, scoped) |

Error codes: `400` validation · `401` unauthenticated · `403` visible-but-forbidden · `404` not found or hidden by ownership · `409` conflict · `410` gone (already deleted) · `503` DB unavailable.

## Simulation boundary

- **Real**: auth (bcrypt + JWT), authorization (owner/member/author rules enforced server-side), teams/channels/posts/chats CRUD, reactions, mentions → activity notifications, meetings scheduling/RSVP/notes, approvals workflow, shifts, search, pagination.
- **Simulated** (labeled in the UI with a demo banner and per-surface copy): meeting join/leave presence (no media), calls surface (meetings list), file uploads (metadata only, `simulated://` URLs), email notifications (activity feed only).
- Seams: `lib/events.ts#publish` for realtime fan-out; file creation stores metadata behind `FileRec` so object storage can replace it without touching services.

## Known limitations

- No realtime push: lists poll every 12–30s via `useLiveQuery` (with error backoff).
- Calls/meetings carry no audio/video; presence is a roster flag only.
- Files store metadata only; downloads are simulated URLs.
- No email delivery; notifications live in the Activity feed.
- Channel-level unread dots are not tracked per channel (chat unread counts and activity unread are).
- Single-workspace demo: all seeded users share one fictional org (`northwind.example.test`).
- Dark theme tokens are defined but the light theme is the default surface.
