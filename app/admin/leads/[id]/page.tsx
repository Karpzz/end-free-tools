"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { AdminLeadBreakdown } from "@/components/admin-lead-breakdown";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { StoredLead } from "@/lib/leads-store";

export default function AdminLeadDetailPage() {
  const params = useParams();
  const router = useRouter();
  const idParam = params.id;
  const id = typeof idParam === "string" ? idParam : Array.isArray(idParam) ? idParam[0] : "";

  const [lead, setLead] = useState<StoredLead | null>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "missing" | "unauthorized">(
    "loading",
  );

  const load = useCallback(async () => {
    if (!id) {
      setPhase("missing");
      return;
    }
    setPhase("loading");
    const r = await fetch(`/api/admin/leads/${encodeURIComponent(id)}`);
    if (r.status === 401) {
      setPhase("unauthorized");
      setLead(null);
      return;
    }
    if (r.status === 404) {
      setPhase("missing");
      setLead(null);
      return;
    }
    if (!r.ok) {
      setPhase("missing");
      setLead(null);
      return;
    }
    const data = (await r.json()) as { lead?: StoredLead };
    if (!data.lead) {
      setPhase("missing");
      setLead(null);
      return;
    }
    setLead(data.lead);
    setPhase("ready");
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (phase === "unauthorized") {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 md:px-6">
        <p className="text-muted-foreground text-sm">
          Session expired or not signed in. Return to the inbox to log in.
        </p>
        <Link
          href="/admin"
          className={cn(buttonVariants({ size: "sm" }), "mt-4 inline-flex")}
        >
          Back to inbox
        </Link>
      </div>
    );
  }

  if (phase === "loading") {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16 md:px-6">
        <p className="text-muted-foreground text-sm">Loading lead…</p>
      </div>
    );
  }

  if (phase === "missing" || !lead) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 md:px-6">
        <p className="font-medium text-foreground">Lead not found</p>
        <p className="mt-2 text-muted-foreground text-sm">
          It may have been removed or the link is wrong.
        </p>
        <Link
          href="/admin"
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "mt-6 inline-flex",
          )}
        >
          Back to inbox
        </Link>
      </div>
    );
  }

  const p = lead.payload;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 md:px-6 md:py-14">
      <div className="flex flex-wrap items-center gap-3 border-b border-border pb-6">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="-ml-2 font-normal text-muted-foreground"
          onClick={() => router.push("/admin")}
        >
          ← Inbox
        </Button>
      </div>

      <header className="mt-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <p className="text-muted-foreground text-xs uppercase tracking-wide">
            Lead detail
          </p>
          <h1 className="flex flex-wrap items-center gap-2 font-light text-2xl tracking-tight md:text-3xl">
            <span className="truncate">{p.businessName || "—"}</span>
            {lead.demo ? (
              <span className="shrink-0 rounded-full border border-border bg-muted/80 px-2 py-0.5 font-normal text-[10px] text-muted-foreground uppercase tracking-wide">
                Sample
              </span>
            ) : null}
          </h1>
          <p className="text-muted-foreground text-sm">
            {p.industry || "—"}
            {p.contactEmail?.trim() ? ` · ${p.contactEmail.trim()}` : ""}
          </p>
        </div>
        <time
          dateTime={lead.createdAt}
          className="shrink-0 text-muted-foreground text-sm tabular-nums"
        >
          {new Date(lead.createdAt).toLocaleString(undefined, {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </time>
      </header>

      <div className="mt-8 flex flex-wrap gap-x-8 gap-y-3 border-b border-border pb-6 text-sm">
        <div>
          <span className="text-muted-foreground text-xs uppercase tracking-wide">
            Lead id
          </span>
          <p className="break-all font-mono text-[13px] text-foreground">{lead.id}</p>
        </div>
        <div>
          <span className="text-muted-foreground text-xs uppercase tracking-wide">
            Submitted
          </span>
          <p className="tabular-nums text-foreground">
            {new Date(lead.createdAt).toLocaleString(undefined, {
              dateStyle: "full",
              timeStyle: "short",
            })}
          </p>
        </div>
        <div>
          <span className="text-muted-foreground text-xs uppercase tracking-wide">
            Source
          </span>
          <p className="text-foreground">{lead.source}</p>
        </div>
        {lead.demo ? (
          <div>
            <span className="text-muted-foreground text-xs uppercase tracking-wide">
              Row type
            </span>
            <p className="text-foreground">Sample data</p>
          </div>
        ) : null}
      </div>

      <div className="mt-8">
        <AdminLeadBreakdown payload={p} />
      </div>
    </div>
  );
}
