"use client";
import { useState } from "react";
import { apiPatch, apiPost } from "@/lib/api-client";
import { Avatar, Button, Pill } from "@/components/ui/primitives";
import { IconCheck, IconClock, IconVideo, IconX } from "@/components/icons";
import type { ShellCtx } from "./AppShell";
import { formatDateTime } from "@/components/ui/primitives";

export interface MeetingDTO {
  id: string; title: string; description: string; organizer: { id: string; name: string } | null;
  teamId: string | null; channelId: string | null; startsAt: string; endsAt: string; status: string; notes: string;
  actionItems: { id: string; text: string; ownerId: string | null; ownerName: string | null; done: boolean }[];
  attendees: { user: { id: string; name: string; presence: string } | null; rsvp: string; present: boolean; joinedAt: string | null }[];
  myRsvp: string | null; myPresent: boolean; createdAt: string;
}

export function MeetingCard({ ctx, meeting, onChanged, expanded, onToggleExpand }: {
  ctx: ShellCtx; meeting: MeetingDTO; onChanged: () => void; expanded?: boolean; onToggleExpand?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const presentCount = meeting.attendees.filter(a => a.present).length;
  const isLive = meeting.status === "live" || presentCount > 0;

  async function act(fn: () => Promise<unknown>, okMsg: string) {
    setBusy(true);
    try { await fn(); ctx.toast("success", okMsg); onChanged(); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Action failed"); }
    finally { setBusy(false); }
  }

  return (
    <article className="rounded-xl border border-border-subtle bg-bg-panel p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent"><IconVideo size={20} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15px] font-semibold text-text-primary">{meeting.title}</h3>
            {isLive ? <Pill tone="danger">Live · simulated</Pill> : <Pill tone="neutral">{meeting.status}</Pill>}
            {meeting.myRsvp && meeting.myRsvp !== "pending" ? <Pill tone={meeting.myRsvp === "accepted" ? "success" : meeting.myRsvp === "declined" ? "danger" : "warning"}>You: {meeting.myRsvp}</Pill> : null}
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-text-secondary">
            <span className="inline-flex items-center gap-1"><IconClock size={13} /> {formatDateTime(meeting.startsAt)} – {new Date(meeting.endsAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
            <span>Organizer: {meeting.organizer?.name ?? "Unknown"}</span>
            <span>{presentCount} present (simulated)</span>
          </p>
          {meeting.description ? <p className="mt-1.5 text-sm text-text-secondary">{meeting.description}</p> : null}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {meeting.attendees.slice(0, 8).map((a, i) => a.user ? (
              <span key={i} className="relative" title={`${a.user.name} · ${a.rsvp}${a.present ? " · in meeting" : ""}`}>
                <Avatar name={a.user.name} id={a.user.id} size={26} presence={a.user.presence} />
                {a.present ? <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-success text-white"><IconCheck size={9} /></span> : null}
              </span>
            ) : null)}
            {meeting.attendees.length > 8 ? <span className="text-xs text-text-muted">+{meeting.attendees.length - 8} more</span> : null}
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {meeting.myPresent ? (
          <Button size="sm" variant="danger" loading={busy} onClick={() => void act(() => apiPost(`/api/meetings/${meeting.id}/leave`), "You left the meeting (simulated)")}>Leave meeting</Button>
        ) : (
          <Button size="sm" loading={busy} onClick={() => void act(() => apiPost(`/api/meetings/${meeting.id}/join`), "Joined meeting (simulated presence)")}>Join meeting</Button>
        )}
        {meeting.myRsvp !== null ? (
          <>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void act(() => apiPatch(`/api/meetings/${meeting.id}/rsvp`, { rsvp: "accepted" }), "RSVP: accepted")}>Accept</Button>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void act(() => apiPatch(`/api/meetings/${meeting.id}/rsvp`, { rsvp: "tentative" }), "RSVP: tentative")}>Tentative</Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act(() => apiPatch(`/api/meetings/${meeting.id}/rsvp`, { rsvp: "declined" }), "RSVP: declined")}>Decline</Button>
          </>
        ) : null}
        {onToggleExpand ? (
          <Button size="sm" variant="ghost" onClick={onToggleExpand} aria-expanded={expanded}>{expanded ? "Hide notes" : "Notes & actions"}</Button>
        ) : null}
        {meeting.organizer?.id === ctx.me.id ? (
          <Button size="sm" variant="ghost" className="text-danger hover:bg-danger-soft" disabled={busy}
            onClick={() => void act(() => import("@/lib/api-client").then(m => m.apiDelete(`/api/meetings/${meeting.id}`)), "Meeting deleted")}>
            <IconX size={14} /> Delete
          </Button>
        ) : null}
      </div>
      {expanded ? <MeetingNotes ctx={ctx} meeting={meeting} onChanged={onChanged} /> : null}
    </article>
  );
}

export function MeetingNotes({ ctx, meeting, onChanged }: { ctx: ShellCtx; meeting: MeetingDTO; onChanged: () => void }) {
  const [notes, setNotes] = useState(meeting.notes);
  const [newItem, setNewItem] = useState("");
  const [busy, setBusy] = useState(false);
  const canEdit = meeting.attendees.some(a => a.user?.id === ctx.me.id) || meeting.organizer?.id === ctx.me.id;

  async function saveNotes() {
    setBusy(true);
    try { await apiPatch(`/api/meetings/${meeting.id}/notes`, { notes }); ctx.toast("success", "Notes saved"); onChanged(); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not save notes"); }
    finally { setBusy(false); }
  }
  async function addItem() {
    const text = newItem.trim();
    if (!text) return;
    const items = [...meeting.actionItems.map(ai => ({ text: ai.text, ownerId: ai.ownerId, done: ai.done })), { text, ownerId: ctx.me.id, done: false }];
    try { await apiPatch(`/api/meetings/${meeting.id}/notes`, { actionItems: items }); setNewItem(""); onChanged(); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not add action item"); }
  }
  async function toggleItem(idx: number) {
    const items = meeting.actionItems.map((ai, i) => ({ text: ai.text, ownerId: ai.ownerId, done: i === idx ? !ai.done : ai.done }));
    try { await apiPatch(`/api/meetings/${meeting.id}/notes`, { actionItems: items }); onChanged(); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not update item"); }
  }

  return (
    <div className="mt-4 flex flex-col gap-4 border-t border-border-subtle pt-4">
      <div>
        <h4 className="mb-1.5 text-[13px] font-semibold text-text-primary">Meeting notes</h4>
        <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={4} disabled={!canEdit} aria-label="Meeting notes"
          className="w-full rounded-md border border-border-strong bg-bg-input px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:bg-bg-panel disabled:opacity-60" placeholder="Decisions, discussion points…" />
        {canEdit ? <div className="mt-2 flex justify-end"><Button size="sm" onClick={() => void saveNotes()} loading={busy}>Save notes</Button></div>
        : <p className="mt-1 text-xs text-text-muted">Only attendees can edit notes.</p>}
      </div>
      <div>
        <h4 className="mb-1.5 text-[13px] font-semibold text-text-primary">Action items</h4>
        {meeting.actionItems.length === 0 ? <p className="text-sm text-text-muted">No action items yet. Add the first follow-up below.</p> : (
          <ul className="flex flex-col gap-1">
            {meeting.actionItems.map((ai, i) => (
              <li key={ai.id} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-bg-hover">
                <input type="checkbox" checked={ai.done} disabled={!canEdit} onChange={() => void toggleItem(i)} aria-label={`Mark done: ${ai.text}`} className="h-4 w-4 accent-[#5b5fc7]" />
                <span className={`flex-1 text-sm ${ai.done ? "text-text-muted line-through" : "text-text-primary"}`}>{ai.text}</span>
                {ai.ownerName ? <Pill tone="neutral">{ai.ownerName}</Pill> : null}
              </li>
            ))}
          </ul>
        )}
        {canEdit ? (
          <div className="mt-2 flex gap-2">
            <input value={newItem} onChange={e => setNewItem(e.target.value)} placeholder="New action item…" aria-label="New action item"
              className="h-9 flex-1 rounded-md border border-border-strong bg-bg-input px-3 text-sm focus:border-accent focus:bg-bg-panel"
              onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void addItem(); } }} />
            <Button size="sm" variant="secondary" onClick={() => void addItem()} disabled={!newItem.trim()}>Add</Button>
          </div>
        ) : null}
      </div>
      <div>
        <h4 className="mb-1.5 text-[13px] font-semibold text-text-primary">Who is here (simulated presence)</h4>
        <ul className="flex flex-col gap-1">
          {meeting.attendees.map((a, i) => (
            <li key={i} className="flex items-center gap-2.5 px-2 py-1 text-sm">
              <Avatar name={a.user?.name ?? "?"} id={a.user?.id} size={26} presence={a.user?.presence} />
              <span className="flex-1 text-text-primary">{a.user?.name ?? "Unknown"}</span>
              <Pill tone={a.present ? "success" : a.rsvp === "accepted" ? "accent" : a.rsvp === "declined" ? "danger" : "neutral"}>{a.present ? "In meeting" : a.rsvp}</Pill>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
