"use client";
import { useEffect, useRef, useState } from "react";
import { apiDelete, apiGet, apiPatch, apiPost, qs } from "@/lib/api-client";
import { useLiveQuery } from "@/lib/hooks";
import type { PublicUser } from "@/lib/domain/types";
import { Avatar, Button, EmojiPicker, EmptyState, ErrorState, Field, IconButton, Input, Menu, MenuItem, Modal, Select, Textarea } from "@/components/ui/primitives";
import { IconChat, IconChevronLeft, IconDotsH, IconEdit, IconPlus, IconReply, IconSend, IconSmile, IconTrash, IconUsers, IconX } from "@/components/icons";
import type { NavTarget, ShellCtx } from "./AppShell";
import { ListSkeleton, PaneHeader } from "./AppShell";
import { formatTime } from "@/components/ui/primitives";

interface ChatDTO { id: string; kind: string; name: string; members: PublicUser[]; otherUser: PublicUser | null; lastMessageAt: string | null; lastMessagePreview: string; unreadCount: number; createdAt: string; }
interface MessageDTO { id: string; chatId: string; author: PublicUser | null; body: string; replyToId: string | null; replyPreview: { authorName: string; body: string } | null; mentions: string[]; reactions: { emoji: string; count: number; mine: boolean }[]; editedAt: string | null; createdAt: string; updatedAt: string; }

const EMOJIS = ["👍", "❤️", "😂", "🎉", "👀", "🙏"];

export function ChatView({ ctx, nav, mobilePane, setMobilePane }: { ctx: ShellCtx; nav: NavTarget; mobilePane: boolean; setMobilePane: (v: boolean) => void }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const chatsQ = useLiveQuery(() => apiGet<ChatDTO[]>("/api/chats"), [], 15000);
  const chats = chatsQ.data ?? [];

  const navChatId = nav.chatId ?? null;
  useEffect(() => {
    if (navChatId) {
      const t = setTimeout(() => { setSelectedId(navChatId); setMobilePane(true); }, 0);
      return () => clearTimeout(t);
    }
  }, [navChatId, setMobilePane]);

  const selected = chats.find(c => c.id === selectedId) ?? chats[0] ?? null;

  return (
    <div className="flex min-w-0 flex-1">
      <aside className={`${mobilePane ? "hidden md:flex" : "flex"} w-full shrink-0 flex-col border-r border-border-subtle bg-bg-panel md:w-[320px]`} aria-label="Chat list">
        <PaneHeader title="Chat" subtitle="Direct and group messages" actions={
          <IconButton label="New chat" onClick={() => setShowNew(true)}><IconPlus size={18} /></IconButton>
        } />
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {chatsQ.loading && !chatsQ.data ? <ListSkeleton /> : chatsQ.error && !chatsQ.data ? <ErrorState message={chatsQ.error} onRetry={chatsQ.refresh} />
          : chats.length === 0 ? (
            <EmptyState icon={<IconChat size={40} />} title="No chats yet" body="Start a direct message with a teammate to see it here." action={<Button size="sm" onClick={() => setShowNew(true)}>New chat</Button>} />
          ) : chats.map(c => {
            const active = c.id === selectedId;
            const title = c.kind === "dm" ? (c.otherUser?.name ?? c.name) : c.name;
            return (
              <button key={c.id} type="button" onClick={() => { setSelectedId(c.id); setMobilePane(true); }} aria-current={active ? "true" : undefined}
                className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left transition-colors ${active ? "bg-bg-active" : "hover:bg-bg-hover"}`}>
                {c.kind === "dm" && c.otherUser ? <Avatar name={c.otherUser.name} id={c.otherUser.id} size={36} presence={c.otherUser.presence} />
                  : <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent"><IconUsers size={18} /></span>}
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={`truncate text-sm ${c.unreadCount > 0 ? "font-bold text-text-primary" : "font-medium text-text-primary"}`}>{title}</span>
                    <span className="shrink-0 text-[11px] text-text-muted">{c.lastMessageAt ? formatTime(c.lastMessageAt) : ""}</span>
                  </span>
                  <span className={`block truncate text-[13px] ${c.unreadCount > 0 ? "font-semibold text-text-primary" : "text-text-secondary"}`}>{c.lastMessagePreview || "Say hello…"}</span>
                </span>
                {c.unreadCount > 0 ? <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-white">{c.unreadCount}</span> : null}
              </button>
            );
          })}
        </div>
      </aside>

      <section className={`${mobilePane ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col bg-bg-panel`} aria-label="Conversation">
        {selected ? (
          <ChatConversation key={selected.id} ctx={ctx} chat={selected} onBack={() => setMobilePane(false)} />
        ) : (
          <EmptyState icon={<IconChat size={44} />} title="Select a chat" body="Choose a conversation from the list, or start a new one." />
        )}
      </section>

      <NewChatModal ctx={ctx} open={showNew} onClose={() => setShowNew(false)} onCreated={id => { setSelectedId(id); setMobilePane(true); chatsQ.refresh(); }} />
    </div>
  );
}

function ChatConversation({ ctx, chat, onBack }: { ctx: ShellCtx; chat: ChatDTO; onBack: () => void }) {
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<MessageDTO | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastCount = useRef(0);

  const msgsQ = useLiveQuery(() => apiGet<{ items: MessageDTO[]; nextCursor: string | null }>(`/api/chats/${chat.id}/messages?limit=40`), [chat.id], 12000);
  const messages = msgsQ.data?.items ?? [];

  useEffect(() => {
    const el = scrollRef.current;
    if (el && messages.length !== lastCount.current) { el.scrollTop = el.scrollHeight; lastCount.current = messages.length; }
  }, [messages.length]);

  useEffect(() => {
    void apiPost(`/api/chats/${chat.id}/read`).catch(() => undefined);
  }, [chat.id, messages.length]);

  const title = chat.kind === "dm" ? (chat.otherUser?.name ?? chat.name) : chat.name;
  const subtitle = chat.kind === "dm"
    ? `${chat.otherUser?.presence ?? ""}${chat.otherUser?.title ? ` · ${chat.otherUser.title}` : ""}`
    : `${chat.members.length} members`;

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await apiPost(`/api/chats/${chat.id}/messages`, { body, ...(replyTo ? { replyToId: replyTo.id } : {}) });
      setDraft(""); setReplyTo(null); msgsQ.refresh();
    } catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not send message"); }
    finally { setSending(false); }
  }
  async function react(msg: MessageDTO, emoji: string) {
    try { await apiPost(`/api/messages/${msg.id}/reactions`, { emoji }); msgsQ.refresh(); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not react"); }
  }
  async function saveEdit(msg: MessageDTO) {
    try { await apiPatch(`/api/messages/${msg.id}`, { body: editText.trim() }); setEditingId(null); msgsQ.refresh(); ctx.toast("success", "Message updated"); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not edit"); }
  }
  async function remove(msg: MessageDTO) {
    try { await apiDelete(`/api/messages/${msg.id}`); msgsQ.refresh(); ctx.toast("success", "Message deleted"); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not delete"); }
  }

  return (
    <>
      <PaneHeader title={title} subtitle={subtitle} actions={
        <>
          <span className="md:hidden"><IconButton label="Back to chat list" onClick={onBack}><IconChevronLeft size={20} /></IconButton></span>
          {chat.kind === "dm" && chat.otherUser ? <Button size="sm" variant="secondary" onClick={() => void ctx.startCall(chat.otherUser!.id)}>Call (simulated)</Button> : null}
        </>
      } />
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {msgsQ.loading && !msgsQ.data ? <ListSkeleton rows={5} /> : msgsQ.error && !msgsQ.data ? <ErrorState message={msgsQ.error} onRetry={msgsQ.refresh} />
        : messages.length === 0 ? <EmptyState icon={<IconChat size={40} />} title="No messages yet" body="Send the first message below." />
        : messages.map((m, i) => {
            const mine = m.author?.id === ctx.me.id;
            const prev = messages[i - 1];
            const grouped = prev && prev.author?.id === m.author?.id && (new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime()) < 5 * 60 * 1000;
            return (
              <div key={m.id} className={`group relative flex gap-3 rounded-lg px-2 py-1.5 hover:bg-bg-hover ${grouped ? "mt-0" : "mt-3"}`}>
                {grouped ? <span className="w-9 shrink-0" /> : <Avatar name={m.author?.name ?? "?"} id={m.author?.id} size={36} presence={m.author?.presence} />}
                <div className="min-w-0 flex-1">
                  {!grouped ? (
                    <p className="flex flex-wrap items-baseline gap-2">
                      <span className="text-sm font-semibold text-text-primary">{m.author?.name ?? "Unknown"}</span>
                      <span className="text-[11px] text-text-muted">{formatTime(m.createdAt)}</span>
                      {m.editedAt ? <span className="text-[11px] italic text-text-muted">(edited)</span> : null}
                    </p>
                  ) : null}
                  {m.replyPreview ? (
                    <div className="mb-1 max-w-lg rounded-md border-l-2 border-accent bg-bg-hover px-2.5 py-1.5 text-[13px] text-text-secondary">
                      <span className="font-semibold text-text-primary">{m.replyPreview.authorName}</span> · {m.replyPreview.body}
                    </div>
                  ) : null}
                  {editingId === m.id ? (
                    <div className="flex max-w-lg flex-col gap-2">
                      <Textarea value={editText} onChange={e => setEditText(e.target.value)} rows={2} aria-label="Edit message" autoFocus />
                      <div className="flex gap-2"><Button size="sm" onClick={() => void saveEdit(m)}>Save</Button><Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>Cancel</Button></div>
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap break-words text-sm text-text-primary">{m.body}</p>
                  )}
                  {m.reactions.length > 0 ? (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {m.reactions.map(r => (
                        <button key={r.emoji} type="button" onClick={() => void react(m, r.emoji)} aria-label={`React with ${r.emoji}`}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[13px] transition-colors ${r.mine ? "border-accent bg-accent-soft" : "border-border-subtle bg-bg-panel hover:bg-bg-hover"}`}>
                          {r.emoji} <span className="text-xs font-semibold">{r.count}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
                <div className="absolute -top-3 right-2 hidden items-center gap-0.5 rounded-md border border-border-subtle bg-bg-panel px-1 py-0.5 shadow-sm group-hover:flex">
                  {EMOJIS.slice(0, 3).map(e => (
                    <button key={e} type="button" aria-label={`React ${e}`} onClick={() => void react(m, e)} className="rounded px-1 text-[15px] hover:bg-bg-hover">{e}</button>
                  ))}
                  <IconButton label="Reply" onClick={() => setReplyTo(m)}><IconReply size={15} /></IconButton>
                  <span className="relative">
                    <IconButton label="More actions" onClick={() => setMenuFor(menuFor === m.id ? null : m.id)}><IconDotsH size={15} /></IconButton>
                    {menuFor === m.id ? (
                      <Menu open align="right">
                        {EMOJIS.map(e => <MenuItem key={e} onClick={() => { void react(m, e); setMenuFor(null); }}>{e} React {e}</MenuItem>)}
                        {mine ? <MenuItem onClick={() => { setEditingId(m.id); setEditText(m.body); setMenuFor(null); }}><IconEdit size={15} /> Edit</MenuItem> : null}
                        {mine ? <MenuItem danger onClick={() => { void remove(m); setMenuFor(null); }}><IconTrash size={15} /> Delete</MenuItem> : null}
                      </Menu>
                    ) : null}
                  </span>
                </div>
              </div>
            );
          })}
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
          <Textarea value={draft} onChange={e => setDraft(e.target.value)} rows={1} placeholder="Type a message…  (@Firstname to mention)"
            aria-label="Message" className="max-h-32 flex-1 resize-none"
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} />
          <Button onClick={() => void send()} loading={sending} disabled={!draft.trim()} aria-label="Send message"><IconSend size={16} /> Send</Button>
        </div>
        <p className="mt-1 text-[11px] text-text-muted">Enter to send · Shift+Enter for a new line · Lists refresh automatically.</p>
      </div>
    </>
  );
}

function NewChatModal({ ctx, open, onClose, onCreated }: { ctx: ShellCtx; open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const [mode, setMode] = useState<"dm" | "group">("dm");
  const [userId, setUserId] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [groupName, setGroupName] = useState("");
  const [busy, setBusy] = useState(false);
  const usersQ = useLiveQuery(() => apiGet<PublicUser[]>("/api/users?limit=100"), [open], 60000);
  const users = (usersQ.data ?? []).filter(u => u.id !== ctx.me.id);

  async function create() {
    setBusy(true);
    try {
      const chat = mode === "dm"
        ? await apiPost<ChatDTO>("/api/chats", { userId })
        : await apiPost<ChatDTO>("/api/chats", { memberIds: picked, name: groupName });
      ctx.toast("success", "Chat created");
      onCreated(chat.id); onClose();
    } catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not create chat"); }
    finally { setBusy(false); }
  }
  const canSubmit = mode === "dm" ? Boolean(userId) : picked.length >= 2;

  return (
    <Modal open={open} onClose={onClose} title="New chat">
      <div className="flex flex-col gap-4">
        <div className="flex gap-1 rounded-lg bg-bg-hover p-1" role="tablist" aria-label="Chat type">
          {(["dm", "group"] as const).map(m => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
              className={`flex-1 rounded-md py-1.5 text-sm font-medium ${mode === m ? "bg-bg-panel shadow-sm" : "text-text-secondary"}`}>{m === "dm" ? "Direct message" : "Group chat"}</button>
          ))}
        </div>
        {mode === "dm" ? (
          <Field label="Person" htmlFor="dm-user">
            <Select id="dm-user" value={userId} onChange={e => setUserId(e.target.value)}>
              <option value="">Choose a person…</option>
              {users.map(u => <option key={u.id} value={u.id}>{u.name}{u.title ? ` — ${u.title}` : ""}</option>)}
            </Select>
          </Field>
        ) : (
          <>
            <Field label="Group name (optional)" htmlFor="group-name"><Input id="group-name" value={groupName} onChange={e => setGroupName(e.target.value)} placeholder="Project sync" /></Field>
            <Field label="Members (pick at least 2)" htmlFor="group-members">
              <div id="group-members" className="flex max-h-48 flex-col gap-1 overflow-y-auto rounded-md border border-border-subtle p-2">
                {users.map(u => (
                  <label key={u.id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-bg-hover">
                    <input type="checkbox" checked={picked.includes(u.id)} onChange={e => setPicked(prev => e.target.checked ? [...prev, u.id] : prev.filter(id => id !== u.id))} className="h-4 w-4 accent-[#5b5fc7]" />
                    <Avatar name={u.name} id={u.id} size={26} presence={u.presence} />
                    <span className="text-sm text-text-primary">{u.name}</span>
                    {u.title ? <span className="text-xs text-text-muted">{u.title}</span> : null}
                  </label>
                ))}
                {users.length === 0 ? <p className="px-2 py-1 text-sm text-text-muted">Loading people…</p> : null}
              </div>
            </Field>
          </>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void create()} loading={busy} disabled={!canSubmit}>Create chat</Button>
        </div>
      </div>
    </Modal>
  );
}
export { qs as _qsChat };
