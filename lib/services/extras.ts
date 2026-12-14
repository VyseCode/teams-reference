import { connectDB } from "../db";
import { badRequest, conflict, forbidden, notFound } from "../errors";
import { approvalCreateSchema, approvalDecideSchema, objectId, praiseCreateSchema, shiftCreateSchema, tabCreateSchema } from "../domain/validation";
import { Approval, Channel, ChannelTab, Praise, Shift } from "../../models";
import type { SessionUser } from "../auth";
import { publish } from "../events";
import { findUsersByIds } from "./users";
import { notify, notifyMany } from "./activity";
import { getChannel, requireTeamMember, requireTeamOwner } from "./teams";

/* ---------- Channel tabs (creative) ---------- */
export interface TabDTO { id: string; channelId: string; name: string; kind: string; url: string; createdBy: string; createdAt: string; }
function tabDTO(t: Record<string, unknown>): TabDTO {
  return { id: String(t._id), channelId: String(t.channelId), name: String(t.name), kind: String(t.kind), url: String(t.url ?? ""), createdBy: String(t.createdBy), createdAt: new Date(t.createdAt as string).toISOString() };
}
export async function listTabs(session: SessionUser, channelId: string): Promise<TabDTO[]> {
  await connectDB();
  objectId.parse(channelId);
  await getChannel(session, channelId);
  const docs = await ChannelTab.find({ channelId }).sort({ createdAt: 1 }).limit(50).lean();
  return docs.map(d => tabDTO(d as Record<string, unknown>));
}
export async function createTab(session: SessionUser, channelId: string, raw: unknown): Promise<TabDTO> {
  await connectDB();
  objectId.parse(channelId);
  await getChannel(session, channelId);
  const v = tabCreateSchema.parse(raw);
  const dup = await ChannelTab.findOne({ channelId, name: v.name }).select("_id").lean();
  if (dup) throw conflict("A tab with this name already exists");
  const doc = await ChannelTab.create({ channelId, name: v.name, kind: v.kind, url: v.url, createdBy: session.id });
  publish({ type: "tab.created", entity: { id: String(doc._id), channelId } });
  return tabDTO(doc.toObject() as Record<string, unknown>);
}
export async function deleteTab(session: SessionUser, tabId: string): Promise<{ deleted: boolean }> {
  await connectDB();
  objectId.parse(tabId);
  const t = await ChannelTab.findById(tabId).lean();
  if (!t) throw notFound("Tab not found");
  await getChannel(session, String(t.channelId));
  if (String(t.createdBy) !== session.id) throw forbidden("Only the creator can remove this tab");
  await ChannelTab.deleteOne({ _id: tabId });
  return { deleted: true };
}

/* ---------- Praise badges (creative) ---------- */
export interface PraiseDTO { id: string; from: { id: string; name: string } | null; to: { id: string; name: string } | null; teamId: string | null; badge: string; note: string; createdAt: string; }
export async function createPraise(session: SessionUser, raw: unknown): Promise<PraiseDTO> {
  await connectDB();
  const v = praiseCreateSchema.parse(raw);
  if (v.toId === session.id) throw badRequest("You cannot praise yourself");
  const users = await findUsersByIds([v.toId, session.id]);
  if (!users.has(v.toId)) throw notFound("User not found");
  if (v.teamId) await requireTeamMember(v.teamId, session.id);
  const doc = await Praise.create({ fromId: session.id, toId: v.toId, teamId: v.teamId ?? null, badge: v.badge, note: v.note });
  await notify({ userId: v.toId, type: "praise", title: `You received praise ${v.badge}`, body: v.note, actorId: session.id, teamId: v.teamId ?? null });
  publish({ type: "praise.created", entity: { id: String(doc._id) } });
  return { id: String(doc._id), from: users.get(session.id) ?? null, to: users.get(v.toId) ?? null, teamId: v.teamId ?? null, badge: v.badge, note: v.note, createdAt: new Date(doc.createdAt).toISOString() };
}
export async function listPraise(session: SessionUser, opts: { teamId?: string | null; toId?: string | null; limit: number }): Promise<PraiseDTO[]> {
  await connectDB();
  const filter: Record<string, unknown> = {};
  if (opts.teamId) { objectId.parse(opts.teamId); await requireTeamMember(opts.teamId, session.id); filter.teamId = opts.teamId; }
  if (opts.toId) filter.toId = opts.toId;
  const docs = await Praise.find(filter).sort({ createdAt: -1, _id: -1 }).limit(opts.limit).lean();
  const ids = [...new Set(docs.flatMap(d => [String(d.fromId), String(d.toId)]))];
  const users = await findUsersByIds(ids);
  return docs.map(d => ({
    id: String(d._id), from: users.get(String(d.fromId)) ?? null, to: users.get(String(d.toId)) ?? null,
    teamId: d.teamId ? String(d.teamId) : null, badge: String(d.badge), note: String(d.note ?? ""),
    createdAt: new Date(d.createdAt as string).toISOString(),
  }));
}

/* ---------- Shifts (creative) ---------- */
export interface ShiftDTO { id: string; teamId: string; user: { id: string; name: string } | null; day: string; startsAt: string; endsAt: string; role: string; notes: string; createdAt: string; }
function shiftDTO(s: Record<string, unknown>, users: Map<string, { id: string; name: string }>): ShiftDTO {
  return {
    id: String(s._id), teamId: String(s.teamId),
    user: s.userId ? users.get(String(s.userId)) ?? null : null,
    day: String(s.day), startsAt: new Date(s.startsAt as string).toISOString(), endsAt: new Date(s.endsAt as string).toISOString(),
    role: String(s.role), notes: String(s.notes ?? ""), createdAt: new Date(s.createdAt as string).toISOString(),
  };
}
export async function listShifts(session: SessionUser, teamId: string, limit: number): Promise<ShiftDTO[]> {
  await connectDB();
  objectId.parse(teamId);
  await requireTeamMember(teamId, session.id);
  const docs = await Shift.find({ teamId }).sort({ startsAt: 1, _id: 1 }).limit(limit).lean();
  const users = await findUsersByIds([...new Set(docs.map(d => d.userId ? String(d.userId) : "").filter(Boolean))]);
  const slim = new Map([...users.entries()].map(([k, v]) => [k, { id: v.id, name: v.name }]));
  return docs.map(d => shiftDTO(d as Record<string, unknown>, slim));
}
export async function createShift(session: SessionUser, raw: unknown): Promise<ShiftDTO> {
  await connectDB();
  const v = shiftCreateSchema.parse(raw);
  await requireTeamMember(v.teamId, session.id);
  const startsAt = new Date(v.startsAt), endsAt = new Date(v.endsAt);
  const day = startsAt.toISOString().slice(0, 10);
  if (v.userId) {
    const overlap = await Shift.findOne({
      teamId: v.teamId, userId: v.userId,
      startsAt: { $lt: endsAt }, endsAt: { $gt: startsAt },
    }).select("_id").lean();
    if (overlap) throw conflict("This user already has an overlapping shift");
  }
  const doc = await Shift.create({ teamId: v.teamId, userId: v.userId ?? null, day, startsAt, endsAt, role: v.role, notes: v.notes, createdBy: session.id });
  publish({ type: "shift.created", entity: { id: String(doc._id), teamId: v.teamId } });
  const users = v.userId ? await findUsersByIds([v.userId]) : new Map();
  const slim = new Map([...users.entries()].map(([k, val]) => [k, { id: val.id, name: val.name }]));
  return shiftDTO(doc.toObject() as Record<string, unknown>, slim);
}
export async function deleteShift(session: SessionUser, shiftId: string): Promise<{ deleted: boolean }> {
  await connectDB();
  objectId.parse(shiftId);
  const s = await Shift.findById(shiftId).lean();
  if (!s) throw notFound("Shift not found");
  await requireTeamMember(String(s.teamId), session.id);
  if (String(s.createdBy) !== session.id) throw forbidden("Only the creator can delete this shift");
  await Shift.deleteOne({ _id: shiftId });
  return { deleted: true };
}

/* ---------- Approvals (creative) ---------- */
export interface ApprovalDTO { id: string; teamId: string; requester: { id: string; name: string } | null; kind: string; title: string; details: string; status: string; decidedBy: { id: string; name: string } | null; decisionNote: string; decidedAt: string | null; createdAt: string; }
function approvalDTO(a: Record<string, unknown>, users: Map<string, { id: string; name: string }>): ApprovalDTO {
  return {
    id: String(a._id), teamId: String(a.teamId), requester: users.get(String(a.requesterId)) ?? null,
    kind: String(a.kind), title: String(a.title), details: String(a.details ?? ""), status: String(a.status),
    decidedBy: a.decidedBy ? users.get(String(a.decidedBy)) ?? null : null,
    decisionNote: String(a.decisionNote ?? ""), decidedAt: a.decidedAt ? new Date(a.decidedAt as string).toISOString() : null,
    createdAt: new Date(a.createdAt as string).toISOString(),
  };
}
async function hydrateApprovals(docs: Record<string, unknown>[]): Promise<ApprovalDTO[]> {
  if (docs.length === 0) return [];
  const ids = [...new Set(docs.flatMap(d => [String(d.requesterId), d.decidedBy ? String(d.decidedBy) : ""].filter(Boolean)))];
  const users = await findUsersByIds(ids);
  const slim = new Map([...users.entries()].map(([k, v]) => [k, { id: v.id, name: v.name }]));
  return docs.map(d => approvalDTO(d, slim));
}
export async function listApprovals(session: SessionUser, teamId: string, limit: number): Promise<ApprovalDTO[]> {
  await connectDB();
  objectId.parse(teamId);
  await requireTeamMember(teamId, session.id);
  const docs = await Approval.find({ teamId }).sort({ createdAt: -1, _id: -1 }).limit(limit).lean();
  return hydrateApprovals(docs as Record<string, unknown>[]);
}
export async function createApproval(session: SessionUser, raw: unknown): Promise<ApprovalDTO> {
  await connectDB();
  const v = approvalCreateSchema.parse(raw);
  await requireTeamMember(v.teamId, session.id);
  const doc = await Approval.create({ teamId: v.teamId, requesterId: session.id, kind: v.kind, title: v.title, details: v.details, status: "pending" });
  const { Member } = await import("../../models");
  const owners = await Member.find({ teamId: v.teamId, role: "owner" }).select("userId").lean();
  const targets = owners.map(o => String(o.userId)).filter(id => id !== session.id);
  if (targets.length) {
    await notifyMany(targets.map(uid => ({ userId: uid, type: "approval_request", title: `Approval requested: ${v.title}`, body: v.details.slice(0, 200), actorId: session.id, teamId: v.teamId })));
  }
  publish({ type: "approval.created", entity: { id: String(doc._id), teamId: v.teamId } });
  const [dto] = await hydrateApprovals([doc.toObject() as Record<string, unknown>]);
  return dto;
}
export async function decideApproval(session: SessionUser, approvalId: string, raw: unknown): Promise<ApprovalDTO> {
  await connectDB();
  objectId.parse(approvalId);
  const a = await Approval.findById(approvalId).lean();
  if (!a) throw notFound("Approval not found");
  await requireTeamOwner(String(a.teamId), session.id);
  const v = approvalDecideSchema.parse(raw);
  if (a.status !== "pending") throw conflict("This request has already been decided");
  const doc = await Approval.findOneAndUpdate(
    { _id: approvalId, status: "pending" },
    { $set: { status: v.decision, decidedBy: session.id, decisionNote: v.note, decidedAt: new Date() } },
    { new: true },
  ).lean();
  if (!doc) throw conflict("This request has already been decided");
  await notify({ userId: String(a.requesterId), type: "approval_decided", title: `Approval ${v.decision}: ${String(a.title)}`, body: v.note, actorId: session.id, teamId: String(a.teamId) });
  publish({ type: "approval.decided", entity: { id: approvalId, decision: v.decision } });
  const [dto] = await hydrateApprovals([doc as Record<string, unknown>]);
  return dto;
}
export { Channel as _ChannelExtras };
