"use client";
import { useState, type FormEvent } from "react";
import { apiPost } from "@/lib/api-client";
import type { PublicUser } from "@/lib/domain/types";
import { Button, Field, Input } from "@/components/ui/primitives";
import { IconLogo } from "@/components/icons";

export function AuthScreens({ onAuthed }: { onAuthed: (u: PublicUser) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null); setBusy(true);
    try {
      const user = mode === "login"
        ? await apiPost<PublicUser>("/api/auth/login", { email, password })
        : await apiPost<PublicUser>("/api/auth/register", { name, email, password });
      onAuthed(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally { setBusy(false); }
  }
  function fillDemo() { setMode("login"); setEmail("maya@northwind.example.test"); setPassword("Demo1234!"); setError(null); }

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg-app p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <IconLogo size={52} />
          <h1 className="text-2xl font-bold text-text-primary">Teamspace</h1>
          <p className="max-w-sm text-sm text-text-secondary">
            Chat, teams, meetings, files and approvals in one fictional workspace.
            Independent reference implementation — not affiliated with any real product.
          </p>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-4 rounded-xl border border-border-subtle bg-bg-panel p-6 shadow-[var(--shadow-menu)]">
          <div className="flex gap-1 rounded-lg bg-bg-hover p-1" role="tablist" aria-label="Sign in or register">
            {(["login", "register"] as const).map(m => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(null); }}
                className={`flex-1 rounded-md py-1.5 text-sm font-medium capitalize transition-colors ${mode === m ? "bg-bg-panel text-text-primary shadow-sm" : "text-text-secondary hover:text-text-primary"}`}>
                {m === "login" ? "Sign in" : "Register"}
              </button>
            ))}
          </div>
          {mode === "register" ? (
            <Field label="Full name" htmlFor="auth-name">
              <Input id="auth-name" value={name} onChange={e => setName(e.target.value)} placeholder="Alex Rivera" autoComplete="name" required />
            </Field>
          ) : null}
          <Field label="Email" htmlFor="auth-email">
            <Input id="auth-email" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.example.test" autoComplete="email" required />
          </Field>
          <Field label="Password" htmlFor="auth-password" hint={mode === "register" ? "At least 8 characters with a letter and a number." : undefined}>
            <Input id="auth-password" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} required />
          </Field>
          {error ? <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">{error}</p> : null}
          <Button type="submit" size="lg" loading={busy} className="w-full">{mode === "login" ? "Sign in" : "Create account"}</Button>
          <button type="button" onClick={fillDemo} className="text-sm font-medium text-accent hover:underline">
            Use the demo account (maya@northwind.example.test)
          </button>
          <p className="text-center text-xs text-text-muted">Demo password: Demo1234! — all data is fictional and seeded locally.</p>
        </form>
      </div>
    </div>
  );
}
