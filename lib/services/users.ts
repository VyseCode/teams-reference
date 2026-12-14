import bcrypt from "bcryptjs";
import { connectDB } from "../db";
import { badRequest, conflict, notFound, unauthorized } from "../errors";
import { publicUser, type PublicUser } from "../domain/types";
import { loginSchema, passwordChangeSchema, presenceSchema, profilePatchSchema, registerSchema } from "../domain/validation";
import { User } from "../../models";
import { signToken, setSessionCookie, type SessionUser } from "../auth";

export async function registerUser(raw: unknown): Promise<{ user: PublicUser; session: SessionUser }> {
  await connectDB();
  const v = registerSchema.parse(raw);
  const existing = await User.findOne({ email: v.email }).select("_id").lean();
  if (existing) throw conflict("An account with this email already exists");
  const passwordHash = await bcrypt.hash(v.password, 12);
  const doc = await User.create({ name: v.name, email: v.email, passwordHash, presence: "available" });
  const session: SessionUser = { id: String(doc._id), email: doc.email, name: doc.name };
  await setSessionCookie(await signToken(session));
  return { user: publicUser(doc.toObject()), session };
}
export async function loginUser(raw: unknown): Promise<{ user: PublicUser; session: SessionUser }> {
  await connectDB();
  const v = loginSchema.parse(raw);
  const doc = await User.findOne({ email: v.email }).select("+passwordHash").lean();
  if (!doc) throw unauthorized("Invalid email or password");
  const okPw = await bcrypt.compare(v.password, String(doc.passwordHash));
  if (!okPw) throw unauthorized("Invalid email or password");
  const session: SessionUser = { id: String(doc._id), email: String(doc.email), name: String(doc.name) };
  await setSessionCookie(await signToken(session));
  const { passwordHash: _omit, ...rest } = doc as Record<string, unknown>;
  void _omit;
  return { user: publicUser(rest), session };
}
export async function getUserById(id: string): Promise<PublicUser | null> {
  await connectDB();
  const doc = await User.findById(id).lean();
  return doc ? publicUser(doc as Record<string, unknown>) : null;
}
export async function getMe(session: SessionUser): Promise<PublicUser | null> { return getUserById(session.id); }
export async function listUsers(limit = 100): Promise<PublicUser[]> {
  await connectDB();
  const docs = await User.find({}).select("name email title bio presence statusMessage focusPreset preferences createdAt").sort({ name: 1 }).limit(Math.min(limit, 200)).lean();
  return docs.map(d => publicUser(d as Record<string, unknown>));
}
export async function updatePresence(session: SessionUser, raw: unknown): Promise<PublicUser> {
  await connectDB();
  const v = presenceSchema.parse(raw);
  const patch: Record<string, unknown> = {};
  if (v.preset === "focus") { patch.presence = "dnd"; patch.statusMessage = "Focusing — please ping later"; patch.focusPreset = true; }
  else if (v.preset === "available") { patch.presence = "available"; patch.focusPreset = false; }
  else {
    if (v.presence !== undefined) { patch.presence = v.presence; patch.focusPreset = false; }
    if (v.statusMessage !== undefined) patch.statusMessage = v.statusMessage;
  }
  const doc = await User.findByIdAndUpdate(session.id, { $set: patch }, { new: true }).lean();
  if (!doc) throw notFound("User not found");
  return publicUser(doc as Record<string, unknown>);
}
export async function updateProfile(session: SessionUser, raw: unknown): Promise<PublicUser> {
  await connectDB();
  const v = profilePatchSchema.parse(raw);
  const patch: Record<string, unknown> = {};
  if (v.name !== undefined) patch.name = v.name;
  if (v.title !== undefined) patch.title = v.title;
  if (v.bio !== undefined) patch.bio = v.bio;
  if (v.statusMessage !== undefined) patch.statusMessage = v.statusMessage;
  if (v.preferences) for (const [k, val] of Object.entries(v.preferences)) if (val !== undefined) patch[`preferences.${k}`] = val;
  if (Object.keys(patch).length === 0) throw badRequest("Nothing to update");
  const doc = await User.findByIdAndUpdate(session.id, { $set: patch }, { new: true }).lean();
  if (!doc) throw notFound("User not found");
  return publicUser(doc as Record<string, unknown>);
}
export async function changePassword(session: SessionUser, raw: unknown): Promise<{ changed: boolean }> {
  await connectDB();
  const v = passwordChangeSchema.parse(raw);
  const doc = await User.findById(session.id).select("+passwordHash").lean();
  if (!doc) throw notFound("User not found");
  const okPw = await bcrypt.compare(v.currentPassword, String(doc.passwordHash));
  if (!okPw) throw unauthorized("Current password is incorrect");
  if (v.newPassword === v.currentPassword) throw badRequest("New password must differ from the current password");
  const passwordHash = await bcrypt.hash(v.newPassword, 12);
  await User.updateOne({ _id: session.id }, { $set: { passwordHash } });
  return { changed: true };
}
export async function findUsersByIds(ids: string[]): Promise<Map<string, PublicUser>> {
  await connectDB();
  if (ids.length === 0) return new Map();
  const docs = await User.find({ _id: { $in: ids } }).select("name email title presence statusMessage").lean();
  const m = new Map<string, PublicUser>();
  for (const d of docs) { const p = publicUser(d as Record<string, unknown>); m.set(p.id, p); }
  return m;
}
export function parseMentions(body: string, candidates: PublicUser[]): string[] {
  const ids: string[] = [];
  for (const c of candidates) {
    const first = c.name.split(" ")[0];
    const patterns = [c.name, first];
    for (const p of patterns) {
      if (p.length >= 2 && new RegExp(`@${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(body)) { ids.push(c.id); break; }
    }
  }
  return ids;
}
