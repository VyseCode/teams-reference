"use client";
import { useMemo, useState } from "react";
import { apiDelete, apiGet, apiPost, qs } from "@/lib/api-client";
import { useLiveQuery } from "@/lib/hooks";
import { Avatar, Button, EmptyState, ErrorState, Field, IconButton, Input, Modal, Pill, Select } from "@/components/ui/primitives";
import { IconDoc, IconDownload, IconFiles, IconPlus, IconTrash, IconUpload } from "@/components/icons";
import type { NavTarget, ShellCtx } from "./AppShell";
import { ListSkeleton, PaneHeader } from "./AppShell";
import { formatSize, formatTime } from "@/components/ui/primitives";

interface FileDTO { id: string; name: string; sizeBytes: number; mimeType: string; channelId: string | null; teamId: string | null; uploadedBy: { id: string; name: string } | null; simulatedUrl: string; createdAt: string; }
interface TeamDTO { id: string; name: string; }
interface ChannelDTO { id: string; teamId: string; name: string; }

export function FilesView({ ctx, nav }: { ctx: ShellCtx; nav: NavTarget }) {
  const [teamFilter, setTeamFilter] = useState("");
  const [channelFilter, setChannelFilter] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const teamsQ = useLiveQuery(() => apiGet<{ teams: TeamDTO[]; channels: ChannelDTO[] }>("/api/teams"), [], 30000);
  const teams = teamsQ.data?.teams ?? [];
  const channels = (teamsQ.data?.channels ?? []).filter(c => !teamFilter || c.teamId === teamFilter);

  const filesQ = useLiveQuery(() => apiGet<FileDTO[]>(`/api/files${qs({ channelId: channelFilter || undefined, teamId: !channelFilter ? (teamFilter || undefined) : undefined, limit: 100 })}`), [teamFilter, channelFilter], 20000);
  const files = filesQ.data ?? [];
  const teamName = (id: string | null) => teams.find(t => t.id === id)?.name ?? "—";
  const channelName = (id: string | null) => (teamsQ.data?.channels ?? []).find(c => c.id === id)?.name ?? "—";

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-bg-panel">
      <PaneHeader title="Files" subtitle="Simulated file metadata — no bytes are stored" actions={
        <Button size="sm" onClick={() => setShowAdd(true)}><IconUpload size={15} /> Add file</Button>
      } />
      <div className="flex flex-wrap items-center gap-2 border-b border-border-subtle px-4 py-2.5">
        <Select value={teamFilter} onChange={e => { setTeamFilter(e.target.value); setChannelFilter(""); }} aria-label="Filter by team" className="w-48">
          <option value="">All my teams</option>
          {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
        <Select value={channelFilter} onChange={e => setChannelFilter(e.target.value)} aria-label="Filter by channel" className="w-48">
          <option value="">All channels</option>
          {channels.map(c => <option key={c.id} value={c.id}>#{c.name}</option>)}
        </Select>
        <Pill tone="accent">Simulated storage</Pill>
        <span className="text-xs text-text-muted">{files.length} file{files.length === 1 ? "" : "s"}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {filesQ.loading && !filesQ.data ? <ListSkeleton rows={6} /> : filesQ.error && !filesQ.data ? <ErrorState message={filesQ.error} onRetry={filesQ.refresh} />
        : files.length === 0 ? (
          <EmptyState icon={<IconFiles size={44} />} title="No files here" body="Add a file to a channel to share its metadata with the team." action={<Button size="sm" onClick={() => setShowAdd(true)}>Add a file</Button>} />
        ) : (
          <div className="mx-auto flex max-w-4xl flex-col gap-1.5">
            {files.map(f => (
              <div key={f.id} className="group flex items-center gap-3 rounded-lg border border-border-subtle bg-bg-panel px-3.5 py-2.5 hover:bg-bg-hover">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent"><IconDoc size={20} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-text-primary">{f.name}</p>
                  <p className="truncate text-xs text-text-muted">
                    {teamName(f.teamId)}{f.channelId ? ` · #${channelName(f.channelId)}` : ""} · {formatSize(f.sizeBytes)} · {f.mimeType}
                  </p>
                </div>
                <span className="hidden items-center gap-2 text-xs text-text-muted sm:flex">
                  {f.uploadedBy ? <><Avatar name={f.uploadedBy.name} id={f.uploadedBy.id} size={20} /> {f.uploadedBy.name}</> : null}
                  <span>{formatTime(f.createdAt)}</span>
                </span>
                <Pill tone="neutral">simulated</Pill>
                <IconButton label={`Download ${f.name} (simulated)`} onClick={() => ctx.toast("info", `"${f.name}" is simulated metadata — no file bytes exist in this demo.`)}><IconDownload size={16} /></IconButton>
                {f.uploadedBy?.id === ctx.me.id ? (
                  <IconButton label={`Delete ${f.name}`} onClick={() => { void (async () => { try { await apiDelete(`/api/files/${f.id}`); ctx.toast("success", "File removed"); filesQ.refresh(); } catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not delete"); } })(); }}><IconTrash size={16} /></IconButton>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
      <AddFileModal ctx={ctx} open={showAdd} onClose={() => setShowAdd(false)} onAdded={() => filesQ.refresh()} defaultChannelId={nav.channelId ?? ""} />
    </div>
  );
}

function AddFileModal({ ctx, open, onClose, onAdded, defaultChannelId }: { ctx: ShellCtx; open: boolean; onClose: () => void; onAdded: () => void; defaultChannelId: string }) {
  const [name, setName] = useState("");
  const [sizeKb, setSizeKb] = useState("128");
  const [mimeType, setMimeType] = useState("application/pdf");
  const [channelId, setChannelId] = useState(defaultChannelId);
  const [busy, setBusy] = useState(false);
  const teamsQ = useLiveQuery(() => apiGet<{ teams: TeamDTO[]; channels: ChannelDTO[] }>("/api/teams"), [open], 60000);
  const channels = useMemo(() => teamsQ.data?.channels ?? [], [teamsQ.data]);
  const teamOf = useMemo(() => new Map(channels.map(c => [c.id, c.teamId])), [channels]);

  async function submit() {
    const kb = Number.parseInt(sizeKb, 10);
    if (!name.trim() || Number.isNaN(kb) || kb < 0) { ctx.toast("error", "Enter a name and a valid size"); return; }
    setBusy(true);
    try {
      await apiPost("/api/files", {
        name: name.trim(), sizeBytes: Math.round(kb * 1024), mimeType,
        ...(channelId ? { channelId, teamId: teamOf.get(channelId) } : {}),
      });
      ctx.toast("success", "File added (simulated metadata)");
      setName(""); onAdded(); onClose();
    } catch (e) { ctx.toast("error", e instanceof Error ? e.message : "Could not add file"); }
    finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="Add a file (simulated)">
      <div className="flex flex-col gap-4">
        <p className="flex items-start gap-2 text-sm text-text-secondary"><IconUpload size={16} className="mt-0.5 shrink-0" /> This demo stores file <span className="font-semibold text-text-primary">metadata only</span> — name, size and type. No bytes are uploaded.</p>
        <Field label="File name" htmlFor="file-name"><Input id="file-name" value={name} onChange={e => setName(e.target.value)} placeholder="Q3-roadmap.pdf" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Size (KB)" htmlFor="file-size"><Input id="file-size" type="number" min={0} value={sizeKb} onChange={e => setSizeKb(e.target.value)} /></Field>
          <Field label="Type" htmlFor="file-mime">
            <Select id="file-mime" value={mimeType} onChange={e => setMimeType(e.target.value)}>
              <option value="application/pdf">PDF document</option>
              <option value="text/plain">Text</option>
              <option value="image/png">Image (PNG)</option>
              <option value="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">Spreadsheet</option>
              <option value="application/octet-stream">Other</option>
            </Select>
          </Field>
        </div>
        <Field label="Channel (optional)" htmlFor="file-channel">
          <Select id="file-channel" value={channelId} onChange={e => setChannelId(e.target.value)}>
            <option value="">Team files (no channel)</option>
            {channels.map(c => <option key={c.id} value={c.id}>#{c.name}</option>)}
          </Select>
        </Field>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => void submit()} loading={busy} disabled={!name.trim()}><IconPlus size={15} /> Add file</Button></div>
      </div>
    </Modal>
  );
}
