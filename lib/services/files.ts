import { connectDB } from "../db";
import { notFound } from "../errors";
import { fileCreateSchema, objectId } from "../domain/validation";
import { FileRec } from "../../models";
import type { SessionUser } from "../auth";
import { publish } from "../events";
import { findUsersByIds } from "./users";
import { getChannel, requireTeamMember } from "./teams";

export interface FileDTO {
  id: string; name: string; sizeBytes: number; mimeType: string; channelId: string | null;
  teamId: string | null; uploadedBy: { id: string; name: string } | null;
  simulatedUrl: string; createdAt: string;
}
function fileDTO(f: Record<string, unknown>, users: Map<string, { id: string; name: string }>): FileDTO {
  const u = users.get(String(f.uploadedBy));
  return {
    id: String(f._id), name: String(f.name), sizeBytes: Number(f.sizeBytes), mimeType: String(f.mimeType),
    channelId: f.channelId ? String(f.channelId) : null, teamId: f.teamId ? String(f.teamId) : null,
    uploadedBy: u ?? null, simulatedUrl: String(f.simulatedUrl ?? ""),
    createdAt: new Date(f.createdAt as string).toISOString(),
  };
}
async function hydrate(files: Record<string, unknown>[]): Promise<FileDTO[]> {
  if (files.length === 0) return [];
  const users = await findUsersByIds([...new Set(files.map(f => String(f.uploadedBy)))]);
  const slim = new Map([...users.entries()].map(([k, v]) => [k, { id: v.id, name: v.name }]));
  return files.map(f => fileDTO(f, slim));
}
export async function listFiles(session: SessionUser, opts: { channelId?: string | null; teamId?: string | null; limit: number }): Promise<FileDTO[]> {
  await connectDB();
  const filter: Record<string, unknown> = {};
  if (opts.channelId) { objectId.parse(opts.channelId); await getChannel(session, opts.channelId); filter.channelId = opts.channelId; }
  else if (opts.teamId) { objectId.parse(opts.teamId); await requireTeamMember(opts.teamId, session.id); filter.teamId = opts.teamId; }
  else {
    const { Member } = await import("../../models");
    const memberships = await Member.find({ userId: session.id }).select("teamId").lean();
    filter.teamId = { $in: memberships.map(m => String(m.teamId)) };
  }
  const docs = await FileRec.find(filter).sort({ createdAt: -1, _id: -1 }).limit(opts.limit).lean();
  return hydrate(docs as Record<string, unknown>[]);
}
export async function createFile(session: SessionUser, raw: unknown): Promise<FileDTO> {
  await connectDB();
  const v = fileCreateSchema.parse(raw);
  let teamId: string | null = v.teamId ?? null;
  if (v.channelId) {
    const ch = await getChannel(session, v.channelId);
    teamId = String(ch.teamId);
  } else if (v.teamId) {
    await requireTeamMember(v.teamId, session.id);
  } else {
    const { Member } = await import("../../models");
    const first = await Member.findOne({ userId: session.id }).select("teamId").lean();
    if (!first) throw notFound("Join a team before adding files");
    teamId = String(first.teamId);
  }
  const doc = await FileRec.create({
    name: v.name, sizeBytes: v.sizeBytes, mimeType: v.mimeType,
    channelId: v.channelId ?? null, teamId, uploadedBy: session.id,
    simulatedUrl: `simulated://files/${v.name}`,
  });
  publish({ type: "file.created", entity: { id: String(doc._id) } });
  const [dto] = await hydrate([doc.toObject() as Record<string, unknown>]);
  return dto;
}
export async function deleteFile(session: SessionUser, fileId: string): Promise<{ deleted: boolean }> {
  await connectDB();
  objectId.parse(fileId);
  const f = await FileRec.findById(fileId).lean();
  if (!f) throw notFound("File not found");
  if (f.teamId) await requireTeamMember(String(f.teamId), session.id);
  if (String(f.uploadedBy) !== session.id) {
    const { forbidden } = await import("../errors");
    throw forbidden("Only the uploader can delete this file");
  }
  await FileRec.deleteOne({ _id: fileId });
  return { deleted: true };
}
