"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { StoredLead } from "@/lib/leads-store";

export default function AdminLeadsPage() {
  const [phase, setPhase] = useState<"checking" | "login" | "ready">("checking");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [leads, setLeads] = useState<StoredLead[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const refreshLeads = useCallback(async () => {
    setLoadError(null);
    const r = await fetch("/api/admin/leads");
    if (r.status === 401) {
      setPhase("login");
      setLeads([]);
      return;
    }
    if (!r.ok) {
      setLoadError("Could not load leads.");
      setPhase("ready");
      setLeads([]);
      return;
    }
    const data = (await r.json()) as { leads?: StoredLead[] };
    setLeads(Array.isArray(data.leads) ? data.leads : []);
    setPhase("ready");
  }, []);

  useEffect(() => {
    void refreshLeads();
  }, [refreshLeads]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    const r = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (!r.ok) {
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      setLoginError(j.error ?? "Login failed.");
      return;
    }
    setPassword("");
    await refreshLeads();
  }

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setPhase("login");
    setLeads([]);
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 md:px-6 md:py-14">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="text-muted-foreground text-xs uppercase tracking-wide">
            Internal
          </p>
          <h1 className="mt-1 font-light text-2xl tracking-tight md:text-3xl">
            Lead inbox
          </h1>
          <p className="mt-1 text-muted-foreground text-sm">
            Brief submissions from the clarifying wizard. Not linked in site
            navigation.
          </p>
        </div>
        {phase === "ready" ? (
          <Button type="button" variant="outline" size="sm" onClick={handleLogout}>
            Log out
          </Button>
        ) : null}
      </header>

      {phase === "checking" ? (
        <p className="mt-10 text-muted-foreground text-sm">Checking session…</p>
      ) : null}

      {phase === "login" ? (
        <div className="mt-10 max-w-md space-y-4">
          <form onSubmit={handleLogin} className="space-y-4 rounded-xl border border-border bg-card p-6 shadow-sm">
            <div>
              <label
                htmlFor="admin-password"
                className="block font-medium text-sm text-foreground"
              >
                Admin password
              </label>
              <input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={cn(
                  "mt-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none",
                  "focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40",
                )}
              />
            </div>
            {loginError ? (
              <p className="text-destructive text-sm">{loginError}</p>
            ) : null}
            <Button type="submit" size="sm">
              Sign in
            </Button>
          </form>
          <p className="text-muted-foreground text-xs leading-relaxed">
            Set <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">ADMIN_PASSWORD</code>{" "}
            and{" "}
            <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">ADMIN_SECRET</code>{" "}
            in your environment (see <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">.env.example</code>
            ).
          </p>
        </div>
      ) : null}

      {phase === "ready" ? (
        <div className="mt-10 space-y-4">
          {loadError ? (
            <p className="text-destructive text-sm">{loadError}</p>
          ) : null}

          {leads.length === 0 ? (
            <div className="space-y-2 text-muted-foreground text-sm leading-relaxed">
              <p>
                No leads yet. Submissions appear when someone completes the brief
                wizard and clicks Submit brief.
              </p>
              <p>
                Sample briefs appear automatically in development. In production,
                set{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">
                  ADMIN_INCLUDE_MOCK_LEADS=true
                </code>
                , or turn samples off anywhere with{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">
                  ADMIN_INCLUDE_MOCK_LEADS=false
                </code>
                .
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {leads.map((lead) => {
                const p = lead.payload;
                return (
                  <li
                    key={lead.id}
                    className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
                  >
                    <Link
                      href={`/admin/leads/${encodeURIComponent(lead.id)}`}
                      className="flex w-full flex-wrap items-start justify-between gap-3 px-4 py-4 text-left transition-colors hover:bg-muted/40"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="flex flex-wrap items-center gap-2 truncate font-medium text-foreground">
                          <span className="truncate">{p.businessName || "-"}</span>
                          {lead.demo ? (
                            <span className="shrink-0 rounded-full border border-border bg-muted/80 px-2 py-0.5 font-normal text-[10px] text-muted-foreground uppercase tracking-wide">
                              Sample
                            </span>
                          ) : null}
                        </p>
                        <p className="text-muted-foreground text-sm">
                          {p.industry || "-"}
                          {p.contactEmail?.trim()
                            ? ` · ${p.contactEmail.trim()}`
                            : ""}
                        </p>
                      </div>
                      <time
                        dateTime={lead.createdAt}
                        className="shrink-0 text-muted-foreground text-xs tabular-nums"
                      >
                        {new Date(lead.createdAt).toLocaleString(undefined, {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </time>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
