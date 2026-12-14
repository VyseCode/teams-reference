"use client";
import { useMemo, useState } from "react";
import { apiGet, apiPatch, apiPost, qs } from "@/lib/api-client";
import { useLiveQuery } from "@/lib/hooks";
import { Avatar, Button, EmptyState, ErrorState, Field, Input, Modal, Pill, Select, Textarea } from "@/components/ui/primitives";
import { IconCheck, IconClipboard, IconPlus, IconX } from "@/components/icons";
import type { NavTarget, ShellCtx } from "./AppShell";
import { ListSkeleton, PaneHeader } from "./AppShell";
import { formatTime } from "@/components/ui/primitives";

interface TeamDTO { id: string; name: string; myRole: string; }
interface ApprovalDTO { id: string; teamId: string; requester: { id: string; name: string } | null; kind: string; title: string; details: string; status: string; decidedBy: { id: string; name: string } | null; decisionNote: string; decidedAt: string | null; createdAt: string; }

const KIND_LABELS: Record<string, string> = { leave: "Leave", budget: "Budget", access: "Access", equipment: "Equipment", other: "Other" };

export function ApprovalsView({ ctx }: { ctx: ShellCtx }) {
  const [teamId, setTeamId] = useState("");
  const [filter, setFilter] = useState<"all" | "pending" | "mine">("all");
  const [showNew, setShowNew] = useState(false);
  const [deciding, setDeciding] = useState<ApprovalDTO | null>(null);
  const teamsQ = useLiveQuery(() => apiGet<{ teams: TeamDTO[] }>("/api/teams"), [], 30000);
  const teams = teamsQ.data?.teams ?? [];
  const effectiveTeamId = teamId || teams[0]?.id || "";

  const apprQ = useLiveQuery(
    () => effectiveTeamId ? apiGet<ApprovalDTO[]>(`/api/approvals${qs({ teamId: effectiveTeamId, limit: 50 })}`) : Promise.resolve([] as ApprovalDTO[]),
    [effectiveTeamId], 20000,
  );
  const all = useMemo(() => apprQ.data ?? [], [apprQ.data]);
  const items = useMemo(() => all.filter(a =>
    filter === "all" ? true : filter === "pending" ? a.status === "pending" : a.requester?.id === ctx.me.id,
  ), [all, filter, ctx.me.id]);
  const myTeam = teams.find(t => t.id === effectiveTeamId);
  const isOwner = myTeam?.myRole === "owner";

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-bg-panel">
      <PaneHeader title="Approvals" subtitle="Simulated workflow — owners approve or deny team requests" actions={
        <Button size="sm" onClick={() => setShowNew(true)} disabled={!effectiveTeamId}><IconPlus size={15} /> New request</Button>
      } />
      <div className="flex flex-wrap items-center gap-2 border-b border-border-subtle px-4 py-2.5">
        <Select value={effectiveTeamId} onChange={e => setTeamId(e.target.value)} aria-label="Team" className="w-52">
          {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
        <div className="flex gap-1" role="tablist" aria-label="Filter approvals">
          {(["all", "pending", "mine"] as const).map(f => (
            <button key={f} type="button" role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
              className={`rounded-full px-3 py-1 text-[13px] font-medium capitalize ${filter === f ? "bg-accent text-white" : "text-text-secondary hover:bg-bg-hover"}`}>{f === "mine" ? "Mine" : f}</button>
          ))}
        </div>
        <Pill tone="accent">Simulated workflow</Pill>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {apprQ.loading && !apprQ.data ? <ListSkeleton rows={5} /> : apprQ.error && !apprQ.data ? <ErrorState message={apprQ.error} onRetry={apprQ.refresh} />
        : teams.length === 0 ? <EmptyState icon={<IconClipboard size={44} />} title="Join a team first" body="Approvals live inside a team. Create or join a team to get started." />
        : items.length === 0 ? (
          <EmptyState icon={<IconClipboard size={44} />} title={filter === "pending" ? "Nothing pending" : "No requests here"} body={filter === "mine" ? "You have not submitted any requests in this team yet." : "New approval requests will appear here."} action={<Button size="sm" onClick={() => setShowNew(true)}>New request</Button>} />
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-2">
            {items.map(a => (
              <article key={a.id} className="rounded-xl border border-border-subtle bg-bg-panel p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[15px] font-semibold text-text-primary">{a.title}</h3>
                  <Pill tone="neutral">{KIND_LABELS[a.kind] ?? a.kind}</Pill>
                  <Pill tone={a.status === "pending" ? "warning" : a.status === "approved" ? "success" : "danger"}>{a.status}</Pill>
                </div>
                {a.details ? <p className="mt-1 text-sm text-text-secondary">{a.details}</p> : null}
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-text-muted">
                  <Avatar name={a.requester?.name ?? "?"} id={a.requester?.id} size={18} /> {a.requester?.name ?? "Unknown"} · {formatTime(a.createdAt)}
                  {a.decidedBy ? <> · decided by {a.decidedBy.name}{a.decidedAt ? ` · ${formatTime(a.decidedAt)}` : ""}</> : null}
                </p>
                {a.decisionNote ? <p className="mt-1 rounded-md bg-bg-hover px-2.5 py-1.5 text-[13px] text-text-secondary">“{a.decisionNote}”</p> : null}
                {a.status === "pending" && isOwner && a.requester?.id !== ctx.me.id ? (
                  <div className="mt-3 flex gap-2">
                    <Button size="sm" onClick={() => setDeciding({ ...a })}><IconCheck size={14} /> Review</Button>
                  </div>
                ) : a.status === "pending" ? (
                  <p className="mt-2 text-xs text-text-muted">Waiting for a team owner to decide.</p>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </div>
      <NewApprovalModal ctx={ctx} open={showNew} teamId={effectiveTeamId} onClose={() => setShowNew(false)} onCreated={() => apprQ.refresh()} />
      {deciding ? (
        <DecideModal ctx={ctx} approval={deciding} onClose={() => setDeciding(null)} onDecided={() => { setDeciding(null); apprQ.refresh(); }} />
      ) : null}
    </div>
  );
}

function NewApprovalModal({ ctx, open, teamId, onClose, onCreated }: { ctx: ShellCtx; open: boolean; teamId: string; onClose: () => void; onCreated: () => void }) {
  const [kind, setKind] = useState("leave");
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    try { await apiPost("/api/approvals", { teamId, kind, title: title.trim(), details: details.trim() }); ctx.toast("success", "Request submitted — owners notified (simulated)"); setTitle(""); setDetails(""); onCreated(); onClose(); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not submit request"); }
    finally { setBusy(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title="New approval request">
      <div className="flex flex-col gap-4">
        <Field label="Kind" htmlFor="ap-kind">
          <Select id="ap-kind" value={kind} onChange={e => setKind(e.target.value)}>
            {Object.entries(KIND_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </Field>
        <Field label="Title" htmlFor="ap-title"><Input id="ap-title" value={title} onChange={e => setTitle(e.target.value)} placeholder="Annual leave — Dec 24 to Jan 2" /></Field>
        <Field label="Details (optional)" htmlFor="ap-details"><Textarea id="ap-details" value={details} onChange={e => setDetails(e.target.value)} rows={3} placeholder="Anything the approver should know…" /></Field>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => void submit()} loading={busy} disabled={!title.trim() || !teamId}>Submit request</Button></div>
      </div>
    </Modal>
  );
}

function DecideModal({ ctx, approval, onClose, onDecided }: { ctx: ShellCtx; approval: ApprovalDTO; onClose: () => void; onDecided: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function decide(decision: "approved" | "denied") {
    setBusy(true);
    try { await apiPatch(`/api/approvals/${approval.id}/decide`, { decision, note: note.trim() }); ctx.toast("success", `Request ${decision}`); onDecided(); }
    catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not decide"); }
    finally { setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} title="Review request">
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-[15px] font-semibold text-text-primary">{approval.title}</p>
          <p className="mt-0.5 text-sm text-text-secondary">{approval.details || "No details provided."}</p>
          <p className="mt-1 text-xs text-text-muted">Requested by {approval.requester?.name} · {KIND_LABELS[approval.kind] ?? approval.kind}</p>
        </div>
        <Field label="Decision note (optional)" htmlFor="ap-note"><Textarea id="ap-note" value={note} onChange={e => setNote(e.target.value)} rows={2} placeholder="Approved — enjoy your leave!" /></Field>
        <div className="flex justify-end gap-2">
          <Button variant="danger" onClick={() => void decide("denied")} loading={busy}><IconX size={15} /> Deny</Button>
          <Button onClick={() => void decide("approved")} loading={busy}><IconCheck size={15} /> Approve</Button>
        </div>
      </div>
    </Modal>
  );
}
export type { NavTarget as _NavApprovals };
