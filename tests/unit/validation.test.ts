import { test } from "node:test";
import assert from "node:assert/strict";
import { registerSchema, loginSchema, passwordChangeSchema, presenceSchema, profilePatchSchema, teamCreateSchema, channelCreateSchema, postCreateSchema, reactionSchema, chatCreateSchema, meetingCreateSchema, notesSchema, fileCreateSchema, tabCreateSchema, praiseCreateSchema, shiftCreateSchema, approvalCreateSchema, approvalDecideSchema, searchQuerySchema } from "../../lib/domain/validation";
import { clampLimit, clampPage, encodeCursor, decodeCursor, escapeRegex } from "../../lib/pagination";
import { aggregateReactions, initials, hueFor, publicUser } from "../../lib/domain/types";

test("register: valid payload passes and normalizes email", () => {
  const v = registerSchema.parse({ name: "  Alex Rivera ", email: "  ALEX@Example.TEST ", password: "Demo1234!" });
  assert.equal(v.email, "alex@example.test");
  assert.equal(v.name, "Alex Rivera");
});
test("register: weak password rejected", () => {
  assert.throws(() => registerSchema.parse({ name: "Alex", email: "a@b.test", password: "short" }));
  assert.throws(() => registerSchema.parse({ name: "Alex", email: "a@b.test", password: "onlyletters" }));
  assert.throws(() => registerSchema.parse({ name: "Alex", email: "a@b.test", password: "12345678" }));
});
test("register: unknown field rejected (strict)", () => {
  assert.throws(() => registerSchema.parse({ name: "Alex", email: "a@b.test", password: "Demo1234!", role: "owner" }));
});
test("register: missing fields rejected", () => {
  assert.throws(() => registerSchema.parse({ email: "a@b.test" }));
});
test("login: valid passes", () => {
  assert.ok(loginSchema.parse({ email: "a@b.test", password: "x" }));
});
test("presence: enum enforced, empty rejected", () => {
  assert.ok(presenceSchema.parse({ presence: "dnd" }));
  assert.ok(presenceSchema.parse({ preset: "focus" }));
  assert.throws(() => presenceSchema.parse({ presence: "sleepy" }));
  assert.throws(() => presenceSchema.parse({}));
  assert.throws(() => presenceSchema.parse({ presence: "busy", role: "owner" }));
});
test("profile patch: locked fields rejected, empty rejected", () => {
  assert.ok(profilePatchSchema.parse({ title: "PM" }));
  assert.throws(() => profilePatchSchema.parse({}));
  assert.throws(() => profilePatchSchema.parse({ email: "new@b.test" }));
  assert.throws(() => profilePatchSchema.parse({ passwordHash: "x" }));
  assert.throws(() => profilePatchSchema.parse({ preferences: { isAdmin: true } }));
});
test("team create: defaults applied", () => {
  const v = teamCreateSchema.parse({ name: "Guild" });
  assert.equal(v.privacy, "public");
  assert.equal(v.color, "#5b5fc7");
  assert.throws(() => teamCreateSchema.parse({ name: "G", color: "red" }));
});
test("channel create: name required", () => {
  assert.ok(channelCreateSchema.parse({ name: "general" }));
  assert.throws(() => channelCreateSchema.parse({ name: "  " }));
});
test("post create: body bounds", () => {
  assert.ok(postCreateSchema.parse({ body: "hello" }));
  assert.throws(() => postCreateSchema.parse({ body: "" }));
  assert.throws(() => postCreateSchema.parse({ body: "x".repeat(8001) }));
});
test("reaction: emoji length bounded", () => {
  assert.ok(reactionSchema.parse({ emoji: "👍" }));
  assert.throws(() => reactionSchema.parse({ emoji: "" }));
  assert.throws(() => reactionSchema.parse({ emoji: "x".repeat(17) }));
});
test("chat create: dm or group>=2 required", () => {
  const id = "a".repeat(24), id2 = "b".repeat(24);
  assert.ok(chatCreateSchema.parse({ userId: id }));
  assert.ok(chatCreateSchema.parse({ memberIds: [id, id2] }));
  assert.throws(() => chatCreateSchema.parse({ memberIds: [id] }));
  assert.throws(() => chatCreateSchema.parse({}));
});
test("meeting create: end after start enforced", () => {
  const base = { title: "Sync", startsAt: "2026-01-01T10:00:00.000Z", endsAt: "2026-01-01T11:00:00.000Z" };
  assert.ok(meetingCreateSchema.parse(base));
  assert.throws(() => meetingCreateSchema.parse({ ...base, endsAt: "2026-01-01T09:00:00.000Z" }));
  assert.throws(() => meetingCreateSchema.parse({ ...base, startsAt: "not-a-date" }));
});
test("notes: action item text required", () => {
  assert.ok(notesSchema.parse({ notes: "hi" }));
  assert.throws(() => notesSchema.parse({ actionItems: [{ text: "" }] }));
  assert.throws(() => notesSchema.parse({}));
});
test("file create: size bounds", () => {
  assert.ok(fileCreateSchema.parse({ name: "a.pdf", sizeBytes: 1024 }));
  assert.throws(() => fileCreateSchema.parse({ name: "a.pdf", sizeBytes: -1 }));
  assert.throws(() => fileCreateSchema.parse({ name: "a.pdf", sizeBytes: 1073741825 }));
});
test("tab create: kind enum", () => {
  assert.ok(tabCreateSchema.parse({ name: "Docs", kind: "doc" }));
  assert.throws(() => tabCreateSchema.parse({ name: "Docs", kind: "video" }));
});
test("praise: badge required", () => {
  assert.ok(praiseCreateSchema.parse({ toId: "a".repeat(24), badge: "🏆" }));
  assert.throws(() => praiseCreateSchema.parse({ toId: "a".repeat(24), badge: "" }));
});
test("shift create: end after start", () => {
  const base = { teamId: "a".repeat(24), startsAt: "2026-01-01T09:00:00.000Z", endsAt: "2026-01-01T17:00:00.000Z" };
  assert.ok(shiftCreateSchema.parse(base));
  assert.throws(() => shiftCreateSchema.parse({ ...base, endsAt: "2026-01-01T08:00:00.000Z" }));
});
test("approval: kind enum + decision enum", () => {
  assert.ok(approvalCreateSchema.parse({ teamId: "a".repeat(24), kind: "leave", title: "Time off" }));
  assert.throws(() => approvalCreateSchema.parse({ teamId: "a".repeat(24), kind: "party", title: "X" }));
  assert.ok(approvalDecideSchema.parse({ decision: "approved" }));
  assert.throws(() => approvalDecideSchema.parse({ decision: "maybe" }));
});
test("search query: min length", () => {
  assert.ok(searchQuerySchema.parse({ q: "ab" }));
  assert.throws(() => searchQuerySchema.parse({ q: "a" }));
});
test("pagination: clamps", () => {
  assert.equal(clampLimit("500"), 100);
  assert.equal(clampLimit("0"), 1);
  assert.equal(clampLimit(null), 20);
  assert.equal(clampLimit("abc"), 20);
  assert.equal(clampPage("999999"), 10000);
  assert.equal(clampPage("-3"), 1);
});
test("cursor: round-trip and tamper rejection", () => {
  const id = "a".repeat(24);
  const c = encodeCursor(new Date("2026-01-01T00:00:00.000Z"), id);
  const d = decodeCursor(c);
  assert.equal(d?.id, id);
  assert.equal(d?.createdAt.toISOString(), "2026-01-01T00:00:00.000Z");
  assert.equal(decodeCursor("!!!not-base64!!!"), null);
  assert.equal(decodeCursor(Buffer.from(JSON.stringify({ c: "x", i: "bad" })).toString("base64url")), null);
  assert.equal(decodeCursor(null), null);
});
test("escapeRegex: neutralizes metacharacters", () => {
  assert.equal(escapeRegex(".*"), "\\.\\*");
  assert.equal(escapeRegex("a+b?"), "a\\+b\\?");
  assert.equal(escapeRegex("[x]"), "\\[x\\]");
  const rx = new RegExp(escapeRegex(".*"), "i");
  assert.equal(rx.test("anything"), false);
  assert.equal(rx.test("literal .* here"), true);
});
test("aggregateReactions: counts, mine flag, sort", () => {
  const me = "me", other = "other";
  const out = aggregateReactions([
    { emoji: "👍", userId: me }, { emoji: "👍", userId: other }, { emoji: "❤️", userId: other },
  ], me);
  assert.equal(out.length, 2);
  assert.equal(out[0].emoji, "👍");
  assert.equal(out[0].count, 2);
  assert.equal(out[0].mine, true);
  assert.equal(out[1].mine, false);
  assert.deepEqual(aggregateReactions(undefined, me), []);
});
test("publicUser: never leaks passwordHash", () => {
  const u = publicUser({ _id: "abc", name: "A B", email: "a@b.test", passwordHash: "SECRET", presence: "busy", createdAt: "2026-01-01T00:00:00.000Z" });
  assert.equal((u as unknown as Record<string, unknown>).passwordHash, undefined);
  assert.equal(u.presence, "busy");
  assert.equal(u.preferences.emailNotifications, true);
});
test("initials + hue deterministic", () => {
  assert.equal(initials("Maya Chen"), "MC");
  assert.equal(initials("madonna"), "M");
  assert.equal(hueFor("maya"), hueFor("maya"));
  assert.ok(hueFor("maya") >= 0 && hueFor("maya") < 360);
});
test("password change: valid payload passes", () => {
  assert.ok(passwordChangeSchema.parse({ currentPassword: "Demo1234!", newPassword: "NewPass123" }));
});
test("password change: weak new password rejected", () => {
  assert.throws(() => passwordChangeSchema.parse({ currentPassword: "Demo1234!", newPassword: "short" }));
  assert.throws(() => passwordChangeSchema.parse({ currentPassword: "Demo1234!", newPassword: "onlyletters" }));
  assert.throws(() => passwordChangeSchema.parse({ currentPassword: "Demo1234!", newPassword: "12345678" }));
});
test("password change: unknown field rejected (strict)", () => {
  assert.throws(() => passwordChangeSchema.parse({ currentPassword: "Demo1234!", newPassword: "NewPass123", email: "x@y.test" }));
});
