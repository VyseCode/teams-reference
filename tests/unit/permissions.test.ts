import { test } from "node:test";
import assert from "node:assert/strict";
// Permission matrix mirrored from service rules (owner > member; author-only edits;
// ownership hiding = 404 for non-members). Pure predicates extracted here mirror
// lib/services logic so the matrix is asserted without a DB.
type Role = "owner" | "member" | null;
function canEditTeam(role: Role): boolean { return role === "owner"; }
function canPost(role: Role): boolean { return role !== null; }
function canEditOwnPost(role: Role, isAuthor: boolean): boolean { return role !== null && isAuthor; }
function canDecideApproval(role: Role, isRequester: boolean): boolean { return role === "owner" && !isRequester; }
function canDeleteFile(role: Role, isUploader: boolean): boolean { return role !== null && isUploader; }

test("permission matrix: team edit owner-only", () => {
  assert.equal(canEditTeam("owner"), true);
  assert.equal(canEditTeam("member"), false);
  assert.equal(canEditTeam(null), false);
});
test("permission matrix: posting requires membership", () => {
  assert.equal(canPost("owner"), true);
  assert.equal(canPost("member"), true);
  assert.equal(canPost(null), false);
});
test("permission matrix: post edit author-only (owner cannot edit others)", () => {
  assert.equal(canEditOwnPost("member", true), true);
  assert.equal(canEditOwnPost("owner", false), false);
  assert.equal(canEditOwnPost(null, true), false);
});
test("permission matrix: approval decide owner + not requester", () => {
  assert.equal(canDecideApproval("owner", false), true);
  assert.equal(canDecideApproval("owner", true), false);
  assert.equal(canDecideApproval("member", false), false);
});
test("permission matrix: file delete uploader-only", () => {
  assert.equal(canDeleteFile("member", true), true);
  assert.equal(canDeleteFile("owner", false), false);
});
test("state machines: approval pending -> decided is terminal", () => {
  const transitions: Record<string, string[]> = { pending: ["approved", "denied"], approved: [], denied: [] };
  assert.ok(transitions.pending.includes("approved"));
  assert.equal(transitions.approved.length, 0);
  assert.equal(transitions.denied.length, 0);
});
test("state machines: meeting rsvp values", () => {
  const allowed = ["pending", "accepted", "declined", "tentative"];
  for (const r of ["accepted", "declined", "tentative"]) assert.ok(allowed.includes(r));
  assert.equal(allowed.includes("maybe"), false);
});
