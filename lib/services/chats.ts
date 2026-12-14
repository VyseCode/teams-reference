import { Types } from "mongoose";
import { connectDB } from "../db";
import { badRequest, conflict, forbidden, gone, notFound } from "../errors";
import { cursorFilter, decodeCursor, encodeCursor } from "../pagination";
import { aggregateReactions, type PublicUser } from "../domain/types";
import { chatCreateSchema, messageCreateSchema, messagePatchSchema, objectId, reactionSchema } from "../domain/validation";
import { Chat, ChatMember, Message } from "../../models";
import type { SessionUser } from "../auth";
import { publish } from "../events";
import { findUsersByIds, parseMentions } from "./users";
import { notifyMany } from "./activity";

export interface ChatDTO {
  id: string; kind: string; name: string; members: PublicUser[]; otherUser: PublicUser | null;
  lastMessageAt: string | null; lastMessagePreview: string; unreadCount: number; createdAt: string;
}
export interface MessageDTO {
  id: string; chatId: string; author: PublicUser | null; body: string; replyToId: string | null;
  replyPreview: { authorName: string; body: string } | null;
  mentions: string[]; reactions: ReturnType<typeof aggregateReactions>;
  editedAt: string | null; createdAt: string; updatedAt: string;
}
async function requireChatMember(chatId: string, userId: string) {
  objectId.parse(chatId);
  const m = await ChatMember.findOne({ chatId, userId }).select("_id lastReadAt").lean();
  if (!m) throw notFound("Chat not found");
  return m;
}
async function chatDTO(chat: Record<string, unknown>, members: PublicUser[], meId: string, unread: number): Promise<ChatDTO> {
  const other = chat.kind === "dm" ? members.find(m => m.id !== meId) ?? null : null;
  const name = chat.kind === "dm" ? (other?.name ?? "Unknown") : String(chat.name || members.map(m => m.name).join(", "));
  return {
    id: String(chat._id), kind: String(chat.kind), name, members,
    otherUser: other,
    lastMessageAt: chat.lastMessageAt ? new Date(chat.lastMessageAt as string).toISOString() : null,
    lastMessagePreview: String(chat.lastMessagePreview ?? ""), unreadCount: unread,
    createdAt: new Date(chat.createdAt as string).toISOString(),
  };
}
export async function listChats(session: SessionUser): Promise<ChatDTO[]> {
  await connectDB();
  const memberships = await ChatMember.find({ userId: session.id }).select("chatId lastReadAt").lean();
  if (memberships.length === 0) return [];
  const chatIds = memberships.map(m => String(m.chatId));
  const chats = await Chat.find({ _id: { $in: chatIds } }).sort({ lastMessageAt: -1, createdAt: -1 }).limit(100).lean();
  const allMembers = await ChatMember.find({ chatId: { $in: chatIds } }).select("chatId userId").lean();
  const userIds = [...new Set(allMembers.map(m => String(m.userId)))];
  const users = await findUsersByIds(userIds);
  const membersByChat = new Map<string, PublicUser[]>();
  for (const m of allMembers) {
    const u = users.get(String(m.userId));
    if (!u) continue;
    const arr = membersByChat.get(String(m.chatId)) ?? [];
    arr.push(u); membersByChat.set(String(m.chatId), arr);
  }
  const readByChat = new Map(memberships.map(m => [String(m.chatId), m.lastReadAt ? new Date(m.lastReadAt as string) : null]));
  const out: ChatDTO[] = [];
  for (const c of chats) {
    const chat = c as Record<string, unknown>;
    const lastRead = readByChat.get(String(chat._id)) ?? null;
    let unread = 0;
    if (chat.lastMessageAt) {
      const filter: Record<string, unknown> = { chatId: chat._id, deletedAt: null, authorId: { $ne: session.id } };
      if (lastRead) filter.createdAt = { $gt: lastRead };
      unread = await Message.countDocuments(filter);
    }
    out.push(await chatDTO(chat, membersByChat.get(String(chat._id)) ?? [], session.id, unread));
  }
  return out;
}
export async function createChat(session: SessionUser, raw: unknown): Promise<ChatDTO> {
  await connectDB();
  const v = chatCreateSchema.parse(raw);
  if (v.userId) {
    if (v.userId === session.id) throw badRequest("Cannot create a chat with yourself");
    const target = await findUsersByIds([v.userId]);
    if (!target.has(v.userId)) throw notFound("User not found");
    // Find existing DM containing exactly these two members.
    const myChats = await ChatMember.find({ userId: session.id }).select("chatId").lean();
    const myChatIds = myChats.map(m => String(m.chatId));
    const candidates = await Chat.find({ _id: { $in: myChatIds }, kind: "dm" }).select("_id").lean();
    for (const cand of candidates) {
      const members = await ChatMember.find({ chatId: cand._id }).select("userId").lean();
      const ids = members.map(m => String(m.userId)).sort();
      if (ids.length === 2 && ids.includes(session.id) && ids.includes(v.userId)) {
        const users = await findUsersByIds(ids);
        return chatDTO(cand as Record<string, unknown>, [...users.values()], session.id, 0);
      }
    }
    const chat = await Chat.create({ kind: "dm", name: "", createdBy: session.id });
    await ChatMember.create([{ chatId: chat._id, userId: session.id }, { chatId: chat._id, userId: v.userId }]);
    const users = await findUsersByIds([session.id, v.userId]);
    publish({ type: "chat.created", entity: { id: String(chat._id) } });
    return chatDTO(chat.toObject() as Record<string, unknown>, [...users.values()], session.id, 0);
  }
  const memberIds = [...new Set([session.id, ...(v.memberIds ?? [])])];
  if (memberIds.length < 3) throw badRequest("Group chat needs at least 2 other members");
  const users = await findUsersByIds(memberIds);
  if (users.size !== memberIds.length) throw notFound("User not found");
  const chat = await Chat.create({ kind: "group", name: v.name ?? "", createdBy: session.id });
  await ChatMember.create(memberIds.map(uid => ({ chatId: chat._id, userId: uid })));
  publish({ type: "chat.created", entity: { id: String(chat._id) } });
  return chatDTO(chat.toObject() as Record<string, unknown>, [...users.values()], session.id, 0);
}
async function hydrateMessages(messages: Record<string, unknown>[], meId: string): Promise<MessageDTO[]> {
  if (messages.length === 0) return [];
  const authorIds = [...new Set(messages.map(m => String(m.authorId)))];
  const replyIds = [...new Set(messages.map(m => m.replyToId ? String(m.replyToId) : "").filter(Boolean))];
  const [authors, replies] = await Promise.all([
    findUsersByIds(authorIds),
    replyIds.length ? Message.find({ _id: { $in: replyIds } }).select("authorId body deletedAt").lean() : Promise.resolve([]),
  ]);
  const replyById = new Map(replies.map(r => [String(r._id), r]));
  const replyAuthors = await findUsersByIds([...new Set(replies.map(r => String(r.authorId)))]);
  return messages.map(m => {
    const reply = m.replyToId ? replyById.get(String(m.replyToId)) : undefined;
    return {
      id: String(m._id), chatId: String(m.chatId), author: authors.get(String(m.authorId)) ?? null,
      body: String(m.body), replyToId: m.replyToId ? String(m.replyToId) : null,
      replyPreview: reply ? { authorName: replyAuthors.get(String(reply.authorId))?.name ?? "Unknown", body: reply.deletedAt ? "Original message deleted" : String(reply.body).slice(0, 160) } : null,
      mentions: ((m.mentions ?? []) as unknown[]).map(String),
      reactions: aggregateReactions((m.reactions ?? []) as { emoji: string; userId: unknown }[], meId),
      editedAt: m.editedAt ? new Date(m.editedAt as string).toISOString() : null,
      createdAt: new Date(m.createdAt as string).toISOString(), updatedAt: new Date(m.updatedAt as string).toISOString(),
    };
  });
}
export async function listMessages(session: SessionUser, chatId: string, opts: { cursor: string | null; limit: number }) {
  await connectDB();
  await requireChatMember(chatId, session.id);
  const cur = decodeCursor(opts.cursor);
  const filter: Record<string, unknown> = { chatId, deletedAt: null, ...cursorFilter(cur) };
  const docs = await Message.find(filter).sort({ createdAt: -1, _id: -1 }).limit(opts.limit + 1).lean();
  const hasMore = docs.length > opts.limit;
  const page = (hasMore ? docs.slice(0, opts.limit) : docs) as Record<string, unknown>[];
  const items = (await hydrateMessages(page, session.id)).reverse();
  const last = page[page.length - 1];
  return { items, nextCursor: hasMore && last ? encodeCursor(last.createdAt as string, String(last._id)) : null };
}
export async function sendMessage(session: SessionUser, chatId: string, raw: unknown, clientMutationId?: string): Promise<MessageDTO> {
  await connectDB();
  await requireChatMember(chatId, session.id);
  const v = messageCreateSchema.parse(raw);
  if (v.replyToId) {
    const target = await Message.findOne({ _id: v.replyToId, chatId, deletedAt: null }).select("_id").lean();
    if (!target) throw notFound("Message to reply to not found");
  }
  const members = await ChatMember.find({ chatId }).select("userId").lean();
  const candidates = await findUsersByIds(members.map(m => String(m.userId)));
  const mentions = parseMentions(v.body, [...candidates.values()]).filter(id => id !== session.id);
  const doc = await Message.create({ chatId, authorId: session.id, body: v.body, replyToId: v.replyToId ?? null, mentions });
  await Chat.updateOne({ _id: chatId }, { $set: { lastMessageAt: doc.createdAt, lastMessagePreview: v.body.slice(0, 200) } });
  if (mentions.length > 0) {
    await notifyMany(mentions.map(uid => ({ userId: uid, type: "mention", title: "You were mentioned in a chat", body: v.body.slice(0, 200), actorId: session.id, chatId })));
  }
  publish({ type: "message.created", entity: { id: String(doc._id), chatId }, clientMutationId });
  const [dto] = await hydrateMessages([doc.toObject() as Record<string, unknown>], session.id);
  return dto;
}
async function loadVisibleMessage(session: SessionUser, messageId: string) {
  objectId.parse(messageId);
  const msg = await Message.findById(messageId).lean();
  if (!msg || msg.deletedAt) throw notFound("Message not found");
  await requireChatMember(String(msg.chatId), session.id);
  return msg as Record<string, unknown>;
}
export async function editMessage(session: SessionUser, messageId: string, raw: unknown): Promise<MessageDTO> {
  await connectDB();
  const msg = await loadVisibleMessage(session, messageId);
  if (String(msg.authorId) !== session.id) throw forbidden("Only the author can edit this message");
  const v = messagePatchSchema.parse(raw);
  const doc = await Message.findByIdAndUpdate(messageId, { $set: { body: v.body, editedAt: new Date() } }, { new: true }).lean();
  if (!doc) throw notFound("Message not found");
  const [dto] = await hydrateMessages([doc as Record<string, unknown>], session.id);
  return dto;
}
export async function deleteMessage(session: SessionUser, messageId: string): Promise<{ deleted: boolean }> {
  await connectDB();
  objectId.parse(messageId);
  const msg = await Message.findById(messageId).lean();
  if (!msg) throw notFound("Message not found");
  if (msg.deletedAt) throw gone("Message already deleted");
  await requireChatMember(String(msg.chatId), session.id);
  if (String(msg.authorId) !== session.id) throw forbidden("Only the author can delete this message");
  await Message.updateOne({ _id: messageId }, { $set: { deletedAt: new Date(), body: "" } });
  publish({ type: "message.deleted", entity: { id: messageId } });
  return { deleted: true };
}
export async function toggleMessageReaction(session: SessionUser, messageId: string, raw: unknown) {
  await connectDB();
  const msg = await loadVisibleMessage(session, messageId);
  const v = reactionSchema.parse(raw);
  const reactions = (msg.reactions ?? []) as { emoji: string; userId: unknown }[];
  const has = reactions.some(r => r.emoji === v.emoji && String(r.userId) === session.id);
  if (has) await Message.updateOne({ _id: messageId }, { $pull: { reactions: { emoji: v.emoji, userId: session.id } } });
  else await Message.updateOne({ _id: messageId }, { $push: { reactions: { emoji: v.emoji, userId: new Types.ObjectId(session.id) } } });
  const fresh = await Message.findById(messageId).lean();
  return aggregateReactions((fresh?.reactions ?? []) as { emoji: string; userId: unknown }[], session.id);
}
export async function markChatRead(session: SessionUser, chatId: string): Promise<{ read: boolean }> {
  await connectDB();
  await requireChatMember(chatId, session.id);
  await ChatMember.updateOne({ chatId, userId: session.id }, { $set: { lastReadAt: new Date() } });
  return { read: true };
}
export { conflict as _conflictChats };
