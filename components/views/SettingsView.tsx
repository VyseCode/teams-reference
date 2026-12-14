"use client";
import { useEffect, useRef, useState } from "react";
import { apiGet, apiPatch, apiPost } from "@/lib/api-client";
import { useLiveQuery } from "@/lib/hooks";
import type { PublicUser } from "@/lib/domain/types";
import { Avatar, Button, Divider, Field, Input, Pill, Select, Switch, Tabs, Textarea } from "@/components/ui/primitives";
import { IconGear, IconLogout, IconUsers } from "@/components/icons";
import type { ShellCtx } from "./AppShell";
import { ListSkeleton, PaneHeader } from "./AppShell";

const PRESENCE_OPTIONS: { value: PublicUser["presence"]; label: string }[] = [
  { value: "available", label: "Available" }, { value: "busy", label: "Busy" },
  { value: "dnd", label: "Do not disturb" }, { value: "away", label: "Away" }, { value: "offline", label: "Appear offline" },
];

export function SettingsView({ ctx }: { ctx: ShellCtx }) {
  const [tab, setTab] = useState("profile");
  const [name, setName] = useState(ctx.me.name);
  const [title, setTitle] = useState(ctx.me.title);
  const [bio, setBio] = useState(ctx.me.bio);
  const [statusMessage, setStatusMessage] = useState(ctx.me.statusMessage);
  const [presence, setPresence] = useState<PublicUser["presence"]>(ctx.me.presence);
  const [prefs, setPrefs] = useState(ctx.me.preferences);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const meKey = `${ctx.me.id}:${ctx.me.name}:${ctx.me.title}:${ctx.me.bio}:${ctx.me.statusMessage}:${ctx.me.presence}`;
  const lastMeKey = useRef("");
  useEffect(() => {
    if (lastMeKey.current === meKey) return;
    lastMeKey.current = meKey;
    const t = setTimeout(() => {
      setName(ctx.me.name); setTitle(ctx.me.title); setBio(ctx.me.bio);
      setStatusMessage(ctx.me.statusMessage); setPresence(ctx.me.presence); setPrefs(ctx.me.preferences);
    }, 0);
    return () => clearTimeout(t);
  }, [ctx.me, meKey]);

  const peopleQ = useLiveQuery(() => apiGet<PublicUser[]>("/api/users?limit=100"), [tab], 60000);

  async function saveProfile() {
    setBusy(true); setError(null);
    try {
      const updated = await apiPatch<PublicUser>("/api/users/me", { name: name.trim(), title: title.trim(), bio: bio.trim(), statusMessage: statusMessage.trim() });
      ctx.toast("success", "Profile saved");
      void updated; ctx.refreshMe();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save profile"); }
    finally { setBusy(false); }
  }
  async function savePresence() {
    setBusy(true); setError(null);
    try { await ctx.setPresence(presence); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not update presence"); }
    finally { setBusy(false); }
  }
  async function savePrefs() {
    setBusy(true); setError(null);
    try { await apiPatch<PublicUser>("/api/users/me", { preferences: prefs }); ctx.toast("success", "Preferences saved"); ctx.refreshMe(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not save preferences"); }
    finally { setBusy(false); }
  }
  async function changePassword() {
    setBusy(true); setError(null);
    try {
      await apiPost("/api/users/me", { currentPassword, newPassword });
      setCurrentPassword(""); setNewPassword("");
      ctx.toast("success", "Password changed");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not change password"); }
    finally { setBusy(false); }
  }
  async function signOut() {
    try { await apiPost("/api/auth/logout"); } catch { /* ignore */ }
    window.location.reload();
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-bg-panel">
      <PaneHeader title="Settings" subtitle="Profile, presence, preferences and people" />
      <div className="px-4 pt-2">
        <Tabs tabs={[{ id: "profile", label: "Profile" }, { id: "presence", label: "Presence" }, { id: "notifications", label: "Notifications" }, { id: "people", label: "People" }]} active={tab} onChange={setTab} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="mx-auto flex max-w-2xl flex-col gap-5">
          {error ? <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{error}</p> : null}
          {tab === "profile" ? (
            <>
              <div className="flex items-center gap-4">
                <Avatar name={ctx.me.name} id={ctx.me.id} size={64} presence={ctx.me.presence} />
                <div>
                  <p className="text-lg font-semibold text-text-primary">{ctx.me.name}</p>
                  <p className="text-sm text-text-secondary">{ctx.me.email}</p>
                  <Pill tone="accent" className="mt-1">{ctx.me.presence}{ctx.me.focusPreset ? " · focus preset" : ""}</Pill>
                </div>
              </div>
              <Field label="Display name" htmlFor="set-name"><Input id="set-name" value={name} onChange={e => setName(e.target.value)} /></Field>
              <Field label="Job title" htmlFor="set-title"><Input id="set-title" value={title} onChange={e => setTitle(e.target.value)} placeholder="Product Designer" /></Field>
              <Field label="Bio" htmlFor="set-bio"><Textarea id="set-bio" value={bio} onChange={e => setBio(e.target.value)} rows={3} placeholder="A line about you…" /></Field>
              <Field label="Status message" htmlFor="set-status"><Input id="set-status" value={statusMessage} onChange={e => setStatusMessage(e.target.value)} placeholder="In meetings until 3pm" /></Field>
              <div className="flex justify-end"><Button onClick={() => void saveProfile()} loading={busy}>Save profile</Button></div>
            </>
          ) : null}
          {tab === "presence" ? (
            <>
              <Field label="Availability" htmlFor="set-presence">
                <Select id="set-presence" value={presence} onChange={e => setPresence(e.target.value as PublicUser["presence"])}>
                  {PRESENCE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </Select>
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => void savePresence()} loading={busy}>Update presence</Button>
                <Button variant="secondary" onClick={() => void ctx.setPresence("dnd", "focus")}>Enable focus time</Button>
                <Button variant="secondary" onClick={() => void ctx.setPresence("available", "available")}>Clear focus preset</Button>
              </div>
              <p className="text-sm text-text-secondary">Focus time sets your presence to <span className="font-semibold text-text-primary">Do not disturb</span> with the message “Focusing — please ping later”. Changing presence manually clears the preset.</p>
              <Divider />
              <div className="flex flex-col gap-3 rounded-lg border border-border-subtle px-4 py-3">
                <div><p className="text-sm font-medium text-text-primary">Change password</p><p className="text-xs text-text-muted">At least 8 characters with a letter and a number. Your current session stays signed in.</p></div>
                <Field label="Current password" htmlFor="set-current-password"><Input id="set-current-password" type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} autoComplete="current-password" /></Field>
                <Field label="New password" htmlFor="set-new-password"><Input id="set-new-password" type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} autoComplete="new-password" /></Field>
                <div className="flex justify-end"><Button size="sm" onClick={() => void changePassword()} loading={busy} disabled={!currentPassword || !newPassword}>Change password</Button></div>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border-subtle px-4 py-3">
                <div><p className="text-sm font-medium text-text-primary">Session</p><p className="text-xs text-text-muted">Signed in as {ctx.me.email} · httpOnly cookie session</p></div>
                <Button variant="secondary" size="sm" onClick={() => void signOut()}><IconLogout size={15} /> Sign out</Button>
              </div>
            </>
          ) : null}
          {tab === "notifications" ? (
            <>
              {([
                ["emailNotifications", "Email notifications", "Mentions and invites by email (simulated)"],
                ["pushNotifications", "Push notifications", "In-app activity badges and toasts"],
                ["soundOnMessage", "Sound on new message", "Play a sound when a chat message arrives"],
                ["compactView", "Compact view", "Denser lists (preference stored on your profile)"],
              ] as const).map(([key, label, hint]) => (
                <div key={key} className="flex items-center justify-between gap-4 rounded-lg border border-border-subtle px-4 py-3">
                  <div><p className="text-sm font-medium text-text-primary">{label}</p><p className="text-xs text-text-muted">{hint}</p></div>
                  <Switch label={label} checked={prefs[key]} onChange={v => setPrefs(prev => ({ ...prev, [key]: v }))} />
                </div>
              ))}
              <div className="flex justify-end"><Button onClick={() => void savePrefs()} loading={busy}>Save preferences</Button></div>
            </>
          ) : null}
          {tab === "people" ? (
            peopleQ.loading && !peopleQ.data ? <ListSkeleton rows={6} /> : (
              <div className="flex flex-col gap-1">
                <p className="flex items-center gap-1.5 text-sm text-text-secondary"><IconUsers size={15} /> Everyone in this workspace ({(peopleQ.data ?? []).length})</p>
                {(peopleQ.data ?? []).map(u => (
                  <div key={u.id} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-bg-hover">
                    <Avatar name={u.name} id={u.id} size={34} presence={u.presence} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-text-primary">{u.name}{u.id === ctx.me.id ? " (you)" : ""}</p>
                      <p className="truncate text-xs text-text-muted">{u.title || u.email}{u.statusMessage ? ` · ${u.statusMessage}` : ""}</p>
                    </div>
                    <Pill tone="neutral">{u.presence}</Pill>
                    {u.id !== ctx.me.id ? <Button size="sm" variant="secondary" onClick={() => void ctx.openDm(u.id)}>Message</Button> : null}
                  </div>
                ))}
              </div>
            )
          ) : null}
          <p className="flex items-center gap-1.5 text-xs text-text-muted"><IconGear size={13} /> Settings are stored on your Teamspace profile and apply across devices.</p>
        </div>
      </div>
    </div>
  );
}
