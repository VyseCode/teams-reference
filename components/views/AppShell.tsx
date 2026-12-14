"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiGet, apiPatch, apiPost, qs } from "@/lib/api-client";
import { useLiveQuery } from "@/lib/hooks";
import type { PublicUser } from "@/lib/domain/types";
import { Avatar, Badge, Divider, IconButton, Kbd, Menu, MenuItem, Modal, Pill, Skeleton, Toasts, type ToastItem } from "@/components/ui/primitives";
import { IconActivity, IconBell, IconCalendar, IconChat, IconChevronDown, IconChevronRight, IconClipboard, IconFiles, IconFocus, IconHash, IconHelp, IconLock, IconLogo, IconPhone, IconPlus, IconSearch, IconShift, IconTeams, IconUsers, IconX } from "@/components/icons";
import { ChatView } from "./ChatView";
import { TeamsView } from "./TeamsView";
import { CalendarView } from "./CalendarView";
import { CallsView } from "./CallsView";
import { FilesView } from "./FilesView";
import { ActivityView } from "./ActivityView";
import { SearchView } from "./SearchView";
import { SettingsView } from "./SettingsView";
import { ApprovalsView } from "./ApprovalsView";
import { ShiftsView } from "./ShiftsView";
import { IconGear } from "@/components/icons";

export type Section = "activity" | "chat" | "teams" | "calendar" | "calls" | "files" | "approvals" | "shifts" | "settings";
export interface NavTarget { section: Section; chatId?: string; channelId?: string; teamId?: string; meetingId?: string; }
export interface ShellCtx {
  me: PublicUser;
  toast: (kind: ToastItem["kind"], message: string) => void;
  navigate: (t: NavTarget) => void;
  refreshMe: () => void;
  setPresence: (p: PublicUser["presence"], preset?: "focus" | "available") => Promise<void>;
  openDm: (userId: string) => Promise<void>;
  startCall: (userId: string) => Promise<void>;
}

const PRESENCE_LABELS: Record<string, string> = { available: "Available", busy: "Busy", dnd: "Do not disturb", away: "Away", offline: "Appear offline" };

export function AppShell({ user, onUserChange, onLogout }: { user: PublicUser; onUserChange: (u: PublicUser) => void; onLogout: () => void }) {
  const [me, setMe] = useState(user);
  const [section, setSection] = useState<Section>("chat");
  const [nav, setNav] = useState<NavTarget>({ section: "chat" });
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [searchQ, setSearchQ] = useState("");
  const [submittedQ, setSubmittedQ] = useState("");
  const [showHelp, setShowHelp] = useState(false);
  const [showBanner, setShowBanner] = useState(true);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [mobilePane, setMobilePane] = useState(false);
  const toastId = useRef(0);
  const avatarRef = useRef<HTMLDivElement>(null);

  const toast = useCallback((kind: ToastItem["kind"], message: string) => {
    const id = ++toastId.current;
    setToasts(prev => [...prev.slice(-3), { id, kind, message }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4500);
  }, []);

  const activityQ = useLiveQuery(() => apiGet<{ items: unknown[]; unread: number }>("/api/activity?limit=1"), [], 20000);
  const unread = (activityQ.data?.unread as number | undefined) ?? 0;

  const navigate = useCallback((t: NavTarget) => {
    setNav(t); setSection(t.section); setMobilePane(true);
    setSubmittedQ("");
  }, []);

  const setPresence = useCallback(async (p: PublicUser["presence"], preset?: "focus" | "available") => {
    try {
      const updated = await apiPatch<PublicUser>("/api/users/me/presence", preset ? { preset } : { presence: p });
      setMe(updated); onUserChange(updated);
      toast("success", preset === "focus" ? "Focus mode on — presence set to Do not disturb" : `Presence set to ${PRESENCE_LABELS[p]}`);
    } catch (e) { toast("error", e instanceof Error ? e.message : "Could not update presence"); }
  }, [onUserChange, toast]);

  const refreshMe = useCallback(async () => {
    try { const r = await apiGet<{ user: PublicUser | null }>("/api/auth/me"); if (r.user) { setMe(r.user); onUserChange(r.user); } } catch { /* keep */ }
  }, [onUserChange]);

  async function logout() {
    try { await apiPost("/api/auth/logout"); } catch { /* ignore */ }
    onLogout();
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      const typing = target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT";
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); document.getElementById("global-search")?.focus(); }
      if (e.key === "Escape") { setAvatarOpen(false); setShowHelp(false); }
      if (!typing && e.key === "?") setShowHelp(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (avatarRef.current && !avatarRef.current.contains(e.target as Node)) setAvatarOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const openDm = useCallback(async (userId: string) => {
    try {
      const chat = await apiPost<{ id: string }>("/api/chats", { userId });
      navigate({ section: "chat", chatId: chat.id });
    } catch (e) { toast("error", e instanceof Error ? e.message : "Could not open chat"); }
  }, [navigate, toast]);

  const startCall = useCallback(async (userId: string) => {
    try {
      const start = new Date(Date.now() + 60_000).toISOString();
      const end = new Date(Date.now() + 30 * 60_000).toISOString();
      const meeting = await apiPost<{ id: string }>("/api/meetings", { title: "Call (simulated)", startsAt: start, endsAt: end, attendeeIds: [userId] });
      await apiPost(`/api/meetings/${meeting.id}/join`);
      navigate({ section: "calls", meetingId: meeting.id });
      toast("success", "Call started (simulated presence — no audio or video)");
    } catch (e) { toast("error", e instanceof Error ? e.message : "Could not start call"); }
  }, [navigate, toast]);

  const ctx: ShellCtx = useMemo(() => ({ me, toast, navigate, refreshMe, setPresence, openDm, startCall }), [me, toast, navigate, refreshMe, setPresence, openDm, startCall]);

  const railItems: { id: Section; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: "activity", label: "Activity", icon: <IconActivity size={22} />, badge: unread },
    { id: "chat", label: "Chat", icon: <IconChat size={22} /> },
    { id: "teams", label: "Teams", icon: <IconTeams size={22} /> },
    { id: "calendar", label: "Calendar", icon: <IconCalendar size={22} /> },
    { id: "calls", label: "Calls", icon: <IconPhone size={22} /> },
    { id: "files", label: "Files", icon: <IconFiles size={22} /> },
    { id: "approvals", label: "Approvals", icon: <IconClipboard size={22} /> },
    { id: "shifts", label: "Shifts", icon: <IconShift size={22} /> },
  ];

  return (
    <div className="flex h-screen flex-col bg-bg-app">
      {/* Top bar */}
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border-subtle bg-bg-panel px-3">
        <div className="flex items-center gap-2">
          <IconLogo size={28} />
          <span className="hidden text-[15px] font-bold text-text-primary sm:block">Teamspace</span>
        </div>
        <form className="mx-auto w-full max-w-xl flex-1 px-2" onSubmit={e => { e.preventDefault(); if (searchQ.trim().length >= 2) { setSubmittedQ(searchQ.trim()); setSection("teams"); setNav({ section: "teams" }); setMobilePane(true); } }}>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"><IconSearch size={16} /></span>
            <input id="global-search" value={searchQ} onChange={e => setSearchQ(e.target.value)} placeholder="Search people, teams, channels, messages, files…"
              className="h-9 w-full rounded-md border border-transparent bg-bg-input pl-9 pr-14 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:bg-bg-panel" aria-label="Global search" />
            <span className="absolute right-2.5 top-1/2 hidden -translate-y-1/2 items-center gap-1 md:flex"><Kbd>Ctrl</Kbd><Kbd>K</Kbd></span>
          </div>
        </form>
        <div className="flex items-center gap-1">
          <IconButton label="Activity" onClick={() => navigate({ section: "activity" })}><span className="relative"><IconBell size={20} />{unread > 0 ? <span className="absolute -right-1.5 -top-1.5"><Badge count={unread} /></span> : null}</span></IconButton>
          <IconButton label="Help and shortcuts" onClick={() => setShowHelp(true)}><IconHelp size={20} /></IconButton>
          <div className="relative" ref={avatarRef}>
            <button type="button" aria-haspopup="menu" aria-expanded={avatarOpen} aria-label={`Account menu for ${me.name}`}
              onClick={() => setAvatarOpen(v => !v)} className="rounded-full transition-transform active:scale-95">
              <Avatar name={me.name} id={me.id} size={32} presence={me.presence} />
            </button>
            {avatarOpen ? (
              <Menu open align="right" className="w-72">
                <div className="flex items-center gap-3 px-3 py-2.5">
                  <Avatar name={me.name} id={me.id} size={40} presence={me.presence} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-text-primary">{me.name}</p>
                    <p className="truncate text-xs text-text-secondary">{me.email}</p>
                    <p className="truncate text-xs text-text-muted">{me.statusMessage || PRESENCE_LABELS[me.presence]}</p>
                  </div>
                </div>
                <Divider className="mx-2" />
                <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-text-muted">Set status</p>
                {(Object.keys(PRESENCE_LABELS) as PublicUser["presence"][]).map(p => (
                  <MenuItem key={p} onClick={() => { void setPresence(p); setAvatarOpen(false); }}>
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: `var(--presence-${p === "dnd" ? "dnd" : p})` }} />
                    {PRESENCE_LABELS[p]}
                    {me.presence === p && !me.focusPreset ? <span className="ml-auto text-accent">●</span> : null}
                  </MenuItem>
                ))}
                <MenuItem onClick={() => { void setPresence("dnd", "focus"); setAvatarOpen(false); }}>
                  <IconFocus size={16} /> Focus time
                  {me.focusPreset ? <span className="ml-auto text-accent">●</span> : null}
                </MenuItem>
                <Divider className="mx-2" />
                <MenuItem onClick={() => { setAvatarOpen(false); navigate({ section: "settings" }); }}><IconGear size={16} /> Settings and profile</MenuItem>
                <MenuItem onClick={() => { void logout(); }}><span className="text-danger">Sign out</span></MenuItem>
              </Menu>
            ) : null}
          </div>
        </div>
      </header>

      {showBanner ? (
        <div className="flex shrink-0 items-center gap-2 border-b border-border-subtle bg-accent-soft px-4 py-1.5 text-[13px] text-text-primary" role="note">
          <Pill tone="accent">Demo mode</Pill>
          <span className="flex-1">Calls, meetings and files are simulated presence/metadata — no audio, video or file bytes are transmitted.</span>
          <IconButton label="Dismiss demo banner" onClick={() => setShowBanner(false)}><IconX size={15} /></IconButton>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        {/* App rail */}
        <nav aria-label="Primary" className="hidden w-[68px] shrink-0 flex-col items-stretch gap-1 border-r border-border-subtle bg-bg-rail px-1.5 py-2 sm:flex">
          {railItems.map(item => {
            const active = section === item.id;
            return (
              <button key={item.id} type="button" aria-current={active ? "page" : undefined} onClick={() => navigate({ section: item.id })}
                className={`group relative flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium transition-colors ${active ? "text-accent" : "text-text-secondary hover:bg-bg-hover hover:text-text-primary"}`}>
                <span className={`absolute left-0 top-1/2 w-1 -translate-y-1/2 rounded-full bg-accent transition-all ${active ? "h-6 opacity-100" : "h-0 opacity-0 group-hover:h-4 group-hover:opacity-60"}`} />
                <span className="relative">{item.icon}{item.badge ? <span className="absolute -right-2.5 -top-1.5"><Badge count={item.badge} /></span> : null}</span>
                {item.label}
              </button>
            );
          })}
          <div className="mt-auto">
            <button type="button" aria-current={section === "settings" ? "page" : undefined} onClick={() => navigate({ section: "settings" })}
              className={`flex w-full flex-col items-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium transition-colors ${section === "settings" ? "text-accent" : "text-text-secondary hover:bg-bg-hover hover:text-text-primary"}`}>
              <IconGear size={22} />Settings
            </button>
          </div>
        </nav>

        {/* Main content */}
        <main className="flex min-w-0 flex-1">
          {submittedQ ? (
            <SearchView ctx={ctx} query={submittedQ} onClose={() => setSubmittedQ("")} />
          ) : section === "chat" ? <ChatView ctx={ctx} nav={nav} mobilePane={mobilePane} setMobilePane={setMobilePane} />
          : section === "teams" ? <TeamsView ctx={ctx} nav={nav} mobilePane={mobilePane} setMobilePane={setMobilePane} />
          : section === "calendar" ? <CalendarView ctx={ctx} />
          : section === "calls" ? <CallsView ctx={ctx} nav={nav} />
          : section === "files" ? <FilesView ctx={ctx} nav={nav} />
          : section === "activity" ? <ActivityView ctx={ctx} />
          : section === "approvals" ? <ApprovalsView ctx={ctx} />
          : section === "shifts" ? <ShiftsView ctx={ctx} />
          : <SettingsView ctx={ctx} />}
        </main>
      </div>

      {/* Mobile bottom bar */}
      <nav aria-label="Primary mobile" className="flex shrink-0 items-stretch justify-around border-t border-border-subtle bg-bg-panel px-1 py-1 sm:hidden">
        {railItems.slice(0, 5).map(item => (
          <button key={item.id} type="button" aria-current={section === item.id ? "page" : undefined} onClick={() => navigate({ section: item.id })}
            className={`relative flex flex-1 flex-col items-center gap-0.5 rounded-md py-1.5 text-[10px] font-medium ${section === item.id ? "text-accent" : "text-text-secondary"}`}>
            <span className="relative">{item.icon}{item.badge ? <span className="absolute -right-2.5 -top-1"><Badge count={item.badge} /></span> : null}</span>
            {item.label}
          </button>
        ))}
      </nav>

      <Modal open={showHelp} onClose={() => setShowHelp(false)} title="Help & keyboard shortcuts">
        <div className="flex flex-col gap-3 text-sm text-text-secondary">
          <p>Teamspace is a fictional reference clone inspired by modern team collaboration apps. All people, teams and content are invented; calls and files are simulated.</p>
          <div className="flex flex-col gap-2">
            <p className="flex items-center justify-between">Focus global search <span><Kbd>Ctrl</Kbd> + <Kbd>K</Kbd></span></p>
            <p className="flex items-center justify-between">Open this help <Kbd>?</Kbd></p>
            <p className="flex items-center justify-between">Close menus & dialogs <Kbd>Esc</Kbd></p>
            <p className="flex items-center justify-between">Send message <Kbd>Enter</Kbd></p>
            <p className="flex items-center justify-between">New line in composer <Kbd>Shift</Kbd> + <Kbd>Enter</Kbd></p>
          </div>
          <Divider />
          <p className="text-xs text-text-muted">Tip: type <span className="font-semibold text-text-primary">@Firstname</span> in a post or message to mention a teammate — they will see it in Activity.</p>
        </div>
      </Modal>

      <Toasts items={toasts} dismiss={id => setToasts(prev => prev.filter(t => t.id !== id))} />
    </div>
  );
}

export function PaneHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 border-b border-border-subtle px-4 py-3">
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-base font-semibold text-text-primary">{title}</h1>
        {subtitle ? <p className="truncate text-xs text-text-secondary">{subtitle}</p> : null}
      </div>
      {actions}
    </div>
  );
}
export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-2 p-4" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="h-9 w-9 rounded-full" />
          <div className="flex flex-1 flex-col gap-1.5"><Skeleton className="h-3.5 w-2/3" /><Skeleton className="h-3 w-1/2" /></div>
        </div>
      ))}
    </div>
  );
}
export { IconPlus, IconHash, IconLock, IconChevronDown, IconChevronRight, IconUsers, qs };
