// HTTP smoke matrix for Teamspace. Run against the production build on port 4021.
// Usage: BASE_URL=http://localhost:4021 npm run smoke
const BASE = process.env.BASE_URL || "http://localhost:4021";
let cookie = "";
let passed = 0;

function assert(cond, label, extra = "") {
  if (!cond) { console.error(`FAIL: ${label} ${extra}`); process.exit(1); }
  passed++; console.log(`ok ${passed} - ${label}`);
}
async function req(method, path, body, opts = {}) {
  const headers = { "Content-Type": "application/json" };
  const jar = opts.jar === false ? "" : cookie;
  if (jar) headers.Cookie = jar;
  const res = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (opts.jar !== false) {
    const all = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    const sessionCookie = all.find(x => x.startsWith("teamspace_token="));
    if (sessionCookie) cookie = sessionCookie.split(";")[0];
    else if (all.length > 0) cookie = all[0].split(";")[0];
  }
  let json = null;
  try { json = await res.json(); } catch { /* empty */ }
  return { status: res.status, json, headers: res.headers };
}
function noLeak(label, json) {
  const s = JSON.stringify(json ?? "");
  assert(!s.includes("passwordHash") && !s.includes("JWT_SECRET") && !s.includes("MONGODB_URI"), `${label}: no secret leakage`);
}

const email = `smoke${Date.now()}@northwind.example.test`;
const password = "Smoke1234!";

// Health
let r = await req("GET", "/api/health", undefined, { jar: false });
assert(r.status === 200 && r.json?.ok === true, "health 200");

// Auth edges
r = await req("POST", "/api/auth/register", { name: "Smoke Tester", email, password: "weak" }, { jar: false });
assert(r.status === 400, "register weak password 400", `got ${r.status}`);
r = await req("POST", "/api/auth/register", { name: "Smoke Tester", email, password }, { jar: false });
assert(r.status === 201 && r.json?.data?.email === email, "register 201", `got ${r.status}`);
const smokeUserId = r.json.data.id;
noLeak("register", r.json);
r = await req("POST", "/api/auth/register", { name: "Dup", email, password }, { jar: false });
assert(r.status === 409, "register duplicate email 409", `got ${r.status}`);
r = await req("POST", "/api/auth/login", { email, password: "Wrong1234" }, { jar: false });
assert(r.status === 401, "login wrong password 401", `got ${r.status}`);
r = await req("POST", "/api/auth/login", { email, password });
assert(r.status === 200, "login 200", `got ${r.status}`);
assert((r.headers.get("set-cookie") ?? "").includes("HttpOnly"), "login sets httpOnly cookie");
r = await req("GET", "/api/auth/me");
assert(r.status === 200 && r.json?.data?.user?.email === email, "me returns user");
r = await req("GET", "/api/auth/me", undefined, { jar: false });
assert(r.status === 200 && r.json?.data?.user === null, "me unauthenticated returns {user:null} 200");
r = await req("GET", "/api/teams", undefined, { jar: false });
assert(r.status === 401, "teams unauthenticated 401", `got ${r.status}`);

// Presence + profile
r = await req("PATCH", "/api/users/me/presence", { presence: "busy" });
assert(r.status === 200 && r.json.data.presence === "busy", "presence update");
r = await req("PATCH", "/api/users/me/presence", { presence: "sleepy" });
assert(r.status === 400, "presence invalid enum 400");
r = await req("PATCH", "/api/users/me/presence", { preset: "focus" });
assert(r.status === 200 && r.json.data.presence === "dnd" && r.json.data.focusPreset === true, "focus preset sets dnd");
r = await req("PATCH", "/api/users/me", { title: "Smoke Lead" });
assert(r.status === 200 && r.json.data.title === "Smoke Lead", "profile patch");
r = await req("PATCH", "/api/users/me", { email: "evil@x.test" });
assert(r.status === 400, "profile locked field 400", `got ${r.status}`);

// Change password: wrong current 401, weak new 400, same-as-current 400, then rotate + verify
r = await req("POST", "/api/users/me", { currentPassword: "Wrong1234", newPassword: "Rotated123" });
assert(r.status === 401, "change password wrong current 401", `got ${r.status}`);
r = await req("POST", "/api/users/me", { currentPassword: password, newPassword: "weak" });
assert(r.status === 400, "change password weak new 400", `got ${r.status}`);
r = await req("POST", "/api/users/me", { currentPassword: password, newPassword: password });
assert(r.status === 400, "change password same-as-current 400", `got ${r.status}`);
r = await req("POST", "/api/users/me", { currentPassword: password, newPassword: "Rotated123" });
assert(r.status === 200 && r.json.data.changed === true, "change password 200", `got ${r.status}`);
r = await req("POST", "/api/auth/login", { email, password }, { jar: false });
assert(r.status === 401, "old password rejected after rotation 401", `got ${r.status}`);
r = await req("POST", "/api/auth/login", { email, password: "Rotated123" });
assert(r.status === 200, "login with rotated password 200", `got ${r.status}`);

// Teams + channels
r = await req("POST", "/api/teams", { name: `Smoke Team ${Date.now()}`, description: "smoke", privacy: "public" });
assert(r.status === 201, "create team 201", `got ${r.status} ${JSON.stringify(r.json)}`);
const teamId = r.json.data.id;
r = await req("POST", "/api/teams", { name: `Smoke Team B ${Date.now()}`, description: "", privacy: "public" });
assert(r.status === 201, "create second team 201", `got ${r.status} ${JSON.stringify(r.json)}`);
const team2Id = r.json.data.id;
r = await req("POST", `/api/teams/${teamId}/channels`, { name: "general", description: "smoke general" });
assert(r.status === 201, "create channel 201", `got ${r.status}`);
const channelId = r.json.data.id;
r = await req("POST", `/api/teams/${teamId}/channels`, { name: "general" });
assert(r.status === 409, "duplicate channel 409", `got ${r.status}`);

// Posts: create, reply, react, edit, pin, save
r = await req("POST", `/api/channels/${channelId}/posts`, { body: "Smoke post: hello team @Smoke" });
assert(r.status === 201, "create post 201", `got ${r.status} ${JSON.stringify(r.json)}`);
const postId = r.json.data.id;
r = await req("POST", `/api/channels/${channelId}/posts`, { body: "Smoke reply in thread", parentId: postId });
assert(r.status === 201 && r.json.data.parentId === postId, "create reply 201");
r = await req("GET", `/api/posts/${postId}/replies`);
assert(r.status === 200 && r.json.data.length === 1, "list replies");
r = await req("POST", `/api/posts/${postId}/reactions`, { emoji: "👍" });
assert(r.status === 200 && r.json.data.some(x => x.emoji === "👍" && x.count === 1 && x.mine), "react to post");
r = await req("POST", `/api/posts/${postId}/reactions`, { emoji: "👍" });
assert(r.status === 200 && r.json.data.length === 0, "react toggles off");
r = await req("PATCH", `/api/posts/${postId}`, { pinned: true });
assert(r.status === 200 && r.json.data.pinned === true, "pin post");
r = await req("GET", `/api/channels/${channelId}/pinned`);
assert(r.status === 200 && r.json.data.length === 1, "list pinned");
r = await req("POST", `/api/posts/${postId}/save`);
assert(r.status === 200 && r.json.data.saved === true, "bookmark post");
r = await req("GET", "/api/posts/saved");
assert(r.status === 200 && r.json.data.some(p => p.id === postId), "list saved posts");
r = await req("PATCH", `/api/posts/${postId}`, { body: "Smoke post edited" });
assert(r.status === 200 && r.json.data.body === "Smoke post edited", "edit post");
r = await req("GET", `/api/channels/${channelId}/posts?limit=500`);
assert(r.status === 200 && Array.isArray(r.json.data.items), "posts list with clamped limit");
r = await req("GET", `/api/channels/${channelId}/posts?cursor=garbage`);
assert(r.status === 200, "tampered cursor tolerated (treated as first page)", `got ${r.status}`);

// Channel tabs (creative)
r = await req("POST", `/api/channels/${channelId}/tabs`, { name: "Smoke docs", kind: "doc", url: "https://example.test/docs" });
assert(r.status === 201, "create channel tab 201", `got ${r.status}`);
const tabId = r.json.data.id;
r = await req("POST", `/api/channels/${channelId}/tabs`, { name: "Smoke docs", kind: "link" });
assert(r.status === 409, "duplicate tab 409");
r = await req("GET", `/api/channels/${channelId}/tabs`);
assert(r.status === 200 && r.json.data.length >= 1, "list tabs");
r = await req("DELETE", `/api/tabs/${tabId}`);
assert(r.status === 200, "delete tab");

// Members: add maya (seeded user) via directory lookup
r = await req("GET", "/api/users?limit=100");
assert(r.status === 200 && r.json.data.length >= 15, "user directory >=15", `got ${r.json?.data?.length}`);
const maya = r.json.data.find(u => u.email === "maya@northwind.example.test");
assert(Boolean(maya), "seeded maya exists");
r = await req("POST", `/api/teams/${teamId}/members`, { userId: maya.id, role: "member" });
assert(r.status === 201, "add team member 201", `got ${r.status} ${JSON.stringify(r.json)}`);
r = await req("GET", `/api/teams/${teamId}/members`);
assert(r.status === 200 && r.json.data.length === 2, "list members");
r = await req("PATCH", `/api/teams/${teamId}/members/${maya.id}`, { role: "owner" });
assert(r.status === 200 && r.json.data.role === "owner", "promote member to owner");
r = await req("PATCH", `/api/teams/${teamId}/members/${maya.id}`, { role: "member" });
assert(r.status === 200, "demote back to member");

// Praise (creative)
r = await req("POST", "/api/praise", { toId: maya.id, badge: "🏆", note: "Smoke praise", teamId });
assert(r.status === 201, "send praise 201", `got ${r.status} ${JSON.stringify(r.json)}`);
r = await req("POST", "/api/praise", { toId: smokeUserId, badge: "🏆" });
assert(r.status === 400, "self praise 400");
r = await req("GET", `/api/praise?teamId=${teamId}`);
assert(r.status === 200 && r.json.data.length >= 1, "list praise wall");

// Chats: DM with maya, send/edit/react/delete
r = await req("POST", "/api/chats", { userId: maya.id });
assert(r.status === 201, "create DM 201", `got ${r.status} ${JSON.stringify(r.json)}`);
const chatId = r.json.data.id;
r = await req("POST", "/api/chats", { userId: maya.id });
assert(r.json.data.id === chatId, "DM find-or-create is idempotent");
r = await req("POST", `/api/chats/${chatId}/messages`, { body: "Smoke DM hello" });
assert(r.status === 201, "send chat message 201", `got ${r.status}`);
const msgId = r.json.data.id;
r = await req("POST", `/api/chats/${chatId}/messages`, { body: "Smoke reply", replyToId: msgId });
assert(r.status === 201 && r.json.data.replyToId === msgId, "chat reply with quote");
r = await req("PATCH", `/api/messages/${msgId}`, { body: "Smoke DM edited" });
assert(r.status === 200 && r.json.data.body === "Smoke DM edited", "edit message");
r = await req("POST", `/api/messages/${msgId}/reactions`, { emoji: "❤️" });
assert(r.status === 200 && r.json.data.some(x => x.emoji === "❤️"), "react to message");
r = await req("GET", `/api/chats/${chatId}/messages?limit=40`);
assert(r.status === 200 && r.json.data.items.length >= 2, "list messages");
r = await req("POST", `/api/chats/${chatId}/read`);
assert(r.status === 200, "mark chat read");
r = await req("DELETE", `/api/messages/${msgId}`);
assert(r.status === 200, "delete message");
r = await req("DELETE", `/api/messages/${msgId}`);
assert(r.status === 410, "deleted message reads as 410 Gone", `got ${r.status}`);

// Meetings: schedule with maya, join, notes+action items, rsvp, leave
const start = new Date(Date.now() + 3600_000).toISOString();
const end = new Date(Date.now() + 5400_000).toISOString();
r = await req("POST", "/api/meetings", { title: "Smoke sync", startsAt: start, endsAt: end, attendeeIds: [maya.id], teamId });
assert(r.status === 201, "schedule meeting 201", `got ${r.status} ${JSON.stringify(r.json)}`);
const meetingId = r.json.data.id;
r = await req("POST", "/api/meetings", { title: "Bad range", startsAt: end, endsAt: start });
assert(r.status === 400, "meeting end<=start 400");
r = await req("POST", `/api/meetings/${meetingId}/join`);
assert(r.status === 200 && r.json.data.myPresent === true, "join meeting (simulated presence)");
r = await req("PATCH", `/api/meetings/${meetingId}/notes`, { notes: "Smoke notes", actionItems: [{ text: "Smoke action item", ownerId: maya.id, done: false }] });
assert(r.status === 200 && r.json.data.actionItems.length === 1, "meeting notes + action items");
r = await req("PATCH", `/api/meetings/${meetingId}/rsvp`, { rsvp: "tentative" });
assert(r.status === 200 && r.json.data.myRsvp === "tentative", "rsvp tentative");
r = await req("POST", `/api/meetings/${meetingId}/leave`);
assert(r.status === 200 && r.json.data.myPresent === false, "leave meeting");
r = await req("GET", "/api/calendar?limit=100");
assert(r.status === 200 && r.json.data.some(m => m.id === meetingId), "calendar includes meeting");

// Files (simulated)
r = await req("POST", "/api/files", { name: "smoke-notes.pdf", sizeBytes: 204800, mimeType: "application/pdf", channelId, teamId });
assert(r.status === 201, "add file 201", `got ${r.status} ${JSON.stringify(r.json)}`);
const fileId = r.json.data.id;
r = await req("GET", `/api/files?channelId=${channelId}`);
assert(r.status === 200 && r.json.data.some(f => f.id === fileId), "list channel files");
r = await req("DELETE", `/api/files/${fileId}`);
assert(r.status === 200, "delete file");

// Shifts (creative)
const shiftStart = new Date(Date.now() + 86400_000).toISOString();
const shiftEnd = new Date(Date.now() + 86400_000 + 8 * 3600_000).toISOString();
r = await req("POST", "/api/shifts", { teamId, userId: maya.id, startsAt: shiftStart, endsAt: shiftEnd, role: "Support" });
assert(r.status === 201, "create shift 201", `got ${r.status} ${JSON.stringify(r.json)}`);
const shiftId = r.json.data.id;
r = await req("POST", "/api/shifts", { teamId, userId: maya.id, startsAt: shiftStart, endsAt: shiftEnd, role: "Support" });
assert(r.status === 409, "overlapping shift 409", `got ${r.status}`);
r = await req("GET", `/api/shifts?teamId=${teamId}`);
assert(r.status === 200 && r.json.data.some(s => s.id === shiftId), "list shifts");
r = await req("DELETE", `/api/shifts/${shiftId}`);
assert(r.status === 200, "delete shift");

// Approvals (creative): create, decide as owner, double-decide 409
r = await req("POST", "/api/approvals", { teamId, kind: "leave", title: "Smoke leave request", details: "testing" });
assert(r.status === 201, "create approval 201", `got ${r.status} ${JSON.stringify(r.json)}`);
const approvalId = r.json.data.id;
r = await req("PATCH", `/api/approvals/${approvalId}/decide`, { decision: "approved", note: "ok" });
assert(r.status === 200 && r.json.data.status === "approved", "approve request");
r = await req("PATCH", `/api/approvals/${approvalId}/decide`, { decision: "denied" });
assert(r.status === 409, "double decide 409", `got ${r.status}`);

// Activity + search
r = await req("GET", "/api/activity?limit=50");
assert(r.status === 200 && Array.isArray(r.json.data.items), "activity feed");
r = await req("POST", "/api/activity/read-all");
assert(r.status === 200, "mark all activity read");
r = await req("GET", "/api/search?q=Smoke");
assert(r.status === 200 && (r.json.data.posts.length + r.json.data.teams.length) >= 1, "search finds smoke content", JSON.stringify(r.json.data).slice(0, 300));
r = await req("GET", "/api/search?q=.*");
assert(r.status === 200 && r.json.data.posts.length === 0, "search escapes regex metachars");
r = await req("GET", "/api/search?q=a");
assert(r.status === 400, "search min length 400");

// Ownership hiding: nonexistent ids 404, malformed 400
r = await req("GET", "/api/teams/000000000000000000000000");
assert(r.status === 404, "nonexistent team 404");
r = await req("GET", "/api/teams/not-an-id");
assert(r.status === 400, "malformed id 400", `got ${r.status}`);
r = await req("POST", `/api/channels/${channelId}/posts`, { body: "" });
assert(r.status === 400, "empty post 400");

// Logout + cookie reuse
r = await req("POST", "/api/auth/logout");
assert(r.status === 200, "logout 200");
r = await req("GET", "/api/teams");
assert(r.status === 401, "cookie reuse after logout 401", `got ${r.status}`);

console.log(`\nSMOKE PASSED: ${passed} assertions`);
