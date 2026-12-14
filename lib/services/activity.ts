import { connectDB } from "../db";
import { Activity } from "../../models";
import type { SessionUser } from "../auth";
import { findUsersByIds } from "./users";
import { requireTeamMember } from "./teams";
import { objectId } from "../domain/validation";

export interface ActivityInput {
  userId: string; type: string; title: string; body?: string; actorId?: string | null;
  teamId?: string | null; channelId?: string | null; chatId?: string | null; meetingId?: string | null;
}
export async function notify(input: ActivityInput): Promise<void> {
  await connectDB();
  await Activity.create({
    userId: input.userId, type: input.type, title: input.title, body: input.body ?? "",
    actorId: input.actorId ?? null, teamId: input.teamId ?? null, channelId: input.channelId ?? null,
    chatId: input.chatId ?? null, meetingId: input.meetingId ?? null, read: false,
  });
}
export async function notifyMany(inputs: ActivityInput[]): Promise<void> {
  if (inputs.length === 0) return;
  await connectDB();
  await Activity.insertMany(inputs.map(i => ({
    userId: i.userId, type: i.type, title: i.title, body: i.body ?? "",
    actorId: i.actorId ?? null, teamId: i.teamId ?? null, channelId: i.channelId ?? null,
    chatId: i.chatId ?? null, meetingId: i.meetingId ?? null, read: false,
  })));
}
export async function listActivity(session: SessionUser, opts: { teamId?: string | null; limit: number }) {
  await connectDB();
  const filter: Record<string, unknown> = { userId: session.id };
  if (opts.teamId) { objectId.parse(opts.teamId); await requireTeamMember(opts.teamId, session.id); filter.teamId = opts.teamId; }
  const docs = await Activity.find(filter).sort({ createdAt: -1, _id: -1 }).limit(opts.limit).lean();
  const actorIds = [...new Set(docs.map(d => d.actorId ? String(d.actorId) : "").filter(Boolean))];
  const users = await findUsersByIds(actorIds);
  return docs.map(d => ({
    id: String(d._id), type: String(d.type), title: String(d.title), body: String(d.body ?? ""),
    actor: d.actorId ? users.get(String(d.actorId)) ?? null : null,
    teamId: d.teamId ? String(d.teamId) : null, channelId: d.channelId ? String(d.channelId) : null,
    chatId: d.chatId ? String(d.chatId) : null, meetingId: d.meetingId ? String(d.meetingId) : null,
    read: Boolean(d.read), createdAt: new Date(d.createdAt as string).toISOString(),
  }));
}
export async function unreadCount(session: SessionUser): Promise<number> {
  await connectDB();
  return Activity.countDocuments({ userId: session.id, read: false });
}
export async function markAllRead(session: SessionUser): Promise<{ updated: number }> {
  await connectDB();
  const r = await Activity.updateMany({ userId: session.id, read: false }, { $set: { read: true } });
  return { updated: r.modifiedCount ?? 0 };
}
