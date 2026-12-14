"use client";
import { useState } from "react";
import { apiGet, apiPost } from "@/lib/api-client";
import { useLiveQuery } from "@/lib/hooks";
import type { PublicUser } from "@/lib/domain/types";
import { Avatar, Button, EmptyState, ErrorState, Pill } from "@/components/ui/primitives";
import { IconActivity, IconAward, IconBell, IconBookmark, IconCalendar, IconChat, IconClipboard, IconHash } from "@/components/icons";
import type { ShellCtx } from "./AppShell";
import { ListSkeleton, PaneHeader } from "./AppShell";
import { formatTime } from "@/components/ui/primitives";

interface ActivityItem { id: string; type: string; title: string; body: string; actor: PublicUser | null; teamId: string | null; channelId: string | null; chatId: string | null; meetingId: string | null; read: boolean; createdAt: string; }
interface PostDTO { id: string; body: string; author: PublicUser | null; channelId: string; createdAt: string; }

function iconFor(type: string) {
  if (type === "mention") return <IconChat size={18} />;
  if (type === "praise") return <IconAward size={18} />;
  if (type === "meeting_invite") return <IconCalendar size={18} />;
  if (type.startsWith("approval")) return <IconClipboard size={18} />;
  return <IconBell size={18} />;
}

export function ActivityView({ ctx }: { ctx: ShellCtx }) {
  const [tab, setTab] = useState<"activity" | "saved">("activity");
  const actQ = useLiveQuery(() => apiGet<{ items: ActivityItem[]; unread: number }>("/api/activity?limit=50"), [], 15000);
  const savedQ = useLiveQuery(() => apiGet<PostDTO[]>("/api/posts/saved"), [tab], 30000);
  const items = actQ.data?.items ?? [];
  const unread = actQ.data?.unread ?? 0;

  async function markAll() {
    try { await apiPost("/api/activity/read-all"); actQ.refresh(); ctx.toast("success", "All caught up"); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not mark read"); }
  }
  function openItem(a: ActivityItem) {
    if (a.chatId) ctx.navigate({ section: "chat", chatId: a.chatId });
    else if (a.meetingId) ctx.navigate({ section: "calls", meetingId: a.meetingId });
    else if (a.channelId) ctx.navigate({ section: "teams", channelId: a.channelId, teamId: a.teamId ?? undefined });
    else if (a.type.startsWith("approval")) ctx.navigate({ section: "approvals", teamId: a.teamId ?? undefined });
    else ctx.navigate({ section: "activity" });
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-bg-panel">
      <PaneHeader title="Activity" subtitle={unread > 0 ? `${unread} unread` : "All caught up"} actions={
        <div className="flex gap-1.5">
          <Button size="sm" variant={tab === "activity" ? "primary" : "secondary"} onClick={() => setTab("activity")}>Feed</Button>
          <Button size="sm" variant={tab === "saved" ? "primary" : "secondary"} onClick={() => setTab("saved")}>Saved</Button>
          {tab === "activity" && unread > 0 ? <Button size="sm" variant="secondary" onClick={() => void markAll()}>Mark all read</Button> : null}
        </div>
      } />
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {tab === "saved" ? (
          savedQ.loading && !savedQ.data ? <ListSkeleton rows={4} /> : savedQ.error && !savedQ.data ? <ErrorState message={savedQ.error} onRetry={savedQ.refresh} />
          : (savedQ.data ?? []).length === 0 ? (
            <EmptyState icon={<IconBookmark size={44} />} title="Nothing saved yet" body="Bookmark a post from its hover menu and it will appear here." />
          ) : (
            <div className="mx-auto flex max-w-3xl flex-col gap-2">
              {(savedQ.data ?? []).map(p => (
                <button key={p.id} type="button" onClick={() => ctx.navigate({ section: "teams", channelId: p.channelId })}
                  className="flex items-start gap-3 rounded-lg border border-border-subtle px-4 py-3 text-left hover:bg-bg-hover">
                  <Avatar name={p.author?.name ?? "?"} id={p.author?.id} size={32} presence={p.author?.presence} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-text-primary">{p.author?.name ?? "Unknown"} <span className="font-normal text-text-muted">· {formatTime(p.createdAt)}</span></span>
                    <span className="block truncate text-sm text-text-secondary">{p.body}</span>
                  </span>
                  <IconBookmark size={16} className="mt-1 shrink-0 text-accent" />
                </button>
              ))}
            </div>
          )
        ) : actQ.loading && !actQ.data ? <ListSkeleton rows={6} /> : actQ.error && !actQ.data ? <ErrorState message={actQ.error} onRetry={actQ.refresh} />
        : items.length === 0 ? (
          <EmptyState icon={<IconActivity size={44} />} title="No activity yet" body="Mentions, meeting invites, praise and approval updates will land here." />
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-1.5">
            {items.map(a => (
              <button key={a.id} type="button" onClick={() => openItem(a)}
                className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-left transition-colors ${a.read ? "border-border-subtle bg-bg-panel hover:bg-bg-hover" : "border-accent/40 bg-accent-soft/50 hover:bg-accent-soft"}`}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bg-panel text-accent shadow-sm">{iconFor(a.type)}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className={`text-sm ${a.read ? "font-medium text-text-primary" : "font-bold text-text-primary"}`}>{a.title}</span>
                    {!a.read ? <Pill tone="accent">New</Pill> : null}
                  </span>
                  {a.body ? <span className="mt-0.5 block truncate text-[13px] text-text-secondary">{a.body}</span> : null}
                  <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-text-muted">
                    {a.actor ? <><Avatar name={a.actor.name} id={a.actor.id} size={16} /> {a.actor.name} ·</> : null}
                    {a.channelId ? <span className="inline-flex items-center gap-0.5"><IconHash size={11} /> channel</span> : null}
                    {formatTime(a.createdAt)}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
