import { z } from "zod";

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");

export const registerSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    name: z.string().trim().min(2).max(80),
    password: z.string().min(8).max(128).refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), { message: "Password must contain at least one letter and one digit" }),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    password: z.string().min(1).max(128),
  })
  .strict();

export const presenceSchema = z
  .object({
    presence: z.enum(["available", "busy", "dnd", "away", "offline"]).optional(),
    statusMessage: z.string().trim().max(140).optional(),
    preset: z.enum(["focus", "available"]).optional(),
  })
  .strict()
  .refine((v) => v.presence !== undefined || v.statusMessage !== undefined || v.preset !== undefined, {
    message: "Nothing to update",
  });

export const profilePatchSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    title: z.string().trim().max(120).optional(),
    bio: z.string().trim().max(500).optional(),
    statusMessage: z.string().trim().max(140).optional(),
    preferences: z
      .object({
        emailNotifications: z.boolean().optional(),
        pushNotifications: z.boolean().optional(),
        soundOnMessage: z.boolean().optional(),
        compactView: z.boolean().optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "No fields to update" });

export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z
      .string()
      .min(8)
      .max(128)
      .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), { message: "Password must contain at least one letter and one digit" }),
  })
  .strict();

export const teamCreateSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().max(500).optional().default(""),
    privacy: z.enum(["public", "private"]).optional().default("public"),
    color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "color must be a 6-digit hex value").optional().default("#5b5fc7"),
  })
  .strict();

export const teamPatchSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().max(500).optional(),
    privacy: z.enum(["public", "private"]).optional(),
    color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "color must be a 6-digit hex value").optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "No fields to update" });

export const channelCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    description: z.string().trim().max(300).optional().default(""),
    type: z.enum(["standard", "private"]).optional().default("standard"),
  })
  .strict();

export const channelPatchSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    description: z.string().trim().max(300).optional(),
    type: z.enum(["standard", "private"]).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "No fields to update" });

export const memberAddSchema = z
  .object({
    userId: objectId,
    role: z.enum(["owner", "member"]).optional().default("member"),
  })
  .strict();

export const memberRoleSchema = z
  .object({ role: z.enum(["owner", "member"]) })
  .strict();

export const postCreateSchema = z
  .object({
    body: z.string().trim().min(1).max(8000),
    parentId: objectId.nullable().optional().default(null),
  })
  .strict();

export const postPatchSchema = z
  .object({
    body: z.string().trim().min(1).max(8000).optional(),
    pinned: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "No fields to update" });

export const replyCreateSchema = z
  .object({ body: z.string().trim().min(1).max(8000) })
  .strict();

export const reactionSchema = z
  .object({ emoji: z.string().trim().min(1).max(16) })
  .strict();

export const chatCreateSchema = z
  .object({
    userId: objectId.optional(),
    memberIds: z.array(objectId).max(50).optional(),
    name: z.string().trim().max(100).optional().default(""),
  })
  .strict()
  .refine((v) => !!v.userId || (v.memberIds?.length ?? 0) >= 2, {
    message: "Provide userId for a DM or memberIds for a group chat",
  });

export const messageCreateSchema = z
  .object({
    body: z.string().trim().min(1).max(8000),
    replyToId: objectId.nullable().optional().default(null),
  })
  .strict();

export const messagePatchSchema = z
  .object({ body: z.string().trim().min(1).max(8000) })
  .strict();

export const meetingCreateSchema = z
  .object({
    title: z.string().trim().min(1).max(160),
    description: z.string().trim().max(1000).optional().default(""),
    attendeeIds: z.array(objectId).max(50).optional().default([]),
    teamId: objectId.nullable().optional().default(null),
    channelId: objectId.nullable().optional().default(null),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
  })
  .strict()
  .refine((v) => new Date(v.endsAt) > new Date(v.startsAt), { message: "endsAt must be after startsAt", path: ["endsAt"] });

export const meetingPatchSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    description: z.string().trim().max(1000).optional(),
    startsAt: z.string().datetime().optional(),
    endsAt: z.string().datetime().optional(),
    status: z.enum(["scheduled", "live", "ended"]).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "No fields to update" });

export const rsvpSchema = z
  .object({ rsvp: z.enum(["pending", "accepted", "declined", "tentative"]) })
  .strict();

export const notesSchema = z
  .object({
    notes: z.string().trim().max(8000).optional(),
    actionItems: z
      .array(
        z
          .object({
            text: z.string().trim().min(1).max(300),
            ownerId: objectId.nullable().optional().default(null),
            done: z.boolean().optional().default(false),
          })
          .strict(),
      )
      .max(50)
      .optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "No fields to update" });

export const meetingNotesSchema = notesSchema;

export const callCreateSchema = z
  .object({ calleeId: objectId })
  .strict();

export const fileCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    sizeBytes: z.number().int().min(0).max(1073741824),
    mimeType: z.string().trim().max(100).optional().default("application/octet-stream"),
    channelId: objectId.nullable().optional().default(null),
    teamId: objectId.nullable().optional().default(null),
  })
  .strict();

export const tabCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    kind: z.enum(["doc", "link", "website", "list"]).optional().default("link"),
    url: z.string().trim().max(500).optional().default(""),
  })
  .strict();

export const praiseCreateSchema = z
  .object({
    toId: objectId,
    badge: z.string().trim().min(1).max(16),
    note: z.string().trim().max(300).optional().default(""),
    teamId: objectId.nullable().optional().default(null),
  })
  .strict();

export const praiseSchema = praiseCreateSchema;

export const shiftCreateSchema = z
  .object({
    teamId: objectId,
    userId: objectId.nullable().optional().default(null),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    role: z.string().trim().max(60).optional().default("Support"),
    notes: z.string().trim().max(300).optional().default(""),
  })
  .strict()
  .refine((v) => new Date(v.endsAt) > new Date(v.startsAt), { message: "endsAt must be after startsAt", path: ["endsAt"] });

export const approvalCreateSchema = z
  .object({
    teamId: objectId,
    kind: z.enum(["leave", "budget", "access", "equipment", "other"]).optional().default("other"),
    title: z.string().trim().min(1).max(160),
    details: z.string().trim().max(1000).optional().default(""),
  })
  .strict();

export const approvalDecideSchema = z
  .object({
    decision: z.enum(["approved", "denied"]),
    note: z.string().trim().max(500).optional().default(""),
  })
  .strict();

export const addMemberSchema = memberAddSchema;

export const searchQuerySchema = z
  .object({ q: z.string().trim().min(2).max(100) })
  .strict();
