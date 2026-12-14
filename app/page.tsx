"use client";
import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api-client";
import type { PublicUser } from "@/lib/domain/types";
import { AppShell } from "@/components/views/AppShell";
import { AuthScreens } from "@/components/views/AuthScreens";
import { Spinner } from "@/components/ui/primitives";
import { IconLogo } from "@/components/icons";

export default function HomePage() {
  const [user, setUser] = useState<PublicUser | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await apiGet<{ user: PublicUser | null }>("/api/auth/me");
        if (!cancelled) setUser(r.user);
      } catch { if (!cancelled) setUser(null); }
    })();
    return () => { cancelled = true; };
  }, []);
  if (user === undefined) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-bg-app">
        <IconLogo size={44} />
        <Spinner size={26} />
        <p className="text-sm text-text-secondary">Loading Teamspace…</p>
      </div>
    );
  }
  if (!user) return <AuthScreens onAuthed={setUser} />;
  return <AppShell user={user} onUserChange={setUser} onLogout={() => setUser(null)} />;
}
