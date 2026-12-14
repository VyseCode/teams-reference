import { connectDB } from "../db";
import { badRequest, conflict, forbidden, notFound } from "../errors";
import { channelCreateSchema, channelPatchSchema, memberAddSchema, memberRoleSchema, teamCreateSchema, teamPatchSchema, objectId } from "../domain/validation";
import { Channel, Member, Team, User } from "../../models";
import type { SessionUser } from "../auth";
import { publish } from "../events";
import { findUsersByIds } from "./users";

export interface TeamDTO { id: string; name: string; description: string; privacy: string; ownerId: string; color: string; memberCount: number; myRole: string; createdAt: string; }
export interface ChannelDTO { id: string; teamId: string; name: string; description: string; type: string; createdBy: string; createdAt: string; }
function teamDTO(t: Record<string, unknown>, role: string): TeamDTO {
  return { id: String(t._id), name: String(t.name), description: String(t.description ?? ""), privacy: String(t.privacy), ownerId: String(t.ownerId), color: String(t.color ?? "#5b5fc7"), memberCount: Number(t.memberCount ?? 0), myRole: role, createdAt: new Date(t.createdAt as string).toISOString() };
}
function channelDTO(c: Record<string, unknown>): ChannelDTO {
  return { id: String(c._id), teamId: String(c.teamId), name: String(c.name), description: String(c.description ?? ""), type: String(c.type), createdBy: String(c.createdBy), createdAt: new Date(c.createdAt as string).toISOString() };
}
export async function getMembership(teamId: string, userId: string) {
  await connectDB();
  return Member.findOne({ teamId, userId }).select("role").lean();
}
export async function requireTeamMember(teamId: string, userId: string) {
  const m = await getMembership(teamId, userId);
  if (!m) throw notFound("Team not found");
  return m;
}
export async function requireTeamOwner(teamId: string, userId: string) {
  const m = await requireTeamMember(teamId, userId);
  if (m.role !== "owner") throw forbidden("Only team owners can do that");
  return m;
}
export async function listMyTeams(session: SessionUser): Promise<{ teams: TeamDTO[]; channels: ChannelDTO[] }> {
  await connectDB();
  const memberships = await Member.find({ userId: session.id }).select("teamId role").lean();
  const teamIds = memberships.map(m => String(m.teamId));
  if (teamIds.length === 0) return { teams: [], channels: [] };
  const [teams, channels] = await Promise.all([
    Team.find({ _id: { $in: teamIds } }).sort({ name: 1 }).lean(),
    Channel.find({ teamId: { $in: teamIds } }).sort({ name: 1 }).lean(),
  ]);
  const roleByTeam = new Map(memberships.map(m => [String(m.teamId), String(m.role)]));
  return { teams: teams.map(t => teamDTO(t as Record<string, unknown>, roleByTeam.get(String(t._id)) ?? "member")), channels: channels.map(c => channelDTO(c as Record<string, unknown>)) };
}
export async function createTeam(session: SessionUser, raw: unknown): Promise<TeamDTO> {
  await connectDB();
  const v = teamCreateSchema.parse(raw);
  const dup = await Team.findOne({ name: v.name }).select("_id").lean();
  if (dup) throw conflict("A team with this name already exists");
  const team = await Team.create({ name: v.name, description: v.description, privacy: v.privacy, color: v.color, ownerId: session.id, memberCount: 1 });
  await Member.create({ teamId: team._id, userId: session.id, role: "owner" });
  publish({ type: "team.created", entity: { id: String(team._id) } });
  return teamDTO(team.toObject() as Record<string, unknown>, "owner");
}
export async function getTeam(session: SessionUser, teamId: string): Promise<{ team: TeamDTO; channels: ChannelDTO[] }> {
  await connectDB();
  objectId.parse(teamId);
  const m = await requireTeamMember(teamId, session.id);
  const [team, channels] = await Promise.all([
    Team.findById(teamId).lean(),
    Channel.find({ teamId }).sort({ name: 1 }).lean(),
  ]);
  if (!team) throw notFound("Team not found");
  return { team: teamDTO(team as Record<string, unknown>, String(m.role)), channels: channels.map(c => channelDTO(c as Record<string, unknown>)) };
}
export async function updateTeam(session: SessionUser, teamId: string, raw: unknown): Promise<TeamDTO> {
  await connectDB();
  objectId.parse(teamId);
  const m = await requireTeamOwner(teamId, session.id);
  const v = teamPatchSchema.parse(raw);
  if (v.name && v.name !== (await Team.findById(teamId).select("name").lean())?.name) {
    const dup = await Team.findOne({ name: v.name, _id: { $ne: teamId } }).select("_id").lean();
    if (dup) throw conflict("A team with this name already exists");
  }
  const doc = await Team.findByIdAndUpdate(teamId, { $set: v }, { new: true }).lean();
  if (!doc) throw notFound("Team not found");
  return teamDTO(doc as Record<string, unknown>, String(m.role));
}
export async function joinTeam(session: SessionUser, teamId: string): Promise<TeamDTO> {
  await connectDB();
  objectId.parse(teamId);
  const team = await Team.findById(teamId).lean();
  if (!team || team.privacy === "private") throw notFound("Team not found");
  const existing = await Member.findOne({ teamId, userId: session.id }).select("_id role").lean();
  if (existing) throw conflict("Already a member of this team");
  await Member.create({ teamId, userId: session.id, role: "member" });
  await Team.updateOne({ _id: teamId }, { $inc: { memberCount: 1 } });
  publish({ type: "team.joined", entity: { teamId, userId: session.id } });
  const fresh = await Team.findById(teamId).lean();
  return teamDTO(fresh as Record<string, unknown>, "member");
}
export async function leaveTeam(session: SessionUser, teamId: string): Promise<{ left: boolean }> {
  await connectDB();
  objectId.parse(teamId);
  const m = await requireTeamMember(teamId, session.id);
  if (m.role === "owner") {
    const owners = await Member.countDocuments({ teamId, role: "owner" });
    if (owners <= 1) throw forbidden("The sole owner cannot leave; promote another owner first");
  }
  await Member.deleteOne({ teamId, userId: session.id });
  await Team.updateOne({ _id: teamId }, { $inc: { memberCount: -1 } });
  publish({ type: "team.left", entity: { teamId, userId: session.id } });
  return { left: true };
}
export async function listTeamMembers(session: SessionUser, teamId: string) {
  await connectDB();
  objectId.parse(teamId);
  await requireTeamMember(teamId, session.id);
  const members = await Member.find({ teamId }).select("userId role createdAt").sort({ role: 1, createdAt: 1 }).lean();
  const users = await findUsersByIds(members.map(m => String(m.userId)));
  return members.map(m => ({ user: users.get(String(m.userId)) ?? null, role: String(m.role), joinedAt: new Date(m.createdAt as string).toISOString() }));
}
export async function addTeamMember(session: SessionUser, teamId: string, raw: unknown) {
  await connectDB();
  objectId.parse(teamId);
  await requireTeamOwner(teamId, session.id);
  const v = memberAddSchema.parse(raw);
  const target = await User.findById(v.userId).select("_id").lean();
  if (!target) throw notFound("User not found");
  const existing = await Member.findOne({ teamId, userId: v.userId }).select("_id").lean();
  if (existing) throw conflict("User is already a member");
  const doc = await Member.create({ teamId, userId: v.userId, role: v.role });
  await Team.updateOne({ _id: teamId }, { $inc: { memberCount: 1 } });
  publish({ type: "team.memberAdded", entity: { teamId, userId: v.userId } });
  return { id: String(doc._id), teamId, userId: v.userId, role: v.role };
}
export async function setMemberRole(session: SessionUser, teamId: string, userId: string, raw: unknown) {
  await connectDB();
  objectId.parse(teamId); objectId.parse(userId);
  await requireTeamOwner(teamId, session.id);
  const v = memberRoleSchema.parse(raw);
  const target = await Member.findOne({ teamId, userId }).lean();
  if (!target) throw notFound("Member not found");
  if (target.role === "owner" && v.role === "member") {
    const owners = await Member.countDocuments({ teamId, role: "owner" });
    if (owners <= 1) throw conflict("Cannot demote the last owner");
  }
  await Member.updateOne({ _id: target._id }, { $set: { role: v.role } });
  return { teamId, userId, role: v.role };
}
export async function removeTeamMember(session: SessionUser, teamId: string, userId: string) {
  await connectDB();
  objectId.parse(teamId); objectId.parse(userId);
  await requireTeamOwner(teamId, session.id);
  if (userId === session.id) throw badRequest("Use leave to remove yourself");
  const target = await Member.findOne({ teamId, userId }).lean();
  if (!target) throw notFound("Member not found");
  if (target.role === "owner") {
    const owners = await Member.countDocuments({ teamId, role: "owner" });
    if (owners <= 1) throw conflict("Cannot remove the last owner");
  }
  await Member.deleteOne({ _id: target._id });
  await Team.updateOne({ _id: teamId }, { $inc: { memberCount: -1 } });
  return { removed: true };
}
export async function createChannel(session: SessionUser, teamId: string, raw: unknown): Promise<ChannelDTO> {
  await connectDB();
  objectId.parse(teamId);
  await requireTeamMember(teamId, session.id);
  const v = channelCreateSchema.parse(raw);
  const dup = await Channel.findOne({ teamId, name: v.name }).select("_id").lean();
  if (dup) throw conflict("A channel with this name already exists in this team");
  const doc = await Channel.create({ teamId, name: v.name, description: v.description, type: v.type, createdBy: session.id });
  publish({ type: "channel.created", entity: { id: String(doc._id), teamId } });
  return channelDTO(doc.toObject() as Record<string, unknown>);
}
export async function getChannel(session: SessionUser, channelId: string) {
  await connectDB();
  objectId.parse(channelId);
  const ch = await Channel.findById(channelId).lean();
  if (!ch) throw notFound("Channel not found");
  await requireTeamMember(String(ch.teamId), session.id);
  return ch as Record<string, unknown>;
}
export async function updateChannel(session: SessionUser, channelId: string, raw: unknown): Promise<ChannelDTO> {
  await connectDB();
  objectId.parse(channelId);
  const ch = await Channel.findById(channelId).lean();
  if (!ch) throw notFound("Channel not found");
  await requireTeamOwner(String(ch.teamId), session.id);
  const v = channelPatchSchema.parse(raw);
  if (v.name && v.name !== ch.name) {
    const dup = await Channel.findOne({ teamId: ch.teamId, name: v.name, _id: { $ne: channelId } }).select("_id").lean();
    if (dup) throw conflict("A channel with this name already exists in this team");
  }
  const doc = await Channel.findByIdAndUpdate(channelId, { $set: v }, { new: true }).lean();
  if (!doc) throw notFound("Channel not found");
  return channelDTO(doc as Record<string, unknown>);
}
export { channelDTO, teamDTO };
