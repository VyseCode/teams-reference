"use client";
import { useEffect, useState } from "react";
import { apiGet, qs } from "@/lib/api-client";
import type { PublicUser } from "@/lib/domain/types";
import { Avatar, Button, EmptyState, ErrorState, IconButton, Pill } from "@/components/ui/primitives";
import { IconChat, IconDoc, IconHash, IconSearch, IconTeams, IconUsers, IconVideo, IconX } from "@/components/icons";
import type { ShellCtx } from "./AppShell";
import { ListSkeleton, PaneHeader } from "./AppShell";
import { formatDateTime, formatSize } from "@/components/ui/primitives";

interface SearchResult {
  query: string;
  users: { id: string; name: string; email: string; title: string; presence: string }[];
  teams: { id: string; name: string; description: string; privacy: string }[];
  channels: { id: string; name: string; teamId: string }[];
  posts: { id: string; body: string; channelId: string; author: string | null; createdAt: string }[];
  messages: { id: string; body: string; chatId: string; author: string | null; createdAt: string }[];
  files: { id: string; name: string; channelId: string | null; teamId: string | null; sizeBytes: number }[];
  meetings: { id: string; title: string; startsAt: string }[];
}

export function SearchView({ ctx, query, onClose }: { ctx: ShellCtx; query: string; onClose: () => void }) {
  const [result, setResult] = useState<SearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      (async () => {
        setLoading(true); setError(null);
        try {
          const r = await apiGet<SearchResult>(`/api/search${qs({ q: query })}`);
          if (cancelled) return;
          setResult(r);
          try {
            const prev = JSON.parse(localStorage.getItem("teamspace-recent-searches") ?? "[]") as string[];
            const next = [query, ...prev.filter(x => x !== query)].slice(0, 5);
            localStorage.setItem("teamspace-recent-searches", JSON.stringify(next));
            setRecent(next);
          } catch { /* storage unavailable */ }
        } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : "Search failed"); }
        finally { if (!cancelled) setLoading(false); }
      })();
    }, 0);
    return () => { cancelled = true; clearTimeout(t); };
  }, [query]);

  const total = result ? result.users.length + result.teams.length + result.channels.length + result.posts.length + result.messages.length + result.files.length + result.meetings.length : 0;

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-bg-panel">
      <PaneHeader title={`Results for “${query}”`} subtitle={loading ? "Searching…" : `${total} result${total === 1 ? "" : "s"}`} actions={
        <IconButton label="Close search results" onClick={onClose}><IconX size={18} /></IconButton>
      } />
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {recent.length > 0 ? (
          <div className="mx-auto mb-4 flex max-w-3xl flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">Recent</span>
            {recent.map(r => <Pill key={r} tone="neutral">{r}</Pill>)}
          </div>
        ) : null}
        {loading ? <ListSkeleton rows={6} /> : error ? <ErrorState message={error} />
        : !result || total === 0 ? (
          <EmptyState icon={<IconSearch size={44} />} title="No matches" body={`Nothing matched “${query}” in people, teams, channels, posts, chats, files or meetings you can see.`} action={<Button size="sm" variant="secondary" onClick={onClose}>Back to workspace</Button>} />
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-6">
            {result.users.length > 0 ? (
              <section aria-label="People">
                <SectionTitle icon={<IconUsers size={15} />} label="People" />
                {result.users.map(u => (
                  <button key={u.id} type="button" onClick={() => ctx.navigate({ section: "chat" })} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-bg-hover">
                    <Avatar name={u.name} id={u.id} size={34} presence={u.presence} />
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-text-primary">{u.name}</span><span className="block truncate text-xs text-text-muted">{u.title || u.email}</span></span>
                    <Pill tone="neutral">{u.presence}</Pill>
                  </button>
                ))}
              </section>
            ) : null}
            {result.teams.length > 0 ? (
              <section aria-label="Teams">
                <SectionTitle icon={<IconTeams size={15} />} label="Teams" />
                {result.teams.map(t => (
                  <button key={t.id} type="button" onClick={() => ctx.navigate({ section: "teams", teamId: t.id })} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-bg-hover">
                    <span className="flex h-9 w-9 items-center justify-center rounded-md bg-accent text-sm font-bold text-white">{t.name.slice(0, 1)}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-text-primary">{t.name}</span><span className="block truncate text-xs text-text-muted">{t.description || t.privacy}</span></span>
                  </button>
                ))}
              </section>
            ) : null}
            {result.channels.length > 0 ? (
              <section aria-label="Channels">
                <SectionTitle icon={<IconHash size={15} />} label="Channels" />
                {result.channels.map(c => (
                  <button key={c.id} type="button" onClick={() => ctx.navigate({ section: "teams", channelId: c.id, teamId: c.teamId })} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-bg-hover">
                    <span className="text-text-secondary"><IconHash size={18} /></span>
                    <span className="text-sm font-medium text-text-primary">{c.name}</span>
                  </button>
                ))}
              </section>
            ) : null}
            {result.posts.length > 0 ? (
              <section aria-label="Posts">
                <SectionTitle icon={<IconChat size={15} />} label="Posts" />
                {result.posts.map(p => (
                  <button key={p.id} type="button" onClick={() => ctx.navigate({ section: "teams", channelId: p.channelId })} className="block w-full rounded-lg px-3 py-2 text-left hover:bg-bg-hover">
                    <span className="block truncate text-sm text-text-primary">{p.body}</span>
                    <span className="text-xs text-text-muted">{p.author ?? "Unknown"} · {formatDateTime(p.createdAt)}</span>
                  </button>
                ))}
              </section>
            ) : null}
            {result.messages.length > 0 ? (
              <section aria-label="Chat messages">
                <SectionTitle icon={<IconChat size={15} />} label="Chat messages" />
                {result.messages.map(m => (
                  <button key={m.id} type="button" onClick={() => ctx.navigate({ section: "chat", chatId: m.chatId })} className="block w-full rounded-lg px-3 py-2 text-left hover:bg-bg-hover">
                    <span className="block truncate text-sm text-text-primary">{m.body}</span>
                    <span className="text-xs text-text-muted">{m.author ?? "Unknown"} · {formatDateTime(m.createdAt)}</span>
                  </button>
                ))}
              </section>
            ) : null}
            {result.files.length > 0 ? (
              <section aria-label="Files">
                <SectionTitle icon={<IconDoc size={15} />} label="Files" />
                {result.files.map(f => (
                  <button key={f.id} type="button" onClick={() => ctx.navigate({ section: "files", channelId: f.channelId ?? undefined })} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-bg-hover">
                    <IconDoc size={18} className="text-accent" />
                    <span className="flex-1 truncate text-sm font-medium text-text-primary">{f.name}</span>
                    <span className="text-xs text-text-muted">{formatSize(f.sizeBytes)}</span>
                  </button>
                ))}
              </section>
            ) : null}
            {result.meetings.length > 0 ? (
              <section aria-label="Meetings">
                <SectionTitle icon={<IconVideo size={15} />} label="Meetings" />
                {result.meetings.map(m => (
                  <button key={m.id} type="button" onClick={() => ctx.navigate({ section: "calls", meetingId: m.id })} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-bg-hover">
                    <IconVideo size={18} className="text-accent" />
                    <span className="flex-1 truncate text-sm font-medium text-text-primary">{m.title}</span>
                    <span className="text-xs text-text-muted">{formatDateTime(m.startsAt)}</span>
                  </button>
                ))}
              </section>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

function SectionTitle({ icon, label }: { icon: React.ReactNode; label: string }) {
  return <h2 className="mb-1 flex items-center gap-1.5 px-3 text-[11px] font-bold uppercase tracking-wide text-text-muted">{icon} {label}</h2>;
}
export type { PublicUser as _SearchPublicUser };
