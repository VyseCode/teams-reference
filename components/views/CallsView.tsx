"use client";
import { useState } from "react";
import { apiGet, apiPost } from "@/lib/api-client";
import { useLiveQuery, useNow } from "@/lib/hooks";
import type { PublicUser } from "@/lib/domain/types";
import { Avatar, Button, EmptyState, ErrorState, Field, Input, Modal, Pill, Select, Textarea } from "@/components/ui/primitives";
import { IconPhone, IconPlus, IconVideo } from "@/components/icons";
import type { NavTarget, ShellCtx } from "./AppShell";
import { ListSkeleton, PaneHeader } from "./AppShell";
import { MeetingCard, type MeetingDTO } from "./MeetingCard";

interface TeamDTO { id: string; name: string; }
interface ChannelDTO { id: string; teamId: string; name: string; }

export function CallsView({ ctx, nav }: { ctx: ShellCtx; nav: NavTarget }) {
  const [showSchedule, setShowSchedule] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(nav.meetingId ?? null);
  const meetingsQ = useLiveQuery(() => apiGet<MeetingDTO[]>("/api/meetings?limit=50"), [], 15000);
  const meetings = meetingsQ.data ?? [];
  const now = useNow(30000);
  const upcoming = meetings.filter(m => new Date(m.endsAt) >= new Date(now - 60 * 60 * 1000));

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-bg-panel">
      <PaneHeader title="Calls & meetings" subtitle="Simulated presence — no audio or video is transmitted" actions={
        <Button size="sm" onClick={() => setShowSchedule(true)}><IconPlus size={15} /> Schedule meeting</Button>
      } />
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="mx-auto flex max-w-3xl flex-col gap-4">
          <div className="flex items-start gap-3 rounded-xl border border-accent/30 bg-accent-soft px-4 py-3">
            <IconVideo size={22} className="mt-0.5 shrink-0 text-accent" />
            <p className="text-sm text-text-primary">
              <span className="font-semibold">Simulated calls.</span> Joining a meeting updates a presence roster only — no media leaves your browser.
              Use <span className="font-semibold">Notes & actions</span> on any meeting to capture decisions and follow-ups.
            </p>
          </div>
          {meetingsQ.loading && !meetingsQ.data ? <ListSkeleton rows={4} /> : meetingsQ.error && !meetingsQ.data ? <ErrorState message={meetingsQ.error} onRetry={meetingsQ.refresh} />
          : upcoming.length === 0 ? (
            <EmptyState icon={<IconPhone size={44} />} title="No meetings yet" body="Schedule your first meeting and invite teammates." action={<Button size="sm" onClick={() => setShowSchedule(true)}>Schedule meeting</Button>} />
          ) : upcoming.map(m => (
            <MeetingCard key={m.id} ctx={ctx} meeting={m} onChanged={meetingsQ.refresh}
              expanded={expandedId === m.id} onToggleExpand={() => setExpandedId(expandedId === m.id ? null : m.id)} />
          ))}
        </div>
      </div>
      <ScheduleModal ctx={ctx} open={showSchedule} onClose={() => setShowSchedule(false)} onCreated={() => meetingsQ.refresh()} />
    </div>
  );
}

function ScheduleModal({ ctx, open, onClose, onCreated }: { ctx: ShellCtx; open: boolean; onClose: () => void; onCreated: () => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startsAt, setStartsAt] = useState(() => { const d = new Date(Date.now() + 60 * 60 * 1000); d.setSeconds(0, 0); return d.toISOString().slice(0, 16); });
  const [endsAt, setEndsAt] = useState(() => { const d = new Date(Date.now() + 90 * 60 * 1000); d.setSeconds(0, 0); return d.toISOString().slice(0, 16); });
  const [teamId, setTeamId] = useState("");
  const [channelId, setChannelId] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const teamsQ = useLiveQuery(() => apiGet<{ teams: TeamDTO[]; channels: ChannelDTO[] }>("/api/teams"), [open], 60000);
  const usersQ = useLiveQuery(() => apiGet<PublicUser[]>("/api/users?limit=100"), [open], 60000);
  const teams = teamsQ.data?.teams ?? [];
  const channels = (teamsQ.data?.channels ?? []).filter(c => !teamId || c.teamId === teamId);
  const users = (usersQ.data ?? []).filter(u => u.id !== ctx.me.id);

  async function submit() {
    setBusy(true);
    try {
      await apiPost("/api/meetings", {
        title: title.trim(), description: description.trim(),
        startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString(),
        attendeeIds: picked,
        ...(teamId ? { teamId } : {}), ...(channelId ? { channelId } : {}),
      });
      ctx.toast("success", "Meeting scheduled — invites sent (simulated)");
      onCreated(); onClose();
    } catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not schedule meeting"); }
    finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="Schedule a meeting" wide>
      <div className="flex flex-col gap-4">
        <Field label="Title" htmlFor="mt-title"><Input id="mt-title" value={title} onChange={e => setTitle(e.target.value)} placeholder="Weekly sync" /></Field>
        <Field label="Description (optional)" htmlFor="mt-desc"><Textarea id="mt-desc" value={description} onChange={e => setDescription(e.target.value)} rows={2} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Starts" htmlFor="mt-start"><Input id="mt-start" type="datetime-local" value={startsAt} onChange={e => setStartsAt(e.target.value)} /></Field>
          <Field label="Ends" htmlFor="mt-end"><Input id="mt-end" type="datetime-local" value={endsAt} onChange={e => setEndsAt(e.target.value)} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Team (optional)" htmlFor="mt-team">
            <Select id="mt-team" value={teamId} onChange={e => { setTeamId(e.target.value); setChannelId(""); }}>
              <option value="">No team</option>
              {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
          </Field>
          <Field label="Channel (optional)" htmlFor="mt-channel">
            <Select id="mt-channel" value={channelId} onChange={e => setChannelId(e.target.value)} disabled={!teamId}>
              <option value="">No channel</option>
              {channels.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Attendees" htmlFor="mt-attendees">
          <div id="mt-attendees" className="flex max-h-44 flex-col gap-1 overflow-y-auto rounded-md border border-border-subtle p-2">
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
        <div className="flex items-center justify-between">
          <Pill tone="accent">Simulated invites</Pill>
          <div className="flex gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => void submit()} loading={busy} disabled={!title.trim() || !startsAt || !endsAt}>Schedule</Button></div>
        </div>
      </div>
    </Modal>
  );
}
