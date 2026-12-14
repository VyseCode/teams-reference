"use client";
import { useMemo, useState } from "react";
import { apiGet } from "@/lib/api-client";
import { useLiveQuery } from "@/lib/hooks";
import { Avatar, Button, EmptyState, ErrorState, Pill } from "@/components/ui/primitives";
import { IconCalendar, IconVideo } from "@/components/icons";
import type { ShellCtx } from "./AppShell";
import { ListSkeleton, PaneHeader } from "./AppShell";
import { MeetingCard, type MeetingDTO } from "./MeetingCard";

export function CalendarView({ ctx }: { ctx: ShellCtx }) {
  const [offsetDays, setOffsetDays] = useState(0);
  const range = useMemo(() => {
    const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() + offsetDays);
    const end = new Date(start); end.setDate(end.getDate() + 7);
    return { from: start.toISOString(), to: end.toISOString(), start };
  }, [offsetDays]);
  const calQ = useLiveQuery(() => apiGet<MeetingDTO[]>(`/api/calendar?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}&limit=100`), [range.from], 20000);
  const meetings = useMemo(() => calQ.data ?? [], [calQ.data]);

  const byDay = useMemo(() => {
    const map = new Map<string, MeetingDTO[]>();
    for (let i = 0; i < 7; i++) {
      const d = new Date(range.start); d.setDate(d.getDate() + i);
      map.set(d.toISOString().slice(0, 10), []);
    }
    for (const m of meetings) {
      const key = m.startsAt.slice(0, 10);
      if (map.has(key)) map.get(key)?.push(m);
    }
    return [...map.entries()];
  }, [meetings, range.start]);

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-bg-panel">
      <PaneHeader title="Calendar" subtitle="Your meetings for the next 7 days" actions={
        <div className="flex gap-1.5">
          <Button size="sm" variant="secondary" onClick={() => setOffsetDays(v => Math.max(0, v - 7))} disabled={offsetDays === 0}>Previous week</Button>
          <Button size="sm" variant="secondary" onClick={() => setOffsetDays(v => v + 7)}>Next week</Button>
          <Button size="sm" onClick={() => ctx.navigate({ section: "calls" })}>Schedule meeting</Button>
        </div>
      } />
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {calQ.loading && !calQ.data ? <ListSkeleton rows={6} /> : calQ.error && !calQ.data ? <ErrorState message={calQ.error} onRetry={calQ.refresh} />
        : meetings.length === 0 ? (
          <EmptyState icon={<IconCalendar size={44} />} title="No meetings this week" body="Schedule a meeting from the Calls tab and it will appear here." action={<Button size="sm" onClick={() => ctx.navigate({ section: "calls" })}>Schedule a meeting</Button>} />
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-6">
            {byDay.map(([day, items]) => (
              <section key={day} aria-label={day}>
                <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-text-primary">
                  {new Date(`${day}T12:00:00`).toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" })}
                  <Pill tone="neutral">{items.length} meeting{items.length === 1 ? "" : "s"}</Pill>
                </h2>
                {items.length === 0 ? <p className="rounded-lg border border-dashed border-border-subtle px-4 py-3 text-sm text-text-muted">Nothing scheduled.</p>
                : <div className="flex flex-col gap-2">{items.map(m => <MeetingCard key={m.id} ctx={ctx} meeting={m} onChanged={calQ.refresh} />)}</div>}
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
export { Avatar as _AvatarCal, IconVideo as _IconVideoCal };
