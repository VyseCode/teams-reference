import { Types } from "mongoose";
import { connectDB } from "../db";
import { badRequest, forbidden, gone, notFound } from "../errors";
import { cursorFilter, decodeCursor, encodeCursor } from "../pagination";
import { aggregateReactions, type PublicUser } from "../domain/types";
import { objectId, postCreateSchema, postPatchSchema, reactionSchema } from "../domain/validation";
import { Channel, Member, Post, SavedPost } from "../../models";
import type { SessionUser } from "../auth";
import { publish } from "../events";
import { findUsersByIds, parseMentions } from "./users";
import { notifyMany } from "./activity";
import { getChannel } from "./teams";

export interface PostDTO {
  id: string; channelId: string; teamId: string; author: PublicUser | null; body: string;
  parentId: string | null; mentions: string[]; reactions: ReturnType<typeof aggregateReactions>;
  replyCount: number; pinned: boolean; savedByMe: boolean; createdAt: string; updatedAt: string;
}
function postDTO(p: Record<string, unknown>, authors: Map<string, PublicUser>, saved: Set<string>, meId: string): PostDTO {
  return {
    id: String(p._id), channelId: String(p.channelId), teamId: String(p.teamId),
    author: authors.get(String(p.authorId)) ?? null, body: String(p.body),
    parentId: p.parentId ? String(p.parentId) : null,
    mentions: ((p.mentions ?? []) as unknown[]).map(String),
    reactions: aggregateReactions((p.reactions ?? []) as { emoji: string; userId: unknown }[], meId),
    replyCount: Number(p.replyCount ?? 0), pinned: Boolean(p.pinned),
    savedByMe: saved.has(String(p._id)),
    createdAt: new Date(p.createdAt as string).toISOString(), updatedAt: new Date(p.updatedAt as string).toISOString(),
  };
}
async function hydrate(posts: Record<string, unknown>[], meId: string): Promise<PostDTO[]> {
  if (posts.length === 0) return [];
  const authorIds = [...new Set(posts.map(p => String(p.authorId)))];
  const [authors, savedDocs] = await Promise.all([
    findUsersByIds(authorIds),
    SavedPost.find({ userId: meId, postId: { $in: posts.map(p => String(p._id)) } }).select("postId").lean(),
  ]);
  const saved = new Set(savedDocs.map(s => String(s.postId)));
  return posts.map(p => postDTO(p, authors, saved, meId));
}
export async function listChannelPosts(session: SessionUser, channelId: string, opts: { cursor: string | null; limit: number }) {
  await connectDB();
  objectId.parse(channelId);
  await getChannel(session, channelId);
  const cur = decodeCursor(opts.cursor);
  const filter: Record<string, unknown> = { channelId, parentId: null, deletedAt: null, ...cursorFilter(cur) };
  const docs = await Post.find(filter).sort({ createdAt: -1, _id: -1 }).limit(opts.limit + 1).lean();
  const hasMore = docs.length > opts.limit;
  const page = (hasMore ? docs.slice(0, opts.limit) : docs) as Record<string, unknown>[];
  const items = await hydrate(page, session.id);
  const last = page[page.length - 1];
  return { items, nextCursor: hasMore && last ? encodeCursor(last.createdAt as string, String(last._id)) : null };
}
export async function listReplies(session: SessionUser, postId: string) {
  await connectDB();
  objectId.parse(postId);
  const root = await Post.findById(postId).select("channelId deletedAt").lean();
  if (!root || root.deletedAt) throw notFound("Post not found");
  await getChannel(session, String(root.channelId));
  const docs = await Post.find({ parentId: postId, deletedAt: null }).sort({ createdAt: 1, _id: 1 }).limit(100).lean();
  return hydrate(docs as Record<string, unknown>[], session.id);
}
export async function createPost(session: SessionUser, channelId: string, raw: unknown, clientMutationId?: string): Promise<PostDTO> {
  await connectDB();
  objectId.parse(channelId);
  const ch = await getChannel(session, channelId);
  const v = postCreateSchema.parse(raw);
  let parentId: string | null = null;
  if (v.parentId) {
    const parent = await Post.findOne({ _id: v.parentId, channelId, deletedAt: null }).select("_id parentId").lean();
    if (!parent) throw notFound("Parent post not found");
    parentId = String(parent.parentId ?? parent._id);
  }
  const memberDocs = await Member.find({ teamId: ch.teamId }).select("userId").lean();
  const candidates = await findUsersByIds(memberDocs.map(m => String(m.userId)));
  const mentions = parseMentions(v.body, [...candidates.values()]).filter(id => id !== session.id);
  const doc = await Post.create({ channelId, teamId: ch.teamId, authorId: session.id, body: v.body, parentId, mentions });
  if (parentId) await Post.updateOne({ _id: parentId }, { $inc: { replyCount: 1 } });
  if (mentions.length > 0) {
    await notifyMany(mentions.map(uid => ({
      userId: uid, type: "mention", title: `You were mentioned in #${String(ch.name)}`,
      body: v.body.slice(0, 200), actorId: session.id, teamId: String(ch.teamId), channelId,
    })));
  }
  publish({ type: parentId ? "post.replyCreated" : "post.created", entity: { id: String(doc._id), channelId }, clientMutationId });
  const [dto] = await hydrate([doc.toObject() as Record<string, unknown>], session.id);
  return dto;
}
async function loadVisiblePost(session: SessionUser, postId: string) {
  objectId.parse(postId);
  const post = await Post.findById(postId).lean();
  if (!post || post.deletedAt) throw notFound("Post not found");
  await getChannel(session, String(post.channelId));
  return post as Record<string, unknown>;
}
export async function updatePost(session: SessionUser, postId: string, raw: unknown): Promise<PostDTO> {
  await connectDB();
  const post = await loadVisiblePost(session, postId);
  if (String(post.authorId) !== session.id) throw forbidden("Only the author can edit this post");
  const v = postPatchSchema.parse(raw);
  const patch: Record<string, unknown> = {};
  if (v.body !== undefined) patch.body = v.body;
  if (v.pinned !== undefined) patch.pinned = v.pinned;
  const doc = await Post.findByIdAndUpdate(postId, { $set: patch }, { new: true }).lean();
  if (!doc) throw notFound("Post not found");
  const [dto] = await hydrate([doc as Record<string, unknown>], session.id);
  return dto;
}
export async function deletePost(session: SessionUser, postId: string): Promise<{ deleted: boolean }> {
  await connectDB();
  objectId.parse(postId);
  const post = await Post.findById(postId).lean();
  if (!post) throw notFound("Post not found");
  if (post.deletedAt) throw gone("Post already deleted");
  await getChannel(session, String(post.channelId));
  if (String(post.authorId) !== session.id) throw forbidden("Only the author can delete this post");
  await Post.updateOne({ _id: postId }, { $set: { deletedAt: new Date(), body: "" } });
  if (post.parentId) await Post.updateOne({ _id: post.parentId }, { $inc: { replyCount: -1 } });
  publish({ type: "post.deleted", entity: { id: postId } });
  return { deleted: true };
}
export async function togglePostReaction(session: SessionUser, postId: string, raw: unknown) {
  await connectDB();
  const post = await loadVisiblePost(session, postId);
  const v = reactionSchema.parse(raw);
  const reactions = (post.reactions ?? []) as { emoji: string; userId: unknown }[];
  const has = reactions.some(r => r.emoji === v.emoji && String(r.userId) === session.id);
  if (has) await Post.updateOne({ _id: postId }, { $pull: { reactions: { emoji: v.emoji, userId: session.id } } });
  else await Post.updateOne({ _id: postId }, { $push: { reactions: { emoji: v.emoji, userId: new Types.ObjectId(session.id) } } });
  const fresh = await Post.findById(postId).lean();
  return aggregateReactions((fresh?.reactions ?? []) as { emoji: string; userId: unknown }[], session.id);
}
export async function toggleSavePost(session: SessionUser, postId: string): Promise<{ saved: boolean }> {
  await connectDB();
  await loadVisiblePost(session, postId);
  const existing = await SavedPost.findOne({ userId: session.id, postId }).select("_id").lean();
  if (existing) { await SavedPost.deleteOne({ _id: existing._id }); return { saved: false }; }
  await SavedPost.create({ userId: session.id, postId });
  return { saved: true };
}
export async function listSavedPosts(session: SessionUser) {
  await connectDB();
  const saved = await SavedPost.find({ userId: session.id }).sort({ createdAt: -1 }).limit(100).lean();
  if (saved.length === 0) return [];
  const posts = await Post.find({ _id: { $in: saved.map(s => String(s.postId)) }, deletedAt: null }).lean();
  const byId = new Map(posts.map(p => [String(p._id), p as Record<string, unknown>]));
  const ordered = saved.map(s => byId.get(String(s.postId))).filter(Boolean) as Record<string, unknown>[];
  // Only include posts the user can still see (channel membership).
  const visible: Record<string, unknown>[] = [];
  const channelIds = [...new Set(ordered.map(p => String(p.channelId)))];
  const channels = await Channel.find({ _id: { $in: channelIds } }).select("teamId").lean();
  const teamIds = [...new Set(channels.map(c => String(c.teamId)))];
  const memberships = await Member.find({ teamId: { $in: teamIds }, userId: session.id }).select("teamId").lean();
  const myTeams = new Set(memberships.map(m => String(m.teamId)));
  const teamByChannel = new Map(channels.map(c => [String(c._id), String(c.teamId)]));
  for (const p of ordered) if (myTeams.has(teamByChannel.get(String(p.channelId)) ?? "")) visible.push(p);
  return hydrate(visible, session.id);
}
export async function getPinnedPosts(session: SessionUser, channelId: string) {
  await connectDB();
  objectId.parse(channelId);
  await getChannel(session, channelId);
  const docs = await Post.find({ channelId, pinned: true, deletedAt: null }).sort({ createdAt: -1 }).limit(20).lean();
  return hydrate(docs as Record<string, unknown>[], session.id);
}
export { badRequest as _badRequestPosts };
