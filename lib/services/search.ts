import { connectDB } from "../db";
import { escapeRegex } from "../pagination";
import { Channel, FileRec, Meeting, Message, Post, Team, User } from "../../models";
import type { SessionUser } from "../auth";
import { findUsersByIds } from "./users";
import { Member } from "../../models";

export async function searchAll(session: SessionUser, rawQ: string) {
  await connectDB();
  const q = rawQ.trim().slice(0, 100);
  const rx = new RegExp(escapeRegex(q), "i");
  const memberships = await Member.find({ userId: session.id }).select("teamId").lean();
  const myTeamIds = memberships.map(m => String(m.teamId));
  const [users, teams, channels, posts, messages, files, meetings] = await Promise.all([
    User.find({ name: rx }).select("name email title presence").limit(10).lean(),
    Team.find({ name: rx, _id: { $in: myTeamIds } }).select("name description privacy").limit(10).lean(),
    Channel.find({ name: rx, teamId: { $in: myTeamIds } }).select("name teamId").limit(10).lean(),
    Post.find({ body: rx, teamId: { $in: myTeamIds }, deletedAt: null, parentId: null }).select("body channelId authorId createdAt").sort({ createdAt: -1 }).limit(15).lean(),
    Message.find({ body: rx, deletedAt: null }).select("body chatId authorId createdAt").sort({ createdAt: -1 }).limit(15).lean(),
    FileRec.find({ name: rx, teamId: { $in: myTeamIds } }).select("name channelId teamId sizeBytes").limit(10).lean(),
    Meeting.find({ title: rx, $or: [{ organizerId: session.id }, { "attendees.userId": session.id }] }).select("title startsAt").sort({ startsAt: 1 }).limit(10).lean(),
  ]);
  // Filter messages to chats the user belongs to.
  const { ChatMember } = await import("../../models");
  const myChats = await ChatMember.find({ userId: session.id }).select("chatId").lean();
  const myChatIds = new Set(myChats.map(m => String(m.chatId)));
  const visibleMessages = messages.filter(m => myChatIds.has(String(m.chatId)));
  const authorIds = [...new Set([...posts.map(p => String(p.authorId)), ...visibleMessages.map(m => String(m.authorId))])];
  const authors = await findUsersByIds(authorIds);
  return {
    query: q,
    users: users.map(u => ({ id: String(u._id), name: String(u.name), email: String(u.email), title: String(u.title ?? ""), presence: String(u.presence) })),
    teams: teams.map(t => ({ id: String(t._id), name: String(t.name), description: String(t.description ?? ""), privacy: String(t.privacy) })),
    channels: channels.map(c => ({ id: String(c._id), name: String(c.name), teamId: String(c.teamId) })),
    posts: posts.map(p => ({ id: String(p._id), body: String(p.body).slice(0, 240), channelId: String(p.channelId), author: authors.get(String(p.authorId))?.name ?? null, createdAt: new Date(p.createdAt as string).toISOString() })),
    messages: visibleMessages.map(m => ({ id: String(m._id), body: String(m.body).slice(0, 240), chatId: String(m.chatId), author: authors.get(String(m.authorId))?.name ?? null, createdAt: new Date(m.createdAt as string).toISOString() })),
    files: files.map(f => ({ id: String(f._id), name: String(f.name), channelId: f.channelId ? String(f.channelId) : null, teamId: f.teamId ? String(f.teamId) : null, sizeBytes: Number(f.sizeBytes) })),
    meetings: meetings.map(m => ({ id: String(m._id), title: String(m.title), startsAt: new Date(m.startsAt as string).toISOString() })),
  };
}
