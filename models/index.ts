import mongoose, { type InferSchemaType, type Model, Schema, Types } from "mongoose";

const oid = { type: Schema.Types.ObjectId, ref: "User", required: true, index: true } as const;

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  title: { type: String, default: "", trim: true, maxlength: 120 },
  bio: { type: String, default: "", trim: true, maxlength: 500 },
  presence: { type: String, enum: ["available", "busy", "dnd", "away", "offline"], default: "available" },
  statusMessage: { type: String, default: "", trim: true, maxlength: 140 },
  focusPreset: { type: Boolean, default: false },
  preferences: {
    emailNotifications: { type: Boolean, default: true },
    pushNotifications: { type: Boolean, default: true },
    soundOnMessage: { type: Boolean, default: false },
    compactView: { type: Boolean, default: false },
  },
  seedKey: { type: String, unique: true, sparse: true },
}, { timestamps: true, strict: true });
userSchema.index({ name: 1 });

const teamSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, default: "", trim: true, maxlength: 500 },
  privacy: { type: String, enum: ["public", "private"], default: "public" },
  ownerId: oid,
  color: { type: String, default: "#5b5fc7", maxlength: 16 },
  memberCount: { type: Number, default: 0, min: 0 },
  seedKey: { type: String, unique: true, sparse: true },
}, { timestamps: true, strict: true });
teamSchema.index({ name: 1 });

const memberSchema = new Schema({
  teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true, index: true },
  userId: oid,
  role: { type: String, enum: ["owner", "member"], default: "member" },
  seedKey: { type: String, unique: true, sparse: true },
}, { timestamps: true, strict: true });
memberSchema.index({ teamId: 1, userId: 1 }, { unique: true });

const channelSchema = new Schema({
  teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 60 },
  description: { type: String, default: "", trim: true, maxlength: 300 },
  type: { type: String, enum: ["standard", "private"], default: "standard" },
  createdBy: oid,
  seedKey: { type: String, unique: true, sparse: true },
}, { timestamps: true, strict: true });
channelSchema.index({ teamId: 1, name: 1 }, { unique: true });

const reactionSchema = new Schema({
  emoji: { type: String, required: true, maxlength: 16 },
  userId: oid,
}, { _id: false });

const postSchema = new Schema({
  channelId: { type: Schema.Types.ObjectId, ref: "Channel", required: true, index: true },
  teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true, index: true },
  authorId: oid,
  body: { type: String, required: true, trim: true, maxlength: 8000 },
  parentId: { type: Schema.Types.ObjectId, ref: "Post", default: null, index: true },
  mentions: [{ type: Schema.Types.ObjectId, ref: "User" }],
  reactions: [reactionSchema],
  replyCount: { type: Number, default: 0, min: 0 },
  pinned: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null },
  seedKey: { type: String, unique: true, sparse: true },
}, { timestamps: true, strict: true });
postSchema.index({ channelId: 1, parentId: 1, createdAt: -1, _id: -1 });
postSchema.index({ body: "text" });

const chatSchema = new Schema({
  kind: { type: String, enum: ["dm", "group"], required: true },
  name: { type: String, default: "", trim: true, maxlength: 100 },
  createdBy: oid,
  lastMessageAt: { type: Date, default: null },
  lastMessagePreview: { type: String, default: "", maxlength: 200 },
  seedKey: { type: String, unique: true, sparse: true },
}, { timestamps: true, strict: true });
chatSchema.index({ lastMessageAt: -1 });

const chatMemberSchema = new Schema({
  chatId: { type: Schema.Types.ObjectId, ref: "Chat", required: true, index: true },
  userId: oid,
  lastReadAt: { type: Date, default: null },
  seedKey: { type: String, unique: true, sparse: true },
}, { timestamps: true, strict: true });
chatMemberSchema.index({ chatId: 1, userId: 1 }, { unique: true });
chatMemberSchema.index({ userId: 1, chatId: 1 });

const messageSchema = new Schema({
  chatId: { type: Schema.Types.ObjectId, ref: "Chat", required: true, index: true },
  authorId: oid,
  body: { type: String, required: true, trim: true, maxlength: 8000 },
  replyToId: { type: Schema.Types.ObjectId, ref: "Message", default: null },
  mentions: [{ type: Schema.Types.ObjectId, ref: "User" }],
  reactions: [reactionSchema],
  editedAt: { type: Date, default: null },
  deletedAt: { type: Date, default: null },
  seedKey: { type: String, unique: true, sparse: true },
}, { timestamps: true, strict: true });
messageSchema.index({ chatId: 1, createdAt: -1, _id: -1 });
messageSchema.index({ body: "text" });

const attendeeSchema = new Schema({
  userId: oid,
  rsvp: { type: String, enum: ["pending", "accepted", "declined", "tentative"], default: "pending" },
  joinedAt: { type: Date, default: null },
  present: { type: Boolean, default: false },
}, { _id: false });

const actionItemSchema = new Schema({
  text: { type: String, required: true, trim: true, maxlength: 300 },
  ownerId: { type: Schema.Types.ObjectId, ref: "User", default: null },
  done: { type: Boolean, default: false },
}, { _id: true });

const meetingSchema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, default: "", trim: true, maxlength: 1000 },
  organizerId: oid,
  teamId: { type: Schema.Types.ObjectId, ref: "Team", default: null, index: true },
  channelId: { type: Schema.Types.ObjectId, ref: "Channel", default: null },
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  attendees: [attendeeSchema],
  notes: { type: String, default: "", trim: true, maxlength: 8000 },
  actionItems: [actionItemSchema],
  status: { type: String, enum: ["scheduled", "live", "ended"], default: "scheduled" },
  seedKey: { type: String, unique: true, sparse: true },
}, { timestamps: true, strict: true });
meetingSchema.index({ startsAt: 1, _id: 1 });
meetingSchema.index({ "attendees.userId": 1, startsAt: 1 });

const fileSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 200 },
  sizeBytes: { type: Number, required: true, min: 0, max: 1073741824 },
  mimeType: { type: String, default: "application/octet-stream", maxlength: 100 },
  channelId: { type: Schema.Types.ObjectId, ref: "Channel", default: null, index: true },
  teamId: { type: Schema.Types.ObjectId, ref: "Team", default: null, index: true },
  uploadedBy: oid,
  simulatedUrl: { type: String, default: "", maxlength: 500 },
  seedKey: { type: String, unique: true, sparse: true },
}, { timestamps: true, strict: true });
fileSchema.index({ channelId: 1, createdAt: -1, _id: -1 });
fileSchema.index({ name: "text" });

const activitySchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  type: { type: String, required: true, maxlength: 40 },
  title: { type: String, required: true, trim: true, maxlength: 300 },
  body: { type: String, default: "", trim: true, maxlength: 1000 },
  actorId: { type: Schema.Types.ObjectId, ref: "User", default: null },
  teamId: { type: Schema.Types.ObjectId, ref: "Team", default: null },
  channelId: { type: Schema.Types.ObjectId, ref: "Channel", default: null },
  chatId: { type: Schema.Types.ObjectId, ref: "Chat", default: null },
  meetingId: { type: Schema.Types.ObjectId, ref: "Meeting", default: null },
  read: { type: Boolean, default: false },
  seedKey: { type: String, unique: true, sparse: true },
}, { timestamps: true, strict: true });
activitySchema.index({ userId: 1, read: 1, createdAt: -1, _id: -1 });

const savedSchema = new Schema({
  userId: oid,
  postId: { type: Schema.Types.ObjectId, ref: "Post", required: true },
  seedKey: { type: String, unique: true, sparse: true },
}, { timestamps: true, strict: true });
savedSchema.index({ userId: 1, postId: 1 }, { unique: true });

const channelTabSchema = new Schema({
  channelId: { type: Schema.Types.ObjectId, ref: "Channel", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 60 },
  kind: { type: String, enum: ["doc", "link", "website", "list"], default: "link" },
  url: { type: String, default: "", trim: true, maxlength: 500 },
  createdBy: oid,
  seedKey: { type: String, unique: true, sparse: true },
}, { timestamps: true, strict: true });
channelTabSchema.index({ channelId: 1, name: 1 }, { unique: true });

const praiseSchema = new Schema({
  fromId: oid,
  toId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  teamId: { type: Schema.Types.ObjectId, ref: "Team", default: null, index: true },
  badge: { type: String, required: true, maxlength: 16 },
  note: { type: String, default: "", trim: true, maxlength: 300 },
  seedKey: { type: String, unique: true, sparse: true },
}, { timestamps: true, strict: true });
praiseSchema.index({ toId: 1, createdAt: -1, _id: -1 });

const shiftSchema = new Schema({
  teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", default: null },
  day: { type: String, required: true, maxlength: 20 },
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  role: { type: String, default: "Support", trim: true, maxlength: 60 },
  notes: { type: String, default: "", trim: true, maxlength: 300 },
  createdBy: oid,
  seedKey: { type: String, unique: true, sparse: true },
}, { timestamps: true, strict: true });
shiftSchema.index({ teamId: 1, startsAt: 1, _id: 1 });

const approvalSchema = new Schema({
  teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true, index: true },
  requesterId: oid,
  kind: { type: String, enum: ["leave", "budget", "access", "equipment", "other"], default: "other" },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  details: { type: String, default: "", trim: true, maxlength: 1000 },
  status: { type: String, enum: ["pending", "approved", "denied"], default: "pending" },
  decidedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  decisionNote: { type: String, default: "", trim: true, maxlength: 500 },
  decidedAt: { type: Date, default: null },
  seedKey: { type: String, unique: true, sparse: true },
}, { timestamps: true, strict: true });
approvalSchema.index({ teamId: 1, status: 1, createdAt: -1, _id: -1 });
approvalSchema.index({ requesterId: 1, createdAt: -1 });

function reg<T>(name: string, schema: Schema) {
  return (mongoose.models[name] as Model<T> | undefined) ?? mongoose.model<T>(name, schema);
}
export const User = reg<InferSchemaType<typeof userSchema>>("User", userSchema);
export const Team = reg<InferSchemaType<typeof teamSchema>>("Team", teamSchema);
export const Member = reg<InferSchemaType<typeof memberSchema>>("Member", memberSchema);
export const Channel = reg<InferSchemaType<typeof channelSchema>>("Channel", channelSchema);
export const Post = reg<InferSchemaType<typeof postSchema>>("Post", postSchema);
export const Chat = reg<InferSchemaType<typeof chatSchema>>("Chat", chatSchema);
export const ChatMember = reg<InferSchemaType<typeof chatMemberSchema>>("ChatMember", chatMemberSchema);
export const Message = reg<InferSchemaType<typeof messageSchema>>("Message", messageSchema);
export const Meeting = reg<InferSchemaType<typeof meetingSchema>>("Meeting", meetingSchema);
export const FileRec = reg<InferSchemaType<typeof fileSchema>>("FileRec", fileSchema);
export const Activity = reg<InferSchemaType<typeof activitySchema>>("Activity", activitySchema);
export const SavedPost = reg<InferSchemaType<typeof savedSchema>>("SavedPost", savedSchema);
export const ChannelTab = reg<InferSchemaType<typeof channelTabSchema>>("ChannelTab", channelTabSchema);
export const Praise = reg<InferSchemaType<typeof praiseSchema>>("Praise", praiseSchema);
export const Shift = reg<InferSchemaType<typeof shiftSchema>>("Shift", shiftSchema);
export const Approval = reg<InferSchemaType<typeof approvalSchema>>("Approval", approvalSchema);
export { Types };
