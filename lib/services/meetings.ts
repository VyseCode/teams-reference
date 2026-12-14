import { connectDB } from "../db";
import { badRequest, conflict, forbidden, notFound } from "../errors";
import { meetingCreateSchema, meetingPatchSchema, notesSchema, objectId, rsvpSchema } from "../domain/validation";
import { Channel, Meeting, Team } from "../../models";
import type { SessionUser } from "../auth";
import { publish } from "../events";
import { findUsersByIds } from "./users";
import { notifyMany } from "./activity";
import { requireTeamMember } from "./teams";

export interface MeetingDTO {
  id: string; title: string; description: string; organizer: { id: string; name: string } | null;
  teamId: string | null; channelId: string | null; startsAt: string; endsAt: string;
  status: string; notes: string;
  actionItems: { id: string; text: string; ownerId: string | null; ownerName: string | null; done: boolean }[];
  attendees: { user: { id: string; name: string; presence: string } | null; rsvp: string; present: boolean; joinedAt: string | null }[];
  myRsvp: string | null; myPresent: boolean; createdAt: string;
}
function meetingDTO(m: Record<string, unknown>, users: Map<string, { id: string; name: string; presence: string }>, meId: string): MeetingDTO {
  const attendees = ((m.attendees ?? []) as Record<string, unknown>[]).map(a => ({
    user: users.get(String(a.userId)) ?? null, rsvp: String(a.rsvp ?? "pending"),
    present: Boolean(a.present), joinedAt: a.joinedAt ? new Date(a.joinedAt as string).toISOString() : null,
  }));
  const mine = ((m.attendees ?? []) as Record<string, unknown>[]).find(a => String(a.userId) === meId);
  return {
    id: String(m._id), title: String(m.title), description: String(m.description ?? ""),
    organizer: users.get(String(m.organizerId)) ?? null,
    teamId: m.teamId ? String(m.teamId) : null, channelId: m.channelId ? String(m.channelId) : null,
    startsAt: new Date(m.startsAt as string).toISOString(), endsAt: new Date(m.endsAt as string).toISOString(),
    status: String(m.status), notes: String(m.notes ?? ""),
    actionItems: ((m.actionItems ?? []) as Record<string, unknown>[]).map(ai => ({
      id: String(ai._id), text: String(ai.text), ownerId: ai.ownerId ? String(ai.ownerId) : null,
      ownerName: ai.ownerId ? users.get(String(ai.ownerId))?.name ?? null : null, done: Boolean(ai.done),
    })),
    attendees, myRsvp: mine ? String(mine.rsvp) : null, myPresent: Boolean(mine?.present),
    createdAt: new Date(m.createdAt as string).toISOString(),
  };
}
async function hydrateMeetings(meetings: Record<string, unknown>[], meId: string): Promise<MeetingDTO[]> {
  if (meetings.length === 0) return [];
  const ids = new Set<string>();
  for (const m of meetings) {
    ids.add(String(m.organizerId));
    for (const a of (m.attendees ?? []) as Record<string, unknown>[]) ids.add(String(a.userId));
    for (const ai of (m.actionItems ?? []) as Record<string, unknown>[]) if (ai.ownerId) ids.add(String(ai.ownerId));
  }
  const users = await findUsersByIds([...ids]);
  const slim = new Map([...users.entries()].map(([k, v]) => [k, { id: v.id, name: v.name, presence: v.presence }]));
  return meetings.map(m => meetingDTO(m, slim, meId));
}
async function loadVisibleMeeting(session: SessionUser, meetingId: string) {
  objectId.parse(meetingId);
  const m = await Meeting.findById(meetingId).lean();
  if (!m) throw notFound("Meeting not found");
  const isAttendee = ((m.attendees ?? []) as Record<string, unknown>[]).some(a => String(a.userId) === session.id);
  const isOrganizer = String(m.organizerId) === session.id;
  if (!isAttendee && !isOrganizer) {
    if (m.teamId) await requireTeamMember(String(m.teamId), session.id);
    else throw notFound("Meeting not found");
  }
  return m as Record<string, unknown>;
}
export async function createMeeting(session: SessionUser, raw: unknown): Promise<MeetingDTO> {
  await connectDB();
  const v = meetingCreateSchema.parse(raw);
  if (v.teamId) await requireTeamMember(v.teamId, session.id);
  if (v.channelId) {
    const ch = await Channel.findById(v.channelId).select("teamId").lean();
    if (!ch) throw notFound("Channel not found");
    await requireTeamMember(String(ch.teamId), session.id);
    if (v.teamId && String(ch.teamId) !== v.teamId) throw badRequest("Channel does not belong to team");
  }
  const attendeeIds = [...new Set([session.id, ...v.attendeeIds])];
  if (attendeeIds.length > 51) throw badRequest("Too many attendees");
  const users = await findUsersByIds(attendeeIds);
  if (users.size !== attendeeIds.length) throw notFound("Attendee not found");
  const doc = await Meeting.create({
    title: v.title, description: v.description, organizerId: session.id,
    teamId: v.teamId ?? null, channelId: v.channelId ?? null,
    startsAt: new Date(v.startsAt), endsAt: new Date(v.endsAt),
    attendees: attendeeIds.map(uid => ({ userId: uid, rsvp: uid === session.id ? "accepted" : "pending", present: false })),
    status: "scheduled",
  });
  const others = attendeeIds.filter(id => id !== session.id);
  if (others.length) {
    await notifyMany(others.map(uid => ({
      userId: uid, type: "meeting_invite", title: `Meeting invite: ${v.title}`,
      body: `${new Date(v.startsAt).toLocaleString()} — ${v.title}`, actorId: session.id,
      teamId: v.teamId ?? null, channelId: v.channelId ?? null, meetingId: String(doc._id),
    })));
  }
  publish({ type: "meeting.created", entity: { id: String(doc._id) } });
  const [dto] = await hydrateMeetings([doc.toObject() as Record<string, unknown>], session.id);
  return dto;
}
export async function listMeetings(session: SessionUser, opts: { upcoming?: boolean; limit: number }): Promise<MeetingDTO[]> {
  await connectDB();
  const filter: Record<string, unknown> = { $or: [{ organizerId: session.id }, { "attendees.userId": session.id }] };
  if (opts.upcoming) filter.startsAt = { $gte: new Date(Date.now() - 60 * 60 * 1000) };
  const docs = await Meeting.find(filter).sort({ startsAt: 1, _id: 1 }).limit(opts.limit).lean();
  return hydrateMeetings(docs as Record<string, unknown>[], session.id);
}
export async function getMeeting(session: SessionUser, meetingId: string): Promise<MeetingDTO> {
  await connectDB();
  const m = await loadVisibleMeeting(session, meetingId);
  const [dto] = await hydrateMeetings([m], session.id);
  return dto;
}
export async function updateMeeting(session: SessionUser, meetingId: string, raw: unknown): Promise<MeetingDTO> {
  await connectDB();
  const m = await loadVisibleMeeting(session, meetingId);
  if (String(m.organizerId) !== session.id) throw forbidden("Only the organizer can edit this meeting");
  const v = meetingPatchSchema.parse(raw);
  const startsAt = v.startsAt ? new Date(v.startsAt) : new Date(m.startsAt as string);
  const endsAt = v.endsAt ? new Date(v.endsAt) : new Date(m.endsAt as string);
  if (endsAt <= startsAt) throw badRequest("endsAt must be after startsAt");
  const patch: Record<string, unknown> = { ...v, startsAt, endsAt };
  const doc = await Meeting.findByIdAndUpdate(meetingId, { $set: patch }, { new: true }).lean();
  if (!doc) throw notFound("Meeting not found");
  const [dto] = await hydrateMeetings([doc as Record<string, unknown>], session.id);
  return dto;
}
export async function deleteMeeting(session: SessionUser, meetingId: string): Promise<{ deleted: boolean }> {
  await connectDB();
  const m = await loadVisibleMeeting(session, meetingId);
  if (String(m.organizerId) !== session.id) throw forbidden("Only the organizer can delete this meeting");
  await Meeting.deleteOne({ _id: meetingId });
  publish({ type: "meeting.deleted", entity: { id: meetingId } });
  return { deleted: true };
}
export async function rsvpMeeting(session: SessionUser, meetingId: string, raw: unknown): Promise<MeetingDTO> {
  await connectDB();
  objectId.parse(meetingId);
  const v = rsvpSchema.parse(raw);
  const res = await Meeting.updateOne(
    { _id: meetingId, "attendees.userId": session.id },
    { $set: { "attendees.$.rsvp": v.rsvp } },
  );
  if (res.matchedCount === 0) throw notFound("Meeting not found");
  return getMeeting(session, meetingId);
}
export async function joinMeeting(session: SessionUser, meetingId: string): Promise<MeetingDTO> {
  await connectDB();
  objectId.parse(meetingId);
  const res = await Meeting.updateOne(
    { _id: meetingId, "attendees.userId": session.id },
    { $set: { "attendees.$.present": true, "attendees.$.joinedAt": new Date(), "attendees.$.rsvp": "accepted", status: "live" } },
  );
  if (res.matchedCount === 0) throw notFound("Meeting not found");
  publish({ type: "meeting.joined", entity: { id: meetingId, userId: session.id } });
  return getMeeting(session, meetingId);
}
export async function leaveMeeting(session: SessionUser, meetingId: string): Promise<MeetingDTO> {
  await connectDB();
  objectId.parse(meetingId);
  const res = await Meeting.updateOne(
    { _id: meetingId, "attendees.userId": session.id },
    { $set: { "attendees.$.present": false } },
  );
  if (res.matchedCount === 0) throw notFound("Meeting not found");
  publish({ type: "meeting.left", entity: { id: meetingId, userId: session.id } });
  return getMeeting(session, meetingId);
}
export async function updateNotes(session: SessionUser, meetingId: string, raw: unknown): Promise<MeetingDTO> {
  await connectDB();
  const m = await loadVisibleMeeting(session, meetingId);
  const isAttendee = ((m.attendees ?? []) as Record<string, unknown>[]).some(a => String(a.userId) === session.id);
  if (!isAttendee && String(m.organizerId) !== session.id) throw notFound("Meeting not found");
  const v = notesSchema.parse(raw);
  const patch: Record<string, unknown> = {};
  if (v.notes !== undefined) patch.notes = v.notes;
  if (v.actionItems !== undefined) patch.actionItems = v.actionItems;
  const doc = await Meeting.findByIdAndUpdate(meetingId, { $set: patch }, { new: true }).lean();
  if (!doc) throw notFound("Meeting not found");
  publish({ type: "meeting.notesUpdated", entity: { id: meetingId } });
  const [dto] = await hydrateMeetings([doc as Record<string, unknown>], session.id);
  return dto;
}
export async function listCalendar(session: SessionUser, opts: { from?: string | null; to?: string | null; limit: number }) {
  await connectDB();
  const filter: Record<string, unknown> = { $or: [{ organizerId: session.id }, { "attendees.userId": session.id }] };
  const range: Record<string, Date> = {};
  if (opts.from) { const d = new Date(opts.from); if (!Number.isNaN(d.getTime())) range.$gte = d; }
  if (opts.to) { const d = new Date(opts.to); if (!Number.isNaN(d.getTime())) range.$lte = d; }
  if (Object.keys(range).length) filter.startsAt = range;
  const docs = await Meeting.find(filter).sort({ startsAt: 1, _id: 1 }).limit(opts.limit).lean();
  return hydrateMeetings(docs as Record<string, unknown>[], session.id);
}
export { conflict as _conflictMeetings, Team as _TeamMeetings };
