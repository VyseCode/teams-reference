"use client";
import { useMemo, useState } from "react";
import { apiDelete, apiGet, apiPost, qs } from "@/lib/api-client";
import { useLiveQuery } from "@/lib/hooks";
import type { PublicUser } from "@/lib/domain/types";
import { Avatar, Button, EmptyState, ErrorState, Field, IconButton, Input, Modal, Pill, Select, Textarea } from "@/components/ui/primitives";
import { IconClock, IconPlus, IconShift, IconTrash } from "@/components/icons";
import type { ShellCtx } from "./AppShell";
import { ListSkeleton, PaneHeader } from "./AppShell";

interface TeamDTO { id: string; name: string; }
interface ShiftDTO { id: string; teamId: string; user: { id: string; name: string } | null; day: string; startsAt: string; endsAt: string; role: string; notes: string; createdAt: string; }

export function ShiftsView({ ctx }: { ctx: ShellCtx }) {
  const [teamId, setTeamId] = useState("");
  const [showNew, setShowNew] = useState(false);
  const teamsQ = useLiveQuery(() => apiGet<{ teams: TeamDTO[] }>("/api/teams"), [], 30000);
  const teams = teamsQ.data?.teams ?? [];
  const effectiveTeamId = teamId || teams[0]?.id || "";
  const shiftsQ = useLiveQuery(
    () => effectiveTeamId ? apiGet<ShiftDTO[]>(`/api/shifts${qs({ teamId: effectiveTeamId, limit: 100 })}`) : Promise.resolve([] as ShiftDTO[]),
    [effectiveTeamId], 20000,
  );
  const shifts = useMemo(() => shiftsQ.data ?? [], [shiftsQ.data]);
  const byDay = useMemo(() => {
    const map = new Map<string, ShiftDTO[]>();
    for (const s of shifts) {
      const arr = map.get(s.day) ?? [];
      arr.push(s); map.set(s.day, arr);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [shifts]);

  async function remove(s: ShiftDTO) {
    try { await apiDelete(`/api/shifts/${s.id}`); ctx.toast("success", "Shift deleted"); shiftsQ.refresh(); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not delete shift"); }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-bg-panel">
      <PaneHeader title="Shifts" subtitle="Simulated roster — plan who is on, and when" actions={
        <Button size="sm" onClick={() => setShowNew(true)} disabled={!effectiveTeamId}><IconPlus size={15} /> Add shift</Button>
      } />
      <div className="flex flex-wrap items-center gap-2 border-b border-border-subtle px-4 py-2.5">
        <Select value={effectiveTeamId} onChange={e => setTeamId(e.target.value)} aria-label="Team" className="w-52">
          {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
        <Pill tone="accent">Simulated roster</Pill>
        <span className="text-xs text-text-muted">{shifts.length} shifts</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {shiftsQ.loading && !shiftsQ.data ? <ListSkeleton rows={5} /> : shiftsQ.error && !shiftsQ.data ? <ErrorState message={shiftsQ.error} onRetry={shiftsQ.refresh} />
        : teams.length === 0 ? <EmptyState icon={<IconShift size={44} />} title="Join a team first" body="Shift rosters live inside a team." />
        : shifts.length === 0 ? (
          <EmptyState icon={<IconShift size={44} />} title="No shifts scheduled" body="Add the first shift for this team." action={<Button size="sm" onClick={() => setShowNew(true)}>Add shift</Button>} />
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-5">
            {byDay.map(([day, items]) => (
              <section key={day} aria-label={day}>
                <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-text-primary">
                  <IconClock size={14} className="text-text-muted" />
                  {new Date(`${day}T12:00:00`).toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" })}
                  <Pill tone="neutral">{items.length} shift{items.length === 1 ? "" : "s"}</Pill>
                </h2>
                <div className="flex flex-col gap-1.5">
                  {items.map(s => (
                    <div key={s.id} className="group flex items-center gap-3 rounded-lg border border-border-subtle px-3.5 py-2.5 hover:bg-bg-hover">
                      {s.user ? <Avatar name={s.user.name} id={s.user.id} size={32} /> : <span className="flex h-8 w-8 items-center justify-center rounded-full bg-warning-soft text-warning"><IconShift size={16} /></span>}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-text-primary">{s.user?.name ?? "Open shift"} <span className="font-normal text-text-muted">· {s.role}</span></p>
                        <p className="truncate text-xs text-text-muted">
                          {new Date(s.startsAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} – {new Date(s.endsAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                          {s.notes ? ` · ${s.notes}` : ""}
                        </p>
                      </div>
                      {s.user ? <Pill tone="success">Assigned</Pill> : <Pill tone="warning">Open</Pill>}
                      <span className="hidden group-hover:block"><IconButton label="Delete shift" onClick={() => void remove(s)}><IconTrash size={15} /></IconButton></span>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
      <NewShiftModal ctx={ctx} open={showNew} teamId={effectiveTeamId} onClose={() => setShowNew(false)} onCreated={() => shiftsQ.refresh()} />
    </div>
  );
}

function NewShiftModal({ ctx, open, teamId, onClose, onCreated }: { ctx: ShellCtx; open: boolean; teamId: string; onClose: () => void; onCreated: () => void }) {
  const [userId, setUserId] = useState("");
  const [startsAt, setStartsAt] = useState(() => { const d = new Date(Date.now() + 24 * 60 * 60 * 1000); d.setHours(9, 0, 0, 0); return d.toISOString().slice(0, 16); });
  const [endsAt, setEndsAt] = useState(() => { const d = new Date(Date.now() + 24 * 60 * 60 * 1000); d.setHours(17, 0, 0, 0); return d.toISOString().slice(0, 16); });
  const [role, setRole] = useState("Support");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const usersQ = useLiveQuery(() => apiGet<PublicUser[]>("/api/users?limit=100"), [open], 60000);
  const users = usersQ.data ?? [];

  async function submit() {
    setBusy(true);
    try {
      await apiPost("/api/shifts", {
        teamId, ...(userId ? { userId } : { userId: null }),
        startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString(),
        role: role.trim() || "Support", notes: notes.trim(),
      });
      ctx.toast("success", "Shift added to the roster");
      onCreated(); onClose();
    } catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not add shift"); }
    finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="Add a shift (simulated)">
      <div className="flex flex-col gap-4">
        <Field label="Assign to (leave open for an unfilled shift)" htmlFor="sh-user">
          <Select id="sh-user" value={userId} onChange={e => setUserId(e.target.value)}>
            <option value="">Open shift — nobody yet</option>
            {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Starts" htmlFor="sh-start"><Input id="sh-start" type="datetime-local" value={startsAt} onChange={e => setStartsAt(e.target.value)} /></Field>
          <Field label="Ends" htmlFor="sh-end"><Input id="sh-end" type="datetime-local" value={endsAt} onChange={e => setEndsAt(e.target.value)} /></Field>
        </div>
        <Field label="Role" htmlFor="sh-role"><Input id="sh-role" value={role} onChange={e => setRole(e.target.value)} placeholder="Support, On-call, Front desk…" /></Field>
        <Field label="Notes (optional)" htmlFor="sh-notes"><Textarea id="sh-notes" value={notes} onChange={e => setNotes(e.target.value)} rows={2} /></Field>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => void submit()} loading={busy} disabled={!startsAt || !endsAt || !teamId}>Add shift</Button></div>
      </div>
    </Modal>
  );
}
