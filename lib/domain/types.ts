export type PresenceStatus = "available" | "busy" | "dnd" | "away" | "offline";

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  title: string;
  bio: string;
  presence: PresenceStatus;
  statusMessage: string;
  focusPreset: boolean;
  preferences: {
    emailNotifications: boolean;
    pushNotifications: boolean;
    soundOnMessage: boolean;
    compactView: boolean;
  };
  createdAt: string;
}

export function publicUser(doc: Record<string, unknown>): PublicUser {
  const prefs = (doc.preferences ?? {}) as Record<string, unknown>;
  return {
    id: String(doc._id ?? doc.id ?? ""),
    name: String(doc.name ?? ""),
    email: String(doc.email ?? ""),
    title: String(doc.title ?? ""),
    bio: String(doc.bio ?? ""),
    presence: (doc.presence as PresenceStatus) ?? "available",
    statusMessage: String(doc.statusMessage ?? ""),
    focusPreset: Boolean(doc.focusPreset ?? false),
    preferences: {
      emailNotifications: prefs.emailNotifications !== false,
      pushNotifications: prefs.pushNotifications !== false,
      soundOnMessage: Boolean(prefs.soundOnMessage ?? false),
      compactView: Boolean(prefs.compactView ?? false),
    },
    createdAt: doc.createdAt ? new Date(doc.createdAt as string).toISOString() : new Date(0).toISOString(),
  };
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function hueFor(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h % 360;
}

export interface ReactionGroup {
  emoji: string;
  count: number;
  mine: boolean;
  userIds: string[];
}

export function aggregateReactions(
  reactions: { emoji: string; userId: unknown }[] | undefined,
  meId: string,
): ReactionGroup[] {
  const map = new Map<string, ReactionGroup>();
  for (const r of reactions ?? []) {
    const uid = String(r.userId);
    const g = map.get(r.emoji) ?? { emoji: r.emoji, count: 0, mine: false, userIds: [] };
    g.count += 1;
    g.userIds.push(uid);
    if (uid === meId) g.mine = true;
    map.set(r.emoji, g);
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

export function safeIso(v: unknown, fallback = new Date(0).toISOString()): string {
  if (v === null || v === undefined) return fallback;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? fallback : d.toISOString();
}
