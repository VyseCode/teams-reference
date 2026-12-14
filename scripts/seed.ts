import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB, dbName } from "../lib/db";
import { Activity, Approval, Channel, ChannelTab, Chat, ChatMember, FileRec, Meeting, Member, Message, Post, Praise, SavedPost, Shift, Team, User } from "../models";

const PASSWORD = "Demo1234!";
const HOUR = 3600_000, DAY = 24 * HOUR;
function ago(days: number, hours = 0): Date { return new Date(Date.now() - days * DAY - hours * HOUR); }
function inDays(days: number, hours = 0): Date { return new Date(Date.now() + days * DAY + hours * HOUR); }

async function upsert(model: mongoose.Model<mongoose.Document>, seedKey: string, doc: Record<string, unknown>): Promise<string> {
  const { createdAt, updatedAt, ...rest } = doc as Record<string, unknown>;
  void updatedAt;
  await model.updateOne({ seedKey }, { $setOnInsert: { ...rest, seedKey, ...(createdAt ? { createdAt } : {}) } }, { upsert: true });
  const found = await model.findOne({ seedKey }).select("_id").lean();
  return String(found!._id);
}

interface U { key: string; name: string; title: string; presence: string; statusMessage?: string; bio?: string; }
const USERS: U[] = [
  { key: "maya", name: "Maya Chen", title: "Engineering Manager", presence: "available", statusMessage: "In planning reviews", bio: "Leads the platform team. Coffee first, standup second." },
  { key: "liam", name: "Liam O'Connor", title: "Senior Engineer", presence: "available", bio: "Backend systems and distributed queues." },
  { key: "priya", name: "Priya Nair", title: "Product Designer", presence: "busy", statusMessage: "In a design critique", bio: "Design systems, research ops, and tidy Figma files." },
  { key: "noah", name: "Noah Williams", title: "Frontend Engineer", presence: "available", bio: "React performance nerd. Ships accessible UI." },
  { key: "sofia", name: "Sofia Ramirez", title: "Product Manager", presence: "available", statusMessage: "Roadmap week", bio: "Owns the collaboration roadmap." },
  { key: "ethan", name: "Ethan Brooks", title: "DevOps Engineer", presence: "away", statusMessage: "On-call rotation", bio: "Kubernetes, CI pipelines, and calm incident channels." },
  { key: "ava", name: "Ava Thompson", title: "QA Engineer", presence: "available", bio: "Breaks things so users don't have to." },
  { key: "lucas", name: "Lucas Meyer", title: "Data Analyst", presence: "dnd", statusMessage: "Deep in a dashboard", bio: "Turns event streams into decisions." },
  { key: "mia", name: "Mia Kowalski", title: "Support Lead", presence: "available", bio: "Runs the support roster and the praise wall." },
  { key: "james", name: "James Park", title: "Security Engineer", presence: "busy", bio: "Threat modeling and access reviews." },
  { key: "isabella", name: "Isabella Rossi", title: "Content Designer", presence: "available", bio: "Words that make product feel human." },
  { key: "benjamin", name: "Benjamin Adeyemi", title: "Backend Engineer", presence: "offline", bio: "APIs, billing, and boring reliability." },
  { key: "charlotte", name: "Charlotte Dubois", title: "Engineering Manager", presence: "available", bio: "Leads the mobile guild." },
  { key: "henry", name: "Henry Novak", title: "Site Reliability Engineer", presence: "away", bio: "SLOs, error budgets, and postmortems." },
  { key: "amelia", name: "Amelia Hart", title: "UX Researcher", presence: "available", bio: "Interviews, synthesis, and sticky notes." },
  { key: "daniel", name: "Daniel Kim", title: "Support Specialist", presence: "available", bio: "First responder for customer escalations." },
];

async function main() {
  await connectDB();
  const name = dbName();
  if (!name.endsWith("_ref") || process.env.NODE_ENV === "production") {
    throw new Error(`Refusing to seed unexpected database: ${name}`);
  }
  const hash = await bcrypt.hash(PASSWORD, 12);
  const counts: Record<string, number> = {};

  // Users
  const userId: Record<string, string> = {};
  for (const u of USERS) {
    userId[u.key] = await upsert(User as never, `user:${u.key}`, {
      name: u.name, email: `${u.key}@northwind.example.test`, passwordHash: hash,
      title: u.title, bio: u.bio ?? "", presence: u.presence, statusMessage: u.statusMessage ?? "",
      createdAt: ago(60),
    });
  }
  counts.users = await User.countDocuments({ seedKey: /^user:/ });

  // Teams
  const teamId: Record<string, string> = {};
  teamId.platform = await upsert(Team as never, "team:platform", {
    name: "Platform Engineering", description: "Builds the core collaboration platform: realtime, search and reliability.",
    privacy: "public", ownerId: userId.maya, color: "#5b5fc7", memberCount: 10, createdAt: ago(55),
  });
  teamId.design = await upsert(Team as never, "team:design", {
    name: "Design Guild", description: "Product design, research and content for every surface.",
    privacy: "public", ownerId: userId.priya, color: "#038387", memberCount: 8, createdAt: ago(48),
  });
  counts.teams = await Team.countDocuments({ seedKey: /^team:/ });

  // Members
  const platformMembers: [string, string][] = [
    ["maya", "owner"], ["liam", "member"], ["noah", "member"], ["ethan", "member"], ["ava", "member"],
    ["lucas", "member"], ["james", "member"], ["benjamin", "member"], ["henry", "member"], ["sofia", "member"],
  ];
  const designMembers: [string, string][] = [
    ["priya", "owner"], ["sofia", "member"], ["noah", "member"], ["isabella", "member"],
    ["amelia", "member"], ["charlotte", "member"], ["mia", "member"], ["daniel", "member"],
  ];
  for (const [k, role] of platformMembers) await upsert(Member as never, `member:platform:${k}`, { teamId: teamId.platform, userId: userId[k], role, createdAt: ago(50) });
  for (const [k, role] of designMembers) await upsert(Member as never, `member:design:${k}`, { teamId: teamId.design, userId: userId[k], role, createdAt: ago(45) });
  counts.members = await Member.countDocuments({ seedKey: /^member:/ });

  // Channels
  const channelId: Record<string, string> = {};
  const channelDefs: [string, string, string, string][] = [
    ["platform-general", "platform", "general", "Company-wide platform updates and hellos."],
    ["platform-eng", "platform", "engineering", "Design docs, RFCs and code talk."],
    ["platform-incidents", "platform", "incidents", "Live incident coordination. Keep it factual."],
    ["design-general", "design", "general", "Design guild announcements."],
    ["design-research", "design", "research", "User research findings and synthesis."],
    ["design-crit", "design", "critique", "Work-in-progress critiques — be kind, be specific."],
  ];
  for (const [key, teamKey, chName, desc] of channelDefs) {
    channelId[key] = await upsert(Channel as never, `channel:${key}`, {
      teamId: teamId[teamKey], name: chName, description: desc, type: "standard",
      createdBy: userId.maya, createdAt: ago(50),
    });
  }
  counts.channels = await Channel.countDocuments({ seedKey: /^channel:/ });

  // Posts (roots + replies)
  async function post(key: string, channelKey: string, teamKey: string, authorKey: string, body: string, daysAgo: number, opts: { parentKey?: string; pinned?: boolean; reactions?: [string, string][] } = {}) {
    const reactions = (opts.reactions ?? []).map(([emoji, uk]) => ({ emoji, userId: userId[uk] }));
    const id = await upsert(Post as never, `post:${key}`, {
      channelId: channelId[channelKey], teamId: teamId[teamKey], authorId: userId[authorKey], body,
      parentId: opts.parentKey ? postIds[opts.parentKey] : null, mentions: [], reactions,
      replyCount: 0, pinned: opts.pinned ?? false, createdAt: ago(daysAgo, daysAgo % 7), updatedAt: ago(daysAgo, daysAgo % 7),
    });
    postIds[key] = id;
    return id;
  }
  const postIds: Record<string, string> = {};
  await post("welcome", "platform-general", "platform", "maya", "Welcome to the Platform Engineering team! 👋 Introduce yourself here — what you work on, where you are based, and one fun fact. @Liam kicked us off last week with a very serious hot-take about tabs vs spaces.", 12, { pinned: true, reactions: [["👋", "liam"], ["🎉", "sofia"], ["👍", "noah"]] });
  await post("welcome-reply-liam", "platform-general", "platform", "liam", "Liam here — backend queues and realtime plumbing. Fun fact: I once debugged a production outage caused by a leap second. Tabs, obviously.", 12, { parentKey: "welcome" });
  await post("welcome-reply-priya", "platform-general", "platform", "priya", "Priya from Design Guild, crashing the party to say hello. I lead design systems — ping me for tokens, components, or strong opinions about spacing.", 11, { parentKey: "welcome" });
  await post("rfc-search", "platform-eng", "platform", "liam", "RFC: moving search to cursor pagination everywhere. Proposal: opaque base64 cursors {createdAt,_id}, limit clamped server-side to 100, escapeRegex on every user query. Trade-off is slightly more complex clients, but no deep-offset collapse at 10x data. Thoughts?", 6, { pinned: true, reactions: [["👀", "maya"], ["👍", "ethan"], ["💡", "sofia"]] });
  await post("rfc-search-reply", "platform-eng", "platform", "ethan", "Strong +1. We already saw offset pagination fall over on the activity feed at ~2M rows in staging. Cursor it is.", 6, { parentKey: "rfc-search" });
  await post("rfc-search-reply2", "platform-eng", "platform", "maya", "Approved to proceed. @Liam please link the design doc in the engineering channel tab when ready.", 5, { parentKey: "rfc-search" });
  await post("release-214", "platform-eng", "platform", "noah", "Release 2.14 is live 🚀 Highlights: optimistic message sending, presence dots on every avatar, and the new approvals workflow. Rollback plan is one click if metrics dip.", 3, { reactions: [["🚀", "maya"], ["🎉", "ava"], ["❤️", "mia"]] });
  await post("incident-note", "platform-incidents", "platform", "henry", "Postmortem summary for Tuesday's search latency spike: a missing compound index on (workspaceId, createdAt). Fixed, verified with explain(), p95 back under 50ms. Full doc in Files.", 2, { reactions: [["🙏", "maya"], ["👍", "liam"]] });
  await post("design-general-hello", "design-general", "design", "priya", "Design Guild weekly crit is moving to Thursdays 10:00. Bring one work-in-progress piece — rough is welcome, finished is suspicious. 🎨", 4, { pinned: true });
  await post("research-synth", "design-research", "design", "amelia", "Synthesis from 12 participant interviews: people trust channels they can skim. Threaded replies + pinned posts scored highest for 'I can catch up in 2 minutes'. Full notes attached in Files.", 5, { reactions: [["💡", "priya"], ["👍", "sofia"]] });
  await post("crit-onboarding", "design-crit", "design", "isabella", "Critique request: new onboarding empty state. Goal is one clear CTA without the confetti cannon. Two variants in the tab above — A is calm, B is playful. Which earns trust faster?", 1, { reactions: [["👀", "amelia"], ["❤️", "charlotte"]] });
  await post("crit-reply", "design-crit", "design", "charlotte", "Variant A, no contest. Playful is great after first value, not before. Also the headline could promise the outcome ('Your team's first channel') instead of describing the feature.", 1, { parentKey: "crit-onboarding" });
  await post("support-kudos", "design-general", "design", "mia", "Shout-out to @Daniel for closing 40 tickets this week and keeping CSAT at 98%. The praise wall exists for moments like this 🏆", 2, { reactions: [["🏆", "priya"], ["🙌", "sofia"]] });
  // Fix reply counts (denormalized counters)
  const replyCounts: Record<string, number> = { welcome: 2, "rfc-search": 2, "crit-onboarding": 1 };
  for (const [k, n] of Object.entries(replyCounts)) await Post.updateOne({ seedKey: `post:${k}` }, { $set: { replyCount: n } });
  counts.posts = await Post.countDocuments({ seedKey: /^post:/ });

  // Saved post for maya
  await upsert(SavedPost as never, "saved:maya:rfc", { userId: userId.maya, postId: postIds["rfc-search"], createdAt: ago(5) });
  counts.savedPosts = await SavedPost.countDocuments({ seedKey: /^saved:/ });

  // Chats: DM maya-liam, DM maya-priya, group platform leads
  const chatId: Record<string, string> = {};
  chatId.dmMayaLiam = await upsert(Chat as never, "chat:dm-maya-liam", { kind: "dm", name: "", createdBy: userId.maya, lastMessageAt: ago(0, 2), lastMessagePreview: "Cursor pagination it is — doc by Friday?", createdAt: ago(20) });
  chatId.dmMayaPriya = await upsert(Chat as never, "chat:dm-maya-priya", { kind: "dm", name: "", createdBy: userId.maya, lastMessageAt: ago(1, 3), lastMessagePreview: "The new empty state looks great", createdAt: ago(18) });
  chatId.groupLeads = await upsert(Chat as never, "chat:group-leads", { kind: "group", name: "Platform leads", createdBy: userId.maya, lastMessageAt: ago(0, 5), lastMessagePreview: "Budget review moved to Thursday", createdAt: ago(15) });
  const chatMembers: [string, string, string][] = [
    ["dm-maya-liam", "maya", "dmMayaLiam"], ["dm-maya-liam", "liam", "dmMayaLiam"],
    ["dm-maya-priya", "maya", "dmMayaPriya"], ["dm-maya-priya", "priya", "dmMayaPriya"],
    ["group-leads", "maya", "groupLeads"], ["group-leads", "liam", "groupLeads"], ["group-leads", "ethan", "groupLeads"], ["group-leads", "sofia", "groupLeads"],
  ];
  for (const [key, uk, ck] of chatMembers) {
    await upsert(ChatMember as never, `chatmember:${key}:${uk}`, { chatId: chatId[ck], userId: userId[uk], lastReadAt: uk === "maya" ? ago(0, 1) : ago(2), createdAt: ago(15) });
  }
  counts.chatMembers = await ChatMember.countDocuments({ seedKey: /^chatmember:/ });

  async function message(key: string, chatKey: string, authorKey: string, body: string, hoursAgo: number, reactions: [string, string][] = []) {
    return upsert(Message as never, `message:${key}`, {
      chatId: chatId[chatKey], authorId: userId[authorKey], body, replyToId: null, mentions: [],
      reactions: reactions.map(([emoji, uk]) => ({ emoji, userId: userId[uk] })),
      createdAt: ago(0, hoursAgo), updatedAt: ago(0, hoursAgo),
    });
  }
  await message("dm1", "dmMayaLiam", "maya", "Morning! Did the cursor pagination RFC land in #engineering?", 26);
  await message("dm2", "dmMayaLiam", "liam", "Just posted it. TL;DR: opaque cursors, server-clamped limits, escapeRegex everywhere.", 25, [["👍", "maya"]]);
  await message("dm3", "dmMayaLiam", "maya", "Cursor pagination it is — doc by Friday?", 2);
  await message("dm4", "dmMayaPriya", "priya", "Sent you the onboarding variants — A is calm, B is playful.", 30);
  await message("dm5", "dmMayaPriya", "maya", "The new empty state looks great", 27, [["❤️", "priya"]]);
  await message("g1", "groupLeads", "ethan", "Infra spend is 8% under forecast this quarter. Details in the budget doc.", 50);
  await message("g2", "groupLeads", "sofia", "Budget review moved to Thursday — calendar updated.", 5);
  counts.messages = await Message.countDocuments({ seedKey: /^message:/ });
  counts.chats = await Chat.countDocuments({ seedKey: /^chat:/ });

  // Meetings
  async function meeting(key: string, title: string, organizerKey: string, attendeeKeys: string[], startsAt: Date, endsAt: Date, opts: { teamKey?: string; channelKey?: string; notes?: string; actionItems?: { text: string; ownerKey: string; done: boolean }[]; presentKeys?: string[]; status?: string; description?: string } = {}) {
    const attendees = attendeeKeys.map(uk => ({
      userId: userId[uk], rsvp: uk === organizerKey ? "accepted" : "accepted",
      present: (opts.presentKeys ?? []).includes(uk), joinedAt: (opts.presentKeys ?? []).includes(uk) ? startsAt : null,
    }));
    return upsert(Meeting as never, `meeting:${key}`, {
      title, description: opts.description ?? "", organizerId: userId[organizerKey],
      teamId: opts.teamKey ? teamId[opts.teamKey] : null, channelId: opts.channelKey ? channelId[opts.channelKey] : null,
      startsAt, endsAt, attendees, notes: opts.notes ?? "",
      actionItems: (opts.actionItems ?? []).map(ai => ({ text: ai.text, ownerId: userId[ai.ownerKey], done: ai.done })),
      status: opts.status ?? "scheduled", createdAt: ago(3),
    });
  }
  await meeting("weekly-sync", "Platform weekly sync", "maya", ["maya", "liam", "noah", "ethan", "sofia"], inDays(1, 2), inDays(1, 3), {
    teamKey: "platform", channelKey: "platform-eng", description: "Roadmap check-in and release readiness.",
    notes: "Decided: cursor pagination everywhere. Release 2.14 metrics look healthy.",
    actionItems: [
      { text: "Publish cursor pagination design doc", ownerKey: "liam", done: false },
      { text: "Add compound index to activity feed", ownerKey: "ethan", done: true },
      { text: "Draft release notes for 2.15", ownerKey: "sofia", done: false },
    ],
  });
  await meeting("design-crit", "Design critique — onboarding", "priya", ["priya", "amelia", "isabella", "charlotte", "noah"], inDays(2, 1), inDays(2, 2), {
    teamKey: "design", channelKey: "design-crit", description: "Critique onboarding empty-state variants A and B.",
  });
  await meeting("retro", "Sprint retrospective", "maya", ["maya", "liam", "ava", "henry", "benjamin"], ago(1, 4), ago(1, 3), {
    teamKey: "platform", status: "ended",
    notes: "What went well: incident comms. To improve: earlier QA involvement on search changes.",
    actionItems: [{ text: "Write up search latency postmortem", ownerKey: "henry", done: true }],
  });
  await meeting("live-standup", "Platform standup (live demo)", "liam", ["liam", "maya", "noah", "ethan"], ago(0, 1), ago(0, 0), {
    teamKey: "platform", channelKey: "platform-eng", status: "live", presentKeys: ["liam", "maya"],
    description: "Simulated live meeting — join to see presence update.",
  });
  counts.meetings = await Meeting.countDocuments({ seedKey: /^meeting:/ });

  // Files
  async function file(key: string, name: string, sizeKb: number, mime: string, channelKey: string, teamKey: string, byKey: string, daysAgo: number) {
    return upsert(FileRec as never, `file:${key}`, {
      name, sizeBytes: sizeKb * 1024, mimeType: mime, channelId: channelId[channelKey], teamId: teamId[teamKey],
      uploadedBy: userId[byKey], simulatedUrl: `simulated://files/${name}`, createdAt: ago(daysAgo),
    });
  }
  await file("roadmap", "platform-roadmap-2026.pdf", 1840, "application/pdf", "platform-eng", "platform", "sofia", 6);
  await file("postmortem", "search-latency-postmortem.md", 96, "text/plain", "platform-incidents", "platform", "henry", 2);
  await file("research", "onboarding-interviews-synthesis.pdf", 3200, "application/pdf", "design-research", "design", "amelia", 5);
  await file("tokens", "design-tokens-v3.json", 48, "application/json", "design-general", "design", "priya", 4);
  await file("budget", "q3-infra-budget.xlsx", 512, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "platform-general", "platform", "ethan", 3);
  counts.files = await FileRec.countDocuments({ seedKey: /^file:/ });

  // Channel tabs
  await upsert(ChannelTab as never, "tab:eng-rfc", { channelId: channelId["platform-eng"], name: "RFC index", kind: "doc", url: "https://example.test/rfcs", createdBy: userId.liam, createdAt: ago(6) });
  await upsert(ChannelTab as never, "tab:eng-roadmap", { channelId: channelId["platform-eng"], name: "Roadmap", kind: "website", url: "https://example.test/roadmap", createdBy: userId.sofia, createdAt: ago(6) });
  await upsert(ChannelTab as never, "tab:crit-variants", { channelId: channelId["design-crit"], name: "Onboarding variants", kind: "doc", url: "https://example.test/variants", createdBy: userId.isabella, createdAt: ago(1) });
  counts.channelTabs = await ChannelTab.countDocuments({ seedKey: /^tab:/ });

  // Praise
  await upsert(Praise as never, "praise:daniel", { fromId: userId.mia, toId: userId.daniel, teamId: teamId.design, badge: "🏆", note: "40 tickets closed, CSAT 98% — thank you!", createdAt: ago(2) });
  await upsert(Praise as never, "praise:liam", { fromId: userId.maya, toId: userId.liam, teamId: teamId.platform, badge: "💡", note: "The cursor pagination RFC is excellent.", createdAt: ago(5) });
  await upsert(Praise as never, "praise:amelia", { fromId: userId.priya, toId: userId.amelia, teamId: teamId.design, badge: "⭐", note: "Synthesis that actually changed the roadmap.", createdAt: ago(4) });
  counts.praise = await Praise.countDocuments({ seedKey: /^praise:/ });

  // Shifts (support roster in Design Guild team for demo visibility)
  async function shift(key: string, userKey: string | null, startsAt: Date, endsAt: Date, role: string, notes = "") {
    return upsert(Shift as never, `shift:${key}`, {
      teamId: teamId.design, userId: userKey ? userId[userKey] : null, day: startsAt.toISOString().slice(0, 10),
      startsAt, endsAt, role, notes, createdBy: userId.mia, createdAt: ago(2),
    });
  }
  await shift("mon-am", "daniel", inDays(1, -2), inDays(1, 6), "Support", "Morning queue");
  await shift("mon-pm", "mia", inDays(1, 6), inDays(1, 14), "Support lead", "Escalations");
  await shift("tue-am", null, inDays(2, -2), inDays(2, 6), "Support", "Open — claim me");
  await shift("tue-pm", "daniel", inDays(2, 6), inDays(2, 14), "Support", "Follow-ups");
  counts.shifts = await Shift.countDocuments({ seedKey: /^shift:/ });

  // Approvals
  await upsert(Approval as never, "approval:leave-maya", {
    teamId: teamId.platform, requesterId: userId.liam, kind: "leave", title: "Annual leave — Dec 24 to Jan 2",
    details: "Family trip. Handover doc ready; Ethan covers on-call.", status: "pending", createdAt: ago(1),
  });
  await upsert(Approval as never, "approval:budget-ethan", {
    teamId: teamId.platform, requesterId: userId.ethan, kind: "budget", title: "Staging cluster uplift (+2 nodes)",
    details: "Search load tests need headroom. ~$480/mo.", status: "approved", decidedBy: userId.maya,
    decisionNote: "Approved — revisit after Q3.", decidedAt: ago(2), createdAt: ago(4),
  });
  await upsert(Approval as never, "approval:access-ava", {
    teamId: teamId.design, requesterId: userId.daniel, kind: "access", title: "Access to research repository",
    details: "Need read access for support QA tagging.", status: "pending", createdAt: ago(0, 8),
  });
  counts.approvals = await Approval.countDocuments({ seedKey: /^approval:/ });

  // Activity for maya (demo account inbox)
  const acts: [string, string, string, string][] = [
    ["mention-rfc", "mention", "You were mentioned in #engineering", "Approved to proceed. @Liam please link the design doc…"],
    ["praise-liam", "praise", "You received praise 💡", "The cursor pagination RFC is excellent."],
    ["meeting-invite", "meeting_invite", "Meeting invite: Platform weekly sync", "Roadmap check-in and release readiness."],
    ["approval-budget", "approval_decided", "Approval approved: Staging cluster uplift (+2 nodes)", "Approved — revisit after Q3."],
  ];
  for (const [key, type, title, body] of acts) {
    await upsert(Activity as never, `activity:maya:${key}`, {
      userId: userId.maya, type, title, body, actorId: userId.liam, teamId: teamId.platform,
      channelId: channelId["platform-eng"], read: false, createdAt: ago(1),
    });
  }
  counts.activity = await Activity.countDocuments({ seedKey: /^activity:/ });

  console.log("Teamspace seed complete — database:", name);
  for (const [k, v] of Object.entries(counts)) console.log(`  ${k}: ${v}`);
  console.log(`Demo accounts (password ${PASSWORD}):`);
  console.log("  maya@northwind.example.test  (owner, Platform Engineering)");
  console.log("  priya@northwind.example.test (owner, Design Guild)");
  console.log("  liam@northwind.example.test  (member)");
  await mongoose.disconnect();
}

main().catch(async err => { console.error(err); await mongoose.disconnect().catch(() => undefined); process.exit(1); });
