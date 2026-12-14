"use client";
import { useEffect, useRef, useState } from "react";
import { apiDelete, apiGet, apiPatch, apiPost, qs } from "@/lib/api-client";
import { useLiveQuery } from "@/lib/hooks";
import type { PublicUser } from "@/lib/domain/types";
import { Avatar, Button, Divider, EmojiPicker, EmptyState, ErrorState, Field, IconButton, Input, Menu, MenuItem, Modal, Pill, Select, Textarea } from "@/components/ui/primitives";
import { IconAward, IconBookmark, IconChevronDown, IconChevronLeft, IconChevronRight, IconDotsH, IconEdit, IconHash, IconLink, IconLock, IconPin, IconPlus, IconReply, IconSend, IconSmile, IconTeams, IconTrash, IconUsers, IconX } from "@/components/icons";
import type { NavTarget, ShellCtx } from "./AppShell";
import { ListSkeleton, PaneHeader } from "./AppShell";
import { formatTime } from "@/components/ui/primitives";

interface TeamDTO { id: string; name: string; description: string; privacy: string; ownerId: string; color: string; memberCount: number; myRole: string; createdAt: string; }
interface ChannelDTO { id: string; teamId: string; name: string; description: string; type: string; createdBy: string; createdAt: string; }
interface PostDTO { id: string; channelId: string; teamId: string; author: PublicUser | null; body: string; parentId: string | null; mentions: string[]; reactions: { emoji: string; count: number; mine: boolean }[]; replyCount: number; pinned: boolean; savedByMe: boolean; createdAt: string; updatedAt: string; }
interface TabDTO { id: string; channelId: string; name: string; kind: string; url: string; createdBy: string; createdAt: string; }
interface MemberRow { user: PublicUser | null; role: string; joinedAt: string; }

const EMOJIS = ["👍", "❤️", "😂", "🎉", "👀", "🙏"];
const PRAISE_BADGES = ["🏆", "⭐", "🙌", "💡", "🚀", "❤️"];

export function TeamsView({ ctx, nav, mobilePane, setMobilePane }: { ctx: ShellCtx; nav: NavTarget; mobilePane: boolean; setMobilePane: (v: boolean) => void }) {
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [showChannelModal, setShowChannelModal] = useState(false);
  const [channelTeamId, setChannelTeamId] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [teamMenuFor, setTeamMenuFor] = useState<string | null>(null);
  const [editTeam, setEditTeam] = useState<TeamDTO | null>(null);
  const [editChannel, setEditChannel] = useState<ChannelDTO | null>(null);
  const [praiseFor, setPraiseFor] = useState<PublicUser | null>(null);

  const teamsQ = useLiveQuery(() => apiGet<{ teams: TeamDTO[]; channels: ChannelDTO[] }>("/api/teams"), [], 20000);
  const teams = teamsQ.data?.teams ?? [];
  const channels = teamsQ.data?.channels ?? [];

  const navChannelId = nav.channelId ?? null;
  const navTeamId = nav.teamId ?? null;
  useEffect(() => {
    if (!navChannelId && !navTeamId) return;
    const t = setTimeout(() => {
      if (navChannelId) { setSelectedChannelId(navChannelId); setMobilePane(true); }
      if (navTeamId) setSelectedTeamId(navTeamId);
    }, 0);
    return () => clearTimeout(t);
  }, [navChannelId, navTeamId, setMobilePane]);

  const defaultChannel = channels.find(c => c.name.toLowerCase() === "general") ?? channels[0] ?? null;
  const selectedChannel = channels.find(c => c.id === selectedChannelId) ?? defaultChannel;
  const selectedTeam = teams.find(t => t.id === (selectedChannel?.teamId ?? selectedTeamId)) ?? null;

  function toggleTeam(id: string) {
    setCollapsed(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  }

  return (
    <div className="flex min-w-0 flex-1">
      <aside className={`${mobilePane ? "hidden md:flex" : "flex"} w-full shrink-0 flex-col border-r border-border-subtle bg-bg-panel md:w-[300px]`} aria-label="Teams and channels">
        <PaneHeader title="Teams" subtitle="Your teams and channels" actions={
          <IconButton label="Create team" onClick={() => setShowTeamModal(true)}><IconPlus size={18} /></IconButton>
        } />
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {teamsQ.loading && !teamsQ.data ? <ListSkeleton /> : teamsQ.error && !teamsQ.data ? <ErrorState message={teamsQ.error} onRetry={teamsQ.refresh} />
          : teams.length === 0 ? (
            <EmptyState icon={<IconTeams size={40} />} title="No teams yet" body="Create a team to organize channels and posts." action={<Button size="sm" onClick={() => setShowTeamModal(true)}>Create team</Button>} />
          ) : teams.map(team => {
            const teamChannels = channels.filter(c => c.teamId === team.id);
            const isCollapsed = collapsed.has(team.id);
            return (
              <div key={team.id} className="mb-1">
                <div className="group flex items-center gap-1 rounded-lg px-1.5 py-1.5 hover:bg-bg-hover">
                  <button type="button" aria-label={`${isCollapsed ? "Expand" : "Collapse"} ${team.name}`} aria-expanded={!isCollapsed} onClick={() => toggleTeam(team.id)} className="text-text-muted">
                    {isCollapsed ? <IconChevronRight size={16} /> : <IconChevronDown size={16} />}
                  </button>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[13px] font-bold text-white" style={{ background: team.color }}>{team.name.slice(0, 1).toUpperCase()}</span>
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => { setSelectedTeamId(team.id); if (teamChannels[0]) { setSelectedChannelId(teamChannels[0].id); setMobilePane(true); } }}>
                    <span className="block truncate text-sm font-semibold text-text-primary">{team.name}</span>
                    <span className="block text-[11px] text-text-muted">{team.memberCount} members · {team.privacy}</span>
                  </button>
                  <span className="relative">
                    <IconButton label={`Team options for ${team.name}`} onClick={() => setTeamMenuFor(teamMenuFor === team.id ? null : team.id)}><IconDotsH size={16} /></IconButton>
                    {teamMenuFor === team.id ? (
                      <Menu open align="right">
                        <MenuItem onClick={() => { setChannelTeamId(team.id); setShowChannelModal(true); setTeamMenuFor(null); }}><IconPlus size={15} /> Add channel</MenuItem>
                        <MenuItem onClick={() => { setSelectedTeamId(team.id); setShowDetails(true); setTeamMenuFor(null); }}><IconUsers size={15} /> Team details & members</MenuItem>
                        {team.myRole === "owner" ? <MenuItem onClick={() => { setEditTeam(team); setTeamMenuFor(null); }}><IconEdit size={15} /> Edit team</MenuItem> : null}
                        {team.myRole !== "owner" ? <MenuItem onClick={() => { void leaveTeam(ctx, team, teamsQ.refresh); setTeamMenuFor(null); }}><IconX size={15} /> Leave team</MenuItem> : null}
                      </Menu>
                    ) : null}
                  </span>
                </div>
                {!isCollapsed ? (
                  <div className="ml-4 flex flex-col">
                    {teamChannels.map(ch => {
                      const active = ch.id === selectedChannelId;
                      return (
                        <button key={ch.id} type="button" aria-current={active ? "true" : undefined}
                          onClick={() => { setSelectedChannelId(ch.id); setSelectedTeamId(team.id); setMobilePane(true); }}
                          className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors ${active ? "bg-bg-active font-semibold text-accent" : "text-text-primary hover:bg-bg-hover"}`}>
                          {ch.type === "private" ? <IconLock size={14} /> : <IconHash size={14} />}
                          <span className="min-w-0 flex-1 truncate">{ch.name}</span>
                        </button>
                      );
                    })}
                    <button type="button" onClick={() => { setChannelTeamId(team.id); setShowChannelModal(true); }}
                      className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] text-text-secondary hover:bg-bg-hover hover:text-text-primary">
                      <IconPlus size={14} /> Add channel
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </aside>

      <section className={`${mobilePane ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col bg-bg-panel`} aria-label="Channel posts">
        {selectedChannel && selectedTeam ? (
          <ChannelPosts key={selectedChannel.id} ctx={ctx} team={selectedTeam} channel={selectedChannel}
            onBack={() => setMobilePane(false)} onShowDetails={() => setShowDetails(true)}
            onEditChannel={() => setEditChannel(selectedChannel)} onPraise={u => setPraiseFor(u)} />
        ) : (
          <EmptyState icon={<IconTeams size={44} />} title="Pick a channel" body="Select a channel from the tree to read and post." />
        )}
      </section>

      {showDetails && selectedTeam ? (
        <TeamDetails ctx={ctx} team={selectedTeam} onClose={() => setShowDetails(false)} onPraise={u => setPraiseFor(u)} onChanged={() => teamsQ.refresh()} />
      ) : null}

      <TeamModal ctx={ctx} open={showTeamModal} onClose={() => setShowTeamModal(false)} onCreated={() => teamsQ.refresh()} />
      <ChannelModal ctx={ctx} open={showChannelModal} teamId={channelTeamId} onClose={() => setShowChannelModal(false)} onCreated={() => teamsQ.refresh()} />
      {editTeam ? <TeamModal ctx={ctx} open onClose={() => setEditTeam(null)} team={editTeam} onCreated={() => { setEditTeam(null); teamsQ.refresh(); }} /> : null}
      {editChannel ? <ChannelModal ctx={ctx} open channel={editChannel} onClose={() => setEditChannel(null)} onCreated={() => { setEditChannel(null); teamsQ.refresh(); }} /> : null}
      {praiseFor ? <PraiseModal ctx={ctx} target={praiseFor} teamId={selectedTeam?.id} onClose={() => setPraiseFor(null)} /> : null}
    </div>
  );
}

async function leaveTeam(ctx: ShellCtx, team: TeamDTO, refresh: () => void) {
  try { await apiPost(`/api/teams/${team.id}/leave`); ctx.toast("success", `Left ${team.name}`); refresh(); }
  catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not leave team"); }
}

function ChannelPosts({ ctx, team, channel, onBack, onShowDetails, onEditChannel, onPraise }: {
  ctx: ShellCtx; team: TeamDTO; channel: ChannelDTO; onBack: () => void; onShowDetails: () => void; onEditChannel: () => void; onPraise: (u: PublicUser) => void;
}) {
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<PostDTO | null>(null);
  const [threadFor, setThreadFor] = useState<PostDTO | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [tabFilter, setTabFilter] = useState<string>("posts");
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastCount = useRef(0);

  const postsQ = useLiveQuery(() => apiGet<{ items: PostDTO[]; nextCursor: string | null }>(`/api/channels/${channel.id}/posts?limit=30`), [channel.id], 15000);
  const pinnedQ = useLiveQuery(() => apiGet<PostDTO[]>(`/api/channels/${channel.id}/pinned`), [channel.id], 30000);
  const tabsQ = useLiveQuery(() => apiGet<TabDTO[]>(`/api/channels/${channel.id}/tabs`), [channel.id], 30000);
  const posts = postsQ.data?.items ?? [];
  const pinned = pinnedQ.data ?? [];
  const tabs = tabsQ.data ?? [];

  useEffect(() => {
    const el = scrollRef.current;
    if (el && posts.length !== lastCount.current) { el.scrollTop = el.scrollHeight; lastCount.current = posts.length; }
  }, [posts.length]);

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      if (replyTo) await apiPost(`/api/channels/${channel.id}/posts`, { body, parentId: replyTo.id });
      else await apiPost(`/api/channels/${channel.id}/posts`, { body });
      setDraft(""); setReplyTo(null); postsQ.refresh();
      if (threadFor) setThreadFor({ ...threadFor, replyCount: threadFor.replyCount + 1 });
    } catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not post"); }
    finally { setSending(false); }
  }
  async function react(post: PostDTO, emoji: string) {
    try { await apiPost(`/api/posts/${post.id}/reactions`, { emoji }); postsQ.refresh(); pinnedQ.refresh(); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not react"); }
  }
  async function togglePin(post: PostDTO) {
    try { await apiPatch(`/api/posts/${post.id}`, { pinned: !post.pinned }); postsQ.refresh(); pinnedQ.refresh(); ctx.toast("success", post.pinned ? "Post unpinned" : "Post pinned"); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not pin"); }
  }
  async function toggleSave(post: PostDTO) {
    try { const r = await apiPost<{ saved: boolean }>(`/api/posts/${post.id}/save`); postsQ.refresh(); ctx.toast("success", r.saved ? "Saved" : "Removed from saved"); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not save"); }
  }
  async function saveEdit(post: PostDTO) {
    try { await apiPatch(`/api/posts/${post.id}`, { body: editText.trim() }); setEditingId(null); postsQ.refresh(); ctx.toast("success", "Post updated"); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not edit"); }
  }
  async function remove(post: PostDTO) {
    try { await apiDelete(`/api/posts/${post.id}`); postsQ.refresh(); ctx.toast("success", "Post deleted"); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not delete"); }
  }

  const renderPost = (p: PostDTO, isReply = false) => {
    const mine = p.author?.id === ctx.me.id;
    return (
      <article key={p.id} className={`group relative flex gap-3 rounded-lg px-3 py-2.5 hover:bg-bg-hover ${isReply ? "" : "border-b border-border-subtle"}`}>
        <Avatar name={p.author?.name ?? "?"} id={p.author?.id} size={isReply ? 28 : 36} presence={p.author?.presence} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-2">
            <span className="text-sm font-semibold text-text-primary">{p.author?.name ?? "Unknown"}</span>
            {p.author?.title ? <span className="text-[11px] text-text-muted">{p.author.title}</span> : null}
            <span className="text-[11px] text-text-muted">{formatTime(p.createdAt)}</span>
            {p.pinned ? <Pill tone="accent"><IconPin size={11} /> Pinned</Pill> : null}
          </p>
          {editingId === p.id ? (
            <div className="mt-1 flex max-w-xl flex-col gap-2">
              <Textarea value={editText} onChange={e => setEditText(e.target.value)} rows={3} aria-label="Edit post" autoFocus />
              <div className="flex gap-2"><Button size="sm" onClick={() => void saveEdit(p)}>Save</Button><Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>Cancel</Button></div>
            </div>
          ) : (
            <p className="whitespace-pre-wrap break-words text-sm text-text-primary">{p.body}</p>
          )}
          {p.reactions.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {p.reactions.map(r => (
                <button key={r.emoji} type="button" onClick={() => void react(p, r.emoji)} aria-label={`React ${r.emoji}`}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[13px] ${r.mine ? "border-accent bg-accent-soft" : "border-border-subtle bg-bg-panel hover:bg-bg-hover"}`}>
                  {r.emoji} <span className="text-xs font-semibold">{r.count}</span>
                </button>
              ))}
            </div>
          ) : null}
          {!isReply ? (
            <button type="button" onClick={() => setThreadFor(p)} className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] font-medium text-accent hover:underline">
              <IconReply size={14} /> {p.replyCount === 0 ? "Reply" : `${p.replyCount} ${p.replyCount === 1 ? "reply" : "replies"}`}
            </button>
          ) : null}
        </div>
        <div className="absolute right-2 top-2 hidden items-center gap-0.5 rounded-md border border-border-subtle bg-bg-panel px-1 py-0.5 shadow-sm group-hover:flex">
          {EMOJIS.slice(0, 3).map(e => (
            <button key={e} type="button" aria-label={`React ${e}`} onClick={() => void react(p, e)} className="rounded px-1 text-[15px] hover:bg-bg-hover">{e}</button>
          ))}
          {!isReply ? <IconButton label="Reply in thread" onClick={() => setThreadFor(p)}><IconReply size={15} /></IconButton> : null}
          {p.author && p.author.id !== ctx.me.id ? <IconButton label={`Praise ${p.author.name}`} onClick={() => onPraise(p.author as PublicUser)}><IconAward size={15} /></IconButton> : null}
          <span className="relative">
            <IconButton label="More actions" onClick={() => setMenuFor(menuFor === p.id ? null : p.id)}><IconDotsH size={15} /></IconButton>
            {menuFor === p.id ? (
              <Menu open align="right">
                <MenuItem onClick={() => { void togglePin(p); setMenuFor(null); }}><IconPin size={15} /> {p.pinned ? "Unpin" : "Pin to channel"}</MenuItem>
                <MenuItem onClick={() => { void toggleSave(p); setMenuFor(null); }}><IconBookmark size={15} /> {p.savedByMe ? "Remove bookmark" : "Bookmark"}</MenuItem>
                {mine ? <MenuItem onClick={() => { setEditingId(p.id); setEditText(p.body); setMenuFor(null); }}><IconEdit size={15} /> Edit</MenuItem> : null}
                {mine ? <MenuItem danger onClick={() => { void remove(p); setMenuFor(null); }}><IconTrash size={15} /> Delete</MenuItem> : null}
              </Menu>
            ) : null}
          </span>
        </div>
      </article>
    );
  };

  return (
    <>
      <PaneHeader title={`# ${channel.name}`} subtitle={`${team.name}${channel.description ? ` · ${channel.description}` : ""}`} actions={
        <>
          <span className="md:hidden"><IconButton label="Back to teams" onClick={onBack}><IconChevronLeft size={20} /></IconButton></span>
          <Button size="sm" variant="ghost" onClick={onShowDetails}><IconUsers size={15} /> Details</Button>
          {team.myRole === "owner" ? <IconButton label="Edit channel" onClick={onEditChannel}><IconEdit size={16} /></IconButton> : null}
        </>
      } />
      <div className="flex items-center gap-1 overflow-x-auto border-b border-border-subtle px-3 py-1.5" role="tablist" aria-label="Channel tabs">
        <button type="button" role="tab" aria-selected={tabFilter === "posts"} onClick={() => setTabFilter("posts")}
          className={`rounded-full px-3 py-1 text-[13px] font-medium ${tabFilter === "posts" ? "bg-accent text-white" : "text-text-secondary hover:bg-bg-hover"}`}>Posts</button>
        {tabs.map(t => (
          <button key={t.id} type="button" role="tab" aria-selected={tabFilter === t.id} onClick={() => setTabFilter(t.id)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[13px] font-medium ${tabFilter === t.id ? "bg-accent text-white" : "text-text-secondary hover:bg-bg-hover"}`}>
            <IconLink size={13} /> {t.name}
          </button>
        ))}
        <AddTabButton ctx={ctx} channelId={channel.id} onAdded={() => tabsQ.refresh()} />
      </div>

      {tabFilter !== "posts" ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {(() => {
            const tab = tabs.find(t => t.id === tabFilter);
            if (!tab) return <EmptyState icon={<IconLink size={36} />} title="Tab not found" body="This tab may have been removed." />;
            return (
              <div className="mx-auto flex max-w-xl flex-col items-center gap-3 rounded-xl border border-border-subtle bg-bg-panel-alt p-8 text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft text-accent"><IconLink size={26} /></span>
                <h2 className="text-lg font-semibold text-text-primary">{tab.name}</h2>
                <Pill tone="accent">{tab.kind} tab · simulated</Pill>
                <p className="text-sm text-text-secondary">This is a simulated {tab.kind} tab. In a real workspace it would embed the linked resource here.</p>
                {tab.url ? <p className="break-all text-sm text-accent">{tab.url}</p> : <p className="text-sm text-text-muted">No URL attached yet.</p>}
                <Button size="sm" variant="secondary" onClick={() => setTabFilter("posts")}>Back to posts</Button>
              </div>
            );
          })()}
        </div>
      ) : (
        <>
          {pinned.length > 0 ? (
            <div className="border-b border-border-subtle bg-accent-soft/40 px-4 py-2">
              <p className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-accent"><IconPin size={12} /> Pinned in this channel</p>
              {pinned.slice(0, 2).map(p => (
                <p key={p.id} className="truncate text-[13px] text-text-secondary"><span className="font-semibold text-text-primary">{p.author?.name}:</span> {p.body}</p>
              ))}
            </div>
          ) : null}
          <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
            {postsQ.loading && !postsQ.data ? <ListSkeleton rows={5} /> : postsQ.error && !postsQ.data ? <ErrorState message={postsQ.error} onRetry={postsQ.refresh} />
            : posts.length === 0 ? <EmptyState icon={<IconHash size={40} />} title="No posts yet" body="Start the conversation in this channel below." />
            : [...posts].reverse().map(p => renderPost(p))}
          </div>
          <div className="shrink-0 border-t border-border-subtle px-4 py-3">
            {replyTo ? (
              <div className="mb-2 flex items-center gap-2 rounded-md bg-bg-hover px-3 py-1.5 text-[13px] text-text-secondary">
                <IconReply size={14} /> Replying to <span className="font-semibold text-text-primary">{replyTo.author?.name}</span>
                <span className="min-w-0 flex-1 truncate">{replyTo.body}</span>
                <IconButton label="Cancel reply" onClick={() => setReplyTo(null)}><IconX size={14} /></IconButton>
              </div>
            ) : null}
            <div className="flex items-end gap-2">
              <span className="relative pb-1">
                <IconButton label="Insert emoji" onClick={() => setShowEmoji(v => !v)} aria-expanded={showEmoji}><IconSmile size={20} /></IconButton>
                {showEmoji ? <EmojiPicker onPick={e => { setDraft(d => `${d}${e}`); setShowEmoji(false); }} /> : null}
              </span>
              <Textarea value={draft} onChange={e => setDraft(e.target.value)} rows={2} placeholder={`Post in #${channel.name}…  (@Firstname to mention)`}
                aria-label="New post" className="max-h-32 flex-1 resize-none"
                onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} />
              <Button onClick={() => void send()} loading={sending} disabled={!draft.trim()}><IconSend size={16} /> Post</Button>
            </div>
          </div>
        </>
      )}

      {threadFor ? (
        <ThreadPanel ctx={ctx} post={threadFor} onClose={() => setThreadFor(null)} onPraise={onPraise} onChanged={() => postsQ.refresh()} />
      ) : null}
    </>
  );
}

function ThreadPanel({ ctx, post, onClose, onPraise, onChanged }: { ctx: ShellCtx; post: PostDTO; onClose: () => void; onPraise: (u: PublicUser) => void; onChanged: () => void }) {
  const [draft, setDraft] = useState("");
  const repliesQ = useLiveQuery(() => apiGet<PostDTO[]>(`/api/posts/${post.id}/replies`), [post.id], 15000);
  const replies = repliesQ.data ?? [];
  async function send() {
    const body = draft.trim();
    if (!body) return;
    try { await apiPost(`/api/channels/${post.channelId}/posts`, { body, parentId: post.id }); setDraft(""); repliesQ.refresh(); onChanged(); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not reply"); }
  }
  async function react(r: PostDTO, emoji: string) {
    try { await apiPost(`/api/posts/${r.id}/reactions`, { emoji }); repliesQ.refresh(); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not react"); }
  }
  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-label="Thread replies">
      <button type="button" aria-label="Close thread" className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="ts-animate-in relative flex w-full max-w-md flex-col bg-bg-panel shadow-[var(--shadow-modal)]">
        <PaneHeader title="Thread" subtitle={`${post.replyCount} replies`} actions={<IconButton label="Close thread" onClick={onClose}><IconX size={18} /></IconButton>} />
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
          <article className="flex gap-3 border-b border-border-subtle px-2 py-3">
            <Avatar name={post.author?.name ?? "?"} id={post.author?.id} size={36} presence={post.author?.presence} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-text-primary">{post.author?.name}</p>
              <p className="whitespace-pre-wrap break-words text-sm text-text-primary">{post.body}</p>
              <p className="mt-0.5 text-[11px] text-text-muted">{formatTime(post.createdAt)}</p>
            </div>
          </article>
          {repliesQ.loading && !repliesQ.data ? <ListSkeleton rows={3} /> : replies.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-text-muted">No replies yet — start the thread below.</p>
          ) : replies.map(r => (
            <article key={r.id} className="group flex gap-3 px-2 py-2.5 hover:bg-bg-hover">
              <Avatar name={r.author?.name ?? "?"} id={r.author?.id} size={28} presence={r.author?.presence} />
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline gap-2"><span className="text-[13px] font-semibold text-text-primary">{r.author?.name}</span><span className="text-[11px] text-text-muted">{formatTime(r.createdAt)}</span></p>
                <p className="whitespace-pre-wrap break-words text-sm text-text-primary">{r.body}</p>
                {r.reactions.length > 0 ? (
                  <div className="mt-1 flex gap-1">{r.reactions.map(x => (
                    <button key={x.emoji} type="button" onClick={() => void react(r, x.emoji)} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[13px] ${x.mine ? "border-accent bg-accent-soft" : "border-border-subtle"}`}>{x.emoji} <span className="text-xs font-semibold">{x.count}</span></button>
                  ))}</div>
                ) : null}
              </div>
              <div className="hidden gap-0.5 group-hover:flex">
                {EMOJIS.slice(0, 2).map(e => <button key={e} type="button" aria-label={`React ${e}`} onClick={() => void react(r, e)} className="rounded px-1 text-[15px] hover:bg-bg-hover">{e}</button>)}
                {r.author && r.author.id !== ctx.me.id ? <IconButton label="Praise author" onClick={() => onPraise(r.author as PublicUser)}><IconAward size={15} /></IconButton> : null}
              </div>
            </article>
          ))}
        </div>
        <div className="flex items-end gap-2 border-t border-border-subtle px-4 py-3">
          <Textarea value={draft} onChange={e => setDraft(e.target.value)} rows={2} placeholder="Reply in thread…" aria-label="Reply in thread" className="flex-1 resize-none"
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} />
          <Button onClick={() => void send()} disabled={!draft.trim()}><IconSend size={16} /></Button>
        </div>
      </div>
    </div>
  );
}

function AddTabButton({ ctx, channelId, onAdded }: { ctx: ShellCtx; channelId: string; onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState("link");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  async function add() {
    setBusy(true);
    try { await apiPost(`/api/channels/${channelId}/tabs`, { name: name.trim(), kind, url: url.trim() }); ctx.toast("success", "Tab added"); setOpen(false); setName(""); setUrl(""); onAdded(); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not add tab"); }
    finally { setBusy(false); }
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-medium text-text-secondary hover:bg-bg-hover hover:text-text-primary">
        <IconPlus size={14} /> Add tab
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Add channel tab (simulated)">
        <div className="flex flex-col gap-4">
          <p className="text-sm text-text-secondary">Tabs pin a doc, link, website or list to the top of this channel. They are simulated in this demo.</p>
          <Field label="Tab name" htmlFor="tab-name"><Input id="tab-name" value={name} onChange={e => setName(e.target.value)} placeholder="Project brief" /></Field>
          <Field label="Kind" htmlFor="tab-kind">
            <Select id="tab-kind" value={kind} onChange={e => setKind(e.target.value)}>
              <option value="doc">Document</option><option value="link">Link</option><option value="website">Website</option><option value="list">List</option>
            </Select>
          </Field>
          <Field label="URL (optional)" htmlFor="tab-url"><Input id="tab-url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://example.test/brief" /></Field>
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={() => void add()} loading={busy} disabled={!name.trim()}>Add tab</Button></div>
        </div>
      </Modal>
    </>
  );
}

function TeamDetails({ ctx, team, onClose, onPraise, onChanged }: { ctx: ShellCtx; team: TeamDTO; onClose: () => void; onPraise: (u: PublicUser) => void; onChanged: () => void }) {
  const membersQ = useLiveQuery(() => apiGet<MemberRow[]>(`/api/teams/${team.id}/members`), [team.id], 30000);
  const praiseQ = useLiveQuery(() => apiGet<{ id: string; from: { id: string; name: string } | null; to: { id: string; name: string } | null; badge: string; note: string; createdAt: string }[]>(`/api/praise${qs({ teamId: team.id, limit: 20 })}`), [team.id], 30000);
  const [addUserId, setAddUserId] = useState("");
  const [addRole, setAddRole] = useState("member");
  const [busy, setBusy] = useState(false);
  const usersQ = useLiveQuery(() => apiGet<PublicUser[]>("/api/users?limit=100"), [], 60000);
  const members = membersQ.data ?? [];
  const memberIds = new Set(members.map(m => m.user?.id));
  const candidates = (usersQ.data ?? []).filter(u => !memberIds.has(u.id));

  async function addMember() {
    if (!addUserId) return;
    setBusy(true);
    try { await apiPost(`/api/teams/${team.id}/members`, { userId: addUserId, role: addRole }); ctx.toast("success", "Member added"); setAddUserId(""); membersQ.refresh(); onChanged(); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not add member"); }
    finally { setBusy(false); }
  }
  async function setRole(userId: string, role: string) {
    try { await apiPatch(`/api/teams/${team.id}/members/${userId}`, { role }); membersQ.refresh(); ctx.toast("success", "Role updated"); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not update role"); }
  }
  async function removeMember(userId: string, name: string) {
    try { await apiDelete(`/api/teams/${team.id}/members/${userId}`); membersQ.refresh(); onChanged(); ctx.toast("success", `${name} removed`); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not remove member"); }
  }

  return (
    <aside className="hidden w-[340px] shrink-0 flex-col border-l border-border-subtle bg-bg-panel xl:flex" aria-label="Team details">
      <PaneHeader title={team.name} subtitle={`${team.memberCount} members · ${team.privacy}`} actions={<IconButton label="Close details" onClick={onClose}><IconX size={18} /></IconButton>} />
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {team.description ? <p className="mb-4 text-sm text-text-secondary">{team.description}</p> : null}
        <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-text-muted">Members</h3>
        <div className="flex flex-col gap-1">
          {membersQ.loading && !membersQ.data ? <ListSkeleton rows={4} /> : members.map(m => (
            <div key={m.user?.id ?? m.joinedAt} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-bg-hover">
              <Avatar name={m.user?.name ?? "?"} id={m.user?.id} size={30} presence={m.user?.presence} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-text-primary">{m.user?.name}</p>
                <p className="truncate text-[11px] text-text-muted">{m.user?.title || m.user?.email}</p>
              </div>
              <Pill tone={m.role === "owner" ? "accent" : "neutral"}>{m.role}</Pill>
              {m.user && m.user.id !== ctx.me.id ? <IconButton label={`Praise ${m.user.name}`} onClick={() => onPraise(m.user as PublicUser)}><IconAward size={15} /></IconButton> : null}
              {team.myRole === "owner" && m.user ? (
                <MemberMenu team={team} user={m.user} role={m.role} onSetRole={setRole} onRemove={removeMember} />
              ) : null}
            </div>
          ))}
        </div>
        {team.myRole === "owner" ? (
          <div className="mt-4 flex flex-col gap-2 rounded-lg border border-border-subtle bg-bg-panel-alt p-3">
            <p className="text-[13px] font-semibold text-text-primary">Add member</p>
            <Select value={addUserId} onChange={e => setAddUserId(e.target.value)} aria-label="Person to add">
              <option value="">Choose a person…</option>
              {candidates.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            </Select>
            <Select value={addRole} onChange={e => setAddRole(e.target.value)} aria-label="Role">
              <option value="member">Member</option><option value="owner">Owner</option>
            </Select>
            <Button size="sm" onClick={() => void addMember()} loading={busy} disabled={!addUserId}>Add to team</Button>
          </div>
        ) : null}
        <Divider className="my-4" />
        <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-text-muted"><IconAward size={13} /> Praise wall</h3>
        <div className="flex flex-col gap-2">
          {(praiseQ.data ?? []).length === 0 ? <p className="text-sm text-text-muted">No praise yet in this team. Hover a post and choose the award icon to send some.</p>
          : (praiseQ.data ?? []).map(p => (
            <div key={p.id} className="rounded-lg border border-border-subtle bg-bg-panel-alt px-3 py-2">
              <p className="text-sm"><span className="text-base">{p.badge}</span> <span className="font-semibold text-text-primary">{p.to?.name}</span> <span className="text-text-muted">from {p.from?.name}</span></p>
              {p.note ? <p className="mt-0.5 text-[13px] text-text-secondary">{p.note}</p> : null}
              <p className="mt-0.5 text-[11px] text-text-muted">{formatTime(p.createdAt)}</p>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
function MemberMenu({ user, role, onSetRole, onRemove }: { team: TeamDTO; user: PublicUser; role: string; onSetRole: (u: string, r: string) => void; onRemove: (u: string, n: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative">
      <IconButton label={`Manage ${user.name}`} onClick={() => setOpen(v => !v)}><IconDotsH size={15} /></IconButton>
      {open ? (
        <Menu open align="right">
          <MenuItem onClick={() => { onSetRole(user.id, role === "owner" ? "member" : "owner"); setOpen(false); }}>{role === "owner" ? "Demote to member" : "Promote to owner"}</MenuItem>
          <MenuItem danger onClick={() => { onRemove(user.id, user.name); setOpen(false); }}>Remove from team</MenuItem>
        </Menu>
      ) : null}
    </span>
  );
}

function TeamModal({ ctx, open, onClose, team, onCreated }: { ctx: ShellCtx; open: boolean; onClose: () => void; team?: TeamDTO; onCreated: () => void }) {
  const [name, setName] = useState(team?.name ?? "");
  const [description, setDescription] = useState(team?.description ?? "");
  const [privacy, setPrivacy] = useState(team?.privacy ?? "public");
  const [color, setColor] = useState(team?.color ?? "#5b5fc7");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!team) return; const t = setTimeout(() => { setName(team.name); setDescription(team.description); setPrivacy(team.privacy); setColor(team.color); }, 0); return () => clearTimeout(t); }, [team]);
  async function submit() {
    setBusy(true);
    try {
      if (team) { await apiPatch(`/api/teams/${team.id}`, { name: name.trim(), description: description.trim(), privacy, color }); ctx.toast("success", "Team updated"); }
      else { await apiPost("/api/teams", { name: name.trim(), description: description.trim(), privacy, color }); ctx.toast("success", "Team created"); }
      onCreated(); onClose();
    } catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not save team"); }
    finally { setBusy(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title={team ? "Edit team" : "Create a team"}>
      <div className="flex flex-col gap-4">
        <Field label="Team name" htmlFor="team-name"><Input id="team-name" value={name} onChange={e => setName(e.target.value)} placeholder="Design Guild" /></Field>
        <Field label="Description" htmlFor="team-desc"><Textarea id="team-desc" value={description} onChange={e => setDescription(e.target.value)} rows={3} placeholder="What does this team do?" /></Field>
        <Field label="Privacy" htmlFor="team-privacy">
          <Select id="team-privacy" value={privacy} onChange={e => setPrivacy(e.target.value)}>
            <option value="public">Public — anyone in the workspace can join</option>
            <option value="private">Private — members only, hidden from search</option>
          </Select>
        </Field>
        <Field label="Tile color" htmlFor="team-color">
          <div className="flex items-center gap-2">
            <input id="team-color" type="color" value={color} onChange={e => setColor(e.target.value)} className="h-9 w-12 cursor-pointer rounded-md border border-border-strong bg-bg-panel" />
            <span className="flex h-9 w-9 items-center justify-center rounded-md text-sm font-bold text-white" style={{ background: color }}>{name.slice(0, 1).toUpperCase() || "T"}</span>
            <span className="text-sm text-text-muted">{color}</span>
          </div>
        </Field>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => void submit()} loading={busy} disabled={!name.trim()}>{team ? "Save changes" : "Create team"}</Button></div>
      </div>
    </Modal>
  );
}

function ChannelModal({ ctx, open, teamId, channel, onClose, onCreated }: { ctx: ShellCtx; open: boolean; teamId?: string | null; channel?: ChannelDTO; onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState(channel?.name ?? "");
  const [description, setDescription] = useState(channel?.description ?? "");
  const [type, setType] = useState(channel?.type ?? "standard");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!channel) return; const t = setTimeout(() => { setName(channel.name); setDescription(channel.description); setType(channel.type); }, 0); return () => clearTimeout(t); }, [channel]);
  async function submit() {
    setBusy(true);
    try {
      if (channel) { await apiPatch(`/api/channels/${channel.id}`, { name: name.trim(), description: description.trim() }); ctx.toast("success", "Channel updated"); }
      else if (teamId) { await apiPost(`/api/teams/${teamId}/channels`, { name: name.trim(), description: description.trim(), type }); ctx.toast("success", "Channel created"); }
      onCreated(); onClose();
    } catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not save channel"); }
    finally { setBusy(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title={channel ? "Edit channel" : "Create channel"}>
      <div className="flex flex-col gap-4">
        <Field label="Channel name" htmlFor="channel-name"><Input id="channel-name" value={name} onChange={e => setName(e.target.value)} placeholder="announcements" /></Field>
        <Field label="Purpose (optional)" htmlFor="channel-desc"><Textarea id="channel-desc" value={description} onChange={e => setDescription(e.target.value)} rows={2} placeholder="What is this channel for?" /></Field>
        {!channel ? (
          <Field label="Type" htmlFor="channel-type">
            <Select id="channel-type" value={type} onChange={e => setType(e.target.value)}>
              <option value="standard">Standard — visible to all team members</option>
              <option value="private">Private — limited audience (simulated)</option>
            </Select>
          </Field>
        ) : null}
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => void submit()} loading={busy} disabled={!name.trim()}>{channel ? "Save changes" : "Create channel"}</Button></div>
      </div>
    </Modal>
  );
}

function PraiseModal({ ctx, target, teamId, onClose }: { ctx: ShellCtx; target: PublicUser; teamId?: string; onClose: () => void }) {
  const [badge, setBadge] = useState("🏆");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    try { await apiPost("/api/praise", { toId: target.id, badge, note: note.trim(), ...(teamId ? { teamId } : {}) }); ctx.toast("success", `Praise sent to ${target.name}`); onClose(); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not send praise"); }
    finally { setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} title={`Praise ${target.name}`}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <Avatar name={target.name} id={target.id} size={40} presence={target.presence} />
          <div><p className="text-sm font-semibold text-text-primary">{target.name}</p><p className="text-xs text-text-muted">{target.title || target.email}</p></div>
        </div>
        <Field label="Badge" htmlFor="praise-badge">
          <div className="flex gap-1.5" id="praise-badge">
            {PRAISE_BADGES.map(b => (
              <button key={b} type="button" aria-label={`Badge ${b}`} aria-pressed={badge === b} onClick={() => setBadge(b)}
                className={`flex h-10 w-10 items-center justify-center rounded-lg border text-xl transition-colors ${badge === b ? "border-accent bg-accent-soft" : "border-border-subtle hover:bg-bg-hover"}`}>{b}</button>
            ))}
          </div>
        </Field>
        <Field label="Note (optional)" htmlFor="praise-note"><Textarea id="praise-note" value={note} onChange={e => setNote(e.target.value)} rows={2} placeholder="Thanks for…" /></Field>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => void send()} loading={busy}>Send praise</Button></div>
      </div>
    </Modal>
  );
}
