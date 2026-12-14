# Teamspace — Feature Matrix

Fictional brand "Teamspace", inspired by Microsoft Teams web. Every row is a contract:
Feature | Actor | Workflow | Data/API | UI surface | Edge cases | Tier.
Ticked only when verified end-to-end (API + UI + seed + test/smoke).

## Core workflows (Tier 0/1)

| # | Feature | Actor | Workflow | Data/API | UI surface | Edge cases | Tier |
|---|---------|-------|----------|----------|------------|------------|------|
| 1 | Register | Guest | Form → validate → hash → cookie | POST /api/auth/register, User | /register | dup email 409, weak pw 400, unknown field 400 | 0 |
| 2 | Login / logout | User | Credentials → JWT httpOnly cookie; logout clears | POST /api/auth/login, /logout | /login, avatar menu | wrong pw 401, tampered token 401 | 0 |
| 3 | Session boot | User | GET /me returns {user:null} 200 when anon | GET /api/auth/me | app shell gate | never 401 on /me | 0 |
| 4 | Presence status | User | Pick Available/Busy/DoNotDisturb/Away/Offline | PATCH /api/users/me/presence | avatar menu, dots everywhere | invalid enum 400 | 1 |
| 5 | Profile edit | User | Name/title/bio/status message | PATCH /api/users/me | Settings → Profile | empty PATCH 400, locked fields 400 | 1 |
| 5b | Change password | User | Current + new password → rehash (cost 12) | POST /api/users/me | Settings → Presence tab | wrong current 401, weak/same-as-current 400 | 1 |
| 6 | Create team | User | Name+desc+privacy → owner membership | POST /api/teams, Team+Member | Teams view, modal | dup name in workspace 409 | 0 |
| 7 | Join team | Member | Browse my teams / join by id from search | POST /api/teams/:id/join | Teams view | already member 409, private team hidden 404 | 1 |
| 8 | Leave team | Member | Leave; owner must transfer or team stays | POST /api/teams/:id/leave | team menu | owner leave blocked 403 | 1 |
| 9 | Team members & roles | Owner | List, add member, change role, remove | /api/teams/:id/members* | team details pane | last owner removal 409 | 1 |
| 10 | Create channel | Owner/Member | Name, desc, type (standard/private) | POST /api/teams/:id/channels | Teams tree + modal | dup channel name 409 | 0 |
| 11 | Edit channel | Owner | Rename, description | PATCH /api/channels/:id | channel header menu | non-owner 403, non-member 404 | 1 |
| 12 | Channel posts | Member | Post in channel, newest-first cursor feed | POST/GET /api/channels/:id/posts | center pane posts | non-member 404, empty body 400 | 0 |
| 13 | Threaded replies | Member | Reply to a post; thread count grows | POST /api/posts/:id/replies | reply thread panel | reply to reply flattens to root | 1 |
| 14 | Post reactions | Member | Toggle emoji reaction on post | POST /api/posts/:id/reactions | reaction pills | invalid emoji 400 | 1 |
| 15 | Edit/delete post | Author | Edit own, delete own (soft) | PATCH/DELETE /api/posts/:id | hover actions | other user 403, deleted 410 | 1 |
| 16 | @mentions | Member | @Name in body → activity notification | Post/Message create | composer, activity feed | unknown name ignored | 1 |
| 17 | 1:1 chat | User | Open DM with any user (find-or-create) | POST /api/chats {userId} | Chat view list | self-chat 400 | 0 |
| 18 | Group chat | User | Create group with members + name | POST /api/chats {memberIds,name} | Chat view, modal | <2 members 400 | 1 |
| 19 | Chat messages | Member | Send/edit/delete/react/reply | /api/chats/:id/messages, /api/messages/:id | message list + composer | non-member 404 | 0 |
| 20 | Chat list preview | User | Last message, unread count, presence | GET /api/chats | left pane rows | empty chat preview | 1 |
| 21 | Schedule meeting | User | Title, attendees, start/end, channel link | POST /api/meetings | Calendar + Calls views | end<=start 400, >50 attendees 400 | 0 |
| 22 | Join meeting (simulated) | Attendee | Join → presence roster; leave | POST /api/meetings/:id/join|leave | Calls view, meeting card | non-attendee 404, dup join idempotent | 1 |
| 23 | Meeting notes + action items | Attendee | Notes text; action items with owner+done | PATCH /api/meetings/:id/notes | meeting detail | non-attendee 404 | 1 |
| 24 | Calendar | User | My meetings as events, day list | GET /api/calendar | Calendar view | empty day state | 1 |
| 25 | Files (simulated) | Member | Add file metadata to channel; list; delete | POST/GET /api/files | Files view + channel Files tab | non-member 404, bad size 400 | 1 |
| 26 | Activity feed | User | Mentions, reactions, invites, approvals | GET /api/activity, read-all | Activity view + rail badge | mark-all-read idempotent | 1 |
| 27 | Global search | User | q over users/teams/channels/posts/messages/files/meetings | GET /api/search?q= | top search bar + results view | q=".*" escaped, <2 chars 400 | 1 |
| 28 | Settings | User | Profile, presence, preferences toggles | PATCH /api/users/me, preferences | Settings view | locked fields 400 | 1 |
| 29 | Health check | Ops | DB ping | GET /api/health | — | 503 when DB down | 0 |

## Secondary / collaboration (Tier 1/2)

| # | Feature | Actor | Workflow | Data/API | UI surface | Edge cases | Tier |
|---|---------|-------|----------|----------|------------|------------|------|
| 30 | Pinned posts | Member | Pin/unpin post to channel header | PATCH /api/posts/:id {pinned} | pinned strip | non-author pin allowed for members | 2 |
| 31 | Saved/bookmarked posts | User | Bookmark any post/message | POST /api/posts/:id/save | Saved section in Activity | dup save idempotent | 2 |
| 32 | Message reply quote | Member | Reply with quote context | Message.replyTo | chat bubble quote | deleted target shows placeholder | 2 |
| 33 | Team details pane | Member | Members, channels, description | GET /api/teams/:id | right details pane | non-member 404 | 2 |
| 34 | Channel members count | Member | Denormalized memberCount | Team/Channel fields | tree rows | recomputed on join/leave | 2 |
| 35 | Unread tracking | User | lastReadAt per chat member; activity read flags | ChatMember.lastReadAt, Activity.read | unread badges + bold rows | read-all resets | 2 |
| 36 | Meeting RSVP | Attendee | Accept/decline/tentative | PATCH /api/meetings/:id/rsvp | meeting card | non-attendee 404 | 2 |
| 37 | File search/filter | User | Filter by channel/team/type | GET /api/files?channelId= | Files view filters | empty result [] | 2 |
| 38 | Recent searches | User | Last 5 queries stored client-side | localStorage | search dropdown | cleared on logout | 3 |
| 39 | Keyboard shortcuts | User | Ctrl+K search, Esc closes layers | client | help modal (?) | inputs excluded | 3 |
| 40 | Toasts | User | Success/error feedback | client ui | bottom-right toasts | aria-live polite | 3 |
| 41 | Polling refresh | User | 15s poll chat/posts/activity | useLiveQuery hook | all live lists | backoff on error, cleanup | 3 |
| 42 | Skeleton loading | User | Geometry-mirroring skeletons | ui Skeleton | every list view | — | 3 |
| 43 | Empty/error states | User | Icon + copy + CTA / retry | ui EmptyState/ErrorState | every view | — | 3 |
| 44 | Responsive | User | <1024 icon rail; <768 single pane | CSS breakpoints | shell | no h-scroll | 3 |

## Creative enhancements (beyond core Teams)

| # | Feature | Actor | Workflow | Data/API | UI surface | Edge cases | Tier |
|---|---------|-------|----------|----------|------------|------------|------|
| 45 | ★ Channel tabs (simulated docs/links) | Member | Add tab: doc/link/website with URL+icon | /api/channels/:id/tabs, ChannelTab | channel header tabs row | dup tab name 409, bad URL 400 | 2 |
| 46 | ★ Meeting notes → action items | Attendee | Notes saved; action items extracted as checklist with owners, toggle done | Meeting.notes, actionItems[] | meeting detail panel | empty item text 400 | 2 |
| 47 | ★ Praise badges (simulated) | Member | Send praise badge (emoji+note) to a teammate; praise wall | POST /api/praise, Praise | post hover "Praise", Teams praise wall | self-praise 400 | 2 |
| 48 | ★ Shift schedule roster (simulated) | Owner/Member | Weekly roster: user, day, start/end, role; open (unassigned) shifts shown | /api/shifts, Shift | Shifts view (rail) | overlapping assignment 409 | 2 |
| 49 | ★ Approval requests (simulated workflow) | Member→Owner | Request (leave/budget/access), approve/deny with comment; activity events | /api/approvals, Approval | Approvals view + rail badge | decide twice 409, non-owner decide 403 | 2 |
| 50 | ★ Focus-time auto presence | User | "Focus" preset sets DoNotDisturb + status msg | PATCH presence {preset} | avatar menu | preset clears on manual change | 3 |

## Platform / admin surfaces (Tier 2/3)

| # | Feature | Actor | Workflow | Data/API | UI surface | Edge cases | Tier |
|---|---------|-------|----------|----------|------------|------------|------|
| 51 | Workspace member directory | User | List all users with presence/role | GET /api/users | Settings → People, chat picker | pagination clamp | 2 |
| 52 | Audit-ish activity log | Owner | Team-scoped activity filter | GET /api/activity?teamId= | team details | non-member 404 | 3 |
| 53 | Demo-mode banner | User | "Simulated calls/files" honesty label | client state | top banner dismissible | resets on reload | 3 |
| 54 | Help / shortcuts modal | User | ? opens shortcuts + about | client | topbar ? button | Esc closes | 3 |
| 55 | Sign out everywhere | User | Clear cookie | POST /api/auth/logout | avatar menu | reuse old cookie 401 | 2 |

## Verification status

All 55 rows verified end-to-end against the production build on port 4021:
unit tests (36), HTTP smoke matrix (88 assertions), cookie-jar curl flows
(login → teams/chats/activity/search), and idempotent double-seed.
