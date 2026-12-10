"use client";

import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  BadgeCheck,
  Building2,
  Check,
  FileText,
  Globe2,
  Library,
  Loader2,
  MapPin,
  Megaphone,
  ShieldCheck,
  Sparkles,
  Target,
  TextQuote,
  Users,
  Wrench,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { MockupGenerationAgentPanel } from "@/components/mockup-generation-agent-panel";
import { NichePickerModal } from "@/components/niche-picker-modal";
import { Button } from "@/components/ui/button";
import { nichePrefillToNicheScriptsForm } from "@/lib/niche-json-to-tool-forms";
import {
  clearNicheScriptsDraft,
  loadNicheScriptsDraft,
  NICHE_SCRIPTS_RESULT_KEY,
  nicheScriptsBriefReady,
  saveNicheScriptsDraft,
  type NicheScriptsInput,
  type NicheScriptsResult,
} from "@/lib/niche-scripts";
import { cn } from "@/lib/utils";

type Step = "niche" | "brief";

const GEN_STEPS = [
  { title: "Lock brief" },
  { title: "Match niche pack" },
  { title: "Write hooks" },
  { title: "Draft scripts" },
  { title: "Open pack" },
] as const;

const QUICK_NICHES = [
  { slug: "plumbing", label: "Plumbing" },
  { slug: "med-spa", label: "Med Spa" },
  { slug: "gym-fitness-center", label: "Gym" },
  { slug: "real-estate-agent", label: "Real Estate" },
  { slug: "saas-company", label: "SaaS" },
  { slug: "personal-trainer", label: "Personal Trainer" },
] as const;

const emptyForm = (): NicheScriptsInput => ({
  niche: "",
  nicheSlug: undefined,
  businessName: "",
  location: "",
  businessDescription: "",
  audience: "",
  customerProblem: "",
  uniqueAdvantage: "",
  services: "",
  offer: "",
  cta: "",
  brandVoice: "",
  contentGoal: "",
  website: "",
  instagram: "",
  proofNotes: "",
  scriptCount: 8,
});

function SectionHeader({
  icon: Icon,
  title,
  hint,
}: {
  icon: typeof Library;
  title: string;
  hint?: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/40 text-foreground">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 pt-0.5">
        <p className="text-sm font-medium tracking-tight">{title}</p>
        {hint ? (
          <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Divider({ label }: { label?: string }) {
  if (!label) {
    return (
      <div className="my-4 border-t border-border" role="separator" />
    );
  }
  return (
    <div className="my-4 flex items-center gap-3" role="separator">
      <div className="h-px flex-1 bg-border" />
      <span className="text-[10px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
        {label}
      </span>
      <div className="h-px flex-1 bg-border" />
    </div>
  );
}

function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      <span className="block text-sm font-medium">{label}</span>
      {hint ? (
        <span className="block text-[11px] text-muted-foreground">{hint}</span>
      ) : null}
      {children}
    </label>
  );
}

function IconField({
  icon,
  disabled,
  tall,
  children,
}: {
  icon: ReactNode;
  disabled?: boolean;
  tall?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex overflow-hidden rounded-lg border border-border bg-background transition-[border-color,box-shadow]",
        "focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/40",
        tall ? "items-stretch" : "items-center",
        disabled && "opacity-60",
      )}
    >
      <span
        className="flex w-11 shrink-0 items-center justify-center self-stretch border-r border-border text-muted-foreground"
        aria-hidden
      >
        {icon}
      </span>
      {children}
    </div>
  );
}

const fieldControl =
  "min-w-0 flex-1 bg-transparent px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed";

export function NicheScriptsTool() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("niche");
  const [form, setForm] = useState<NicheScriptsInput>(emptyForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nichePickerOpen, setNichePickerOpen] = useState(false);
  const [loadingSlug, setLoadingSlug] = useState<string | null>(null);
  const [niches, setNiches] = useState<{ slug: string; label: string }[]>([]);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);
  const [genAbort, setGenAbort] = useState<AbortController | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const resumeOnceRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/niches");
        const data = (await res.json()) as {
          niches?: { slug: string; label: string }[];
        };
        if (!cancelled && Array.isArray(data.niches)) {
          setNiches(data.niches);
        }
      } catch {
        /* optional */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!busy) return;
    const labels = [
      "Locking your business brief…",
      "Loading niche pack patterns…",
      "Writing scroll-stopping hooks…",
      "Drafting filmable scripts…",
      "Packaging the results…",
    ];
    setActiveStepIndex(0);
    setCompletedCount(0);
    setProgressLabel(labels[0]!);
    let i = 0;
    const id = window.setInterval(() => {
      i = Math.min(i + 1, GEN_STEPS.length - 2);
      setActiveStepIndex(i);
      setCompletedCount(i);
      setProgressLabel(labels[i] ?? labels[labels.length - 1]!);
    }, 2200);
    return () => window.clearInterval(id);
  }, [busy]);

  function update<K extends keyof NicheScriptsInput>(
    key: K,
    value: NicheScriptsInput[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  const brief = useMemo(() => nicheScriptsBriefReady(form), [form]);

  async function runGeneration(input: NicheScriptsInput) {
    const check = nicheScriptsBriefReady(input);
    if (!check.ok) {
      setError(`Finish the brief. Missing: ${check.missing.join(", ")}.`);
      setStep("brief");
      setBusy(false);
      saveNicheScriptsDraft({
        form: input,
        step: "brief",
        generating: false,
      });
      return;
    }

    const ac = new AbortController();
    setGenAbort(ac);
    setBusy(true);
    setStep("brief");
    setError(null);
    setForm(input);
    saveNicheScriptsDraft({ form: input, step: "brief", generating: true });

    try {
      const res = await fetch("/api/niche-scripts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...input,
          scriptCount: input.scriptCount ?? 8,
        }),
        signal: ac.signal,
      });
      const data = (await res.json()) as NicheScriptsResult & {
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Generation failed");
      setActiveStepIndex(GEN_STEPS.length - 1);
      setCompletedCount(GEN_STEPS.length);
      setProgressLabel("Opening your script pack…");
      sessionStorage.setItem(NICHE_SCRIPTS_RESULT_KEY, JSON.stringify(data));
      clearNicheScriptsDraft();
      router.push("/tools/niche-scripts/results");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Generation failed");
      setBusy(false);
      setGenAbort(null);
      setActiveStepIndex(0);
      setCompletedCount(0);
      setProgressLabel(null);
      saveNicheScriptsDraft({
        form: input,
        step: "brief",
        generating: false,
      });
    }
  }

  function cancelGeneration() {
    genAbort?.abort();
    setGenAbort(null);
    setBusy(false);
    setActiveStepIndex(0);
    setCompletedCount(0);
    setProgressLabel(null);
    setStep("brief");
    saveNicheScriptsDraft({ form, step: "brief", generating: false });
  }

  useEffect(() => {
    const draft = loadNicheScriptsDraft();
    if (draft?.form) {
      const restored: NicheScriptsInput = { ...emptyForm(), ...draft.form };
      setForm(restored);
      setStep(draft.step === "brief" || draft.generating ? "brief" : "niche");
      if (
        draft.generating &&
        !resumeOnceRef.current &&
        nicheScriptsBriefReady(restored).ok
      ) {
        resumeOnceRef.current = true;
        setBusy(true);
        void runGeneration(restored);
      }
    }
    setHydrated(true);
    // Resume at most once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveNicheScriptsDraft({ form, step, generating: busy });
  }, [form, step, busy, hydrated]);

  async function onPickNiche(slug: string, item: { label: string }) {
    setLoadingSlug(slug);
    setError(null);
    try {
      const res = await fetch(`/api/niches/${encodeURIComponent(slug)}`);
      const json = await res.json();
      if (!res.ok) {
        throw new Error(
          (json as { error?: string }).error || "Could not load niche pack",
        );
      }
      setForm((prev) => {
        const next = nichePrefillToNicheScriptsForm(json, prev, slug);
        if (!next.niche.trim()) next.niche = item.label;
        return next;
      });
      setNichePickerOpen(false);
      setStep("brief");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load niche");
    } finally {
      setLoadingSlug(null);
    }
  }

  function continueToBrief() {
    if (!form.nicheSlug?.trim()) {
      setError("Pick a niche pack first so we can curate the brief.");
      setNichePickerOpen(true);
      return;
    }
    setError(null);
    setStep("brief");
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    await runGeneration(form);
  }

  if (!hydrated) {
    return (
      <div className="mx-auto flex min-h-[min(420px,calc(100dvh-8rem))] w-full max-w-2xl items-center justify-center px-1">
        <Loader2
          className="size-5 animate-spin text-muted-foreground"
          aria-label="Restoring session"
        />
      </div>
    );
  }

  if (busy) {
    const previewBase =
      form.businessName.trim().toLowerCase().replace(/\s+/g, "-") ||
      form.nicheSlug ||
      "niche";
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center px-1 py-8 md:py-10">
        <div className="mb-6 w-full">
          <button
            type="button"
            onClick={cancelGeneration}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            Back to brief
          </button>
        </div>
        <div className="flex min-h-[min(520px,calc(100dvh-8rem))] w-full flex-col items-center justify-center gap-6 py-8">
          <MockupGenerationAgentPanel
            mode="generating"
            steps={GEN_STEPS}
            jobHeadline={`Write ${form.scriptCount ?? 8} niche scripts`}
            statusBusyLabel="Writing"
            agentTitle="Script Agent"
            previewFile={`${previewBase}.scripts.json`}
            modelLabel="AI"
            providerLabel="Anthropic"
            framesLabel={`${form.scriptCount ?? 8} scripts`}
            qualityLabel={form.niche || form.nicheSlug || "niche pack"}
            navTabs={[
              { id: "niche", label: "Niche" },
              { id: "brief", label: "Brief" },
              { id: "scripts", label: "Scripts", active: true },
            ]}
            closeHref="/tools/niche-scripts"
            activeStepIndex={activeStepIndex}
            completedCount={completedCount}
            progressLabel={progressLabel}
          />
          <p className="max-w-sm text-center text-xs text-muted-foreground">
            Using your curated brief plus the{" "}
            <span className="font-medium text-foreground">
              {form.niche || form.nicheSlug}
            </span>{" "}
            pack. This usually takes under a minute.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex w-full flex-col items-center px-1",
        step === "niche"
          ? "min-h-[calc(100dvh-5.5rem)] justify-center py-10"
          : "py-8 md:py-10",
      )}
    >
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center">
        <div className="mb-6 w-full text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-background/80 px-3 py-1.5 text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase shadow-sm">
            <Image
              src="/icon-512.png?v=mi-1"
              alt=""
              width={16}
              height={16}
              className="size-4 rounded-sm object-cover"
              unoptimized
              aria-hidden
            />
            Niche Scripts
          </div>
          <h1 className="text-balance text-3xl font-light tracking-tight md:text-4xl">
            Niche Scripts
          </h1>
          <p className="mx-auto mt-2 max-w-md text-pretty text-sm leading-relaxed text-muted-foreground">
            Curate the business brief first. Scripts only run when the pack,
            audience, problem, and offer are locked.
          </p>
        </div>

        <div className="mb-5 flex w-full items-center justify-center gap-2 text-[11px] font-medium text-muted-foreground">
          <span
            className={cn(
              "rounded-md border px-2 py-1",
              step === "niche"
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-background",
            )}
          >
            1 · Niche
          </span>
          <span aria-hidden className="opacity-40">
            →
          </span>
          <span
            className={cn(
              "rounded-md border px-2 py-1",
              step === "brief"
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-background",
            )}
          >
            2 · Business brief
          </span>
          <span aria-hidden className="opacity-40">
            →
          </span>
          <span className="rounded-md border border-border bg-background px-2 py-1">
            3 · Scripts
          </span>
        </div>

        <form onSubmit={onSubmit} className="w-full space-y-4">
          {step === "niche" ? (
            <div className="rounded-2xl border border-border bg-card p-4 shadow-sm md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <SectionHeader
                  icon={Library}
                  title="Choose a niche pack"
                  hint="We preload audience, services, and CTA from this pack."
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="font-normal"
                  onClick={() => setNichePickerOpen(true)}
                >
                  <Library className="size-3.5" aria-hidden />
                  {form.nicheSlug ? "Change niche" : "Browse all"}
                </Button>
              </div>

              <Divider label="Quick picks" />

              <div className="flex flex-wrap gap-2">
                {QUICK_NICHES.map((n) => {
                  const active = form.nicheSlug === n.slug;
                  return (
                    <button
                      key={n.slug}
                      type="button"
                      disabled={!!loadingSlug}
                      onClick={() => void onPickNiche(n.slug, n)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition",
                        active
                          ? "border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                          : "border-border bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                      )}
                    >
                      {active ? <Check className="size-3" aria-hidden /> : null}
                      {n.label}
                    </button>
                  );
                })}
              </div>

              {form.nicheSlug ? (
                <button
                  type="button"
                  onClick={() => setNichePickerOpen(true)}
                  className="mt-4 flex w-full items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/[0.06] px-3.5 py-3 text-left transition hover:bg-emerald-500/10"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">
                      {form.niche || form.nicheSlug}
                    </span>
                    <span className="mt-0.5 block font-mono text-[11px] text-muted-foreground">
                      {form.nicheSlug}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] text-muted-foreground">
                    Change
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setNichePickerOpen(true)}
                  className="mt-4 flex w-full items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-muted/20 px-3.5 py-3 text-left text-sm text-foreground transition hover:border-foreground/30 hover:bg-muted/40"
                >
                  <span>Pick a niche, then review the brief before scripts generate.</span>
                  <span className="shrink-0 font-medium">Select</span>
                </button>
              )}

              <div className="mt-4 flex justify-end border-t border-border pt-4">
                <Button
                  type="button"
                  className="rounded-full"
                  disabled={!!loadingSlug}
                  onClick={() => {
                    if (!form.nicheSlug) {
                      setNichePickerOpen(true);
                      return;
                    }
                    continueToBrief();
                  }}
                >
                  {loadingSlug ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : null}
                  Curate business brief
                  <ArrowRight className="size-3.5" aria-hidden />
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl border border-border bg-card p-4 shadow-sm md:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setStep("niche")}
                    className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  >
                    <ArrowLeft className="size-3.5" aria-hidden />
                    Niche
                  </button>
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                    <Library className="size-3" aria-hidden />
                    {form.niche || form.nicheSlug}
                  </p>
                </div>

                <Divider label="Business" />
                <div className="mt-4">
                  <SectionHeader
                    icon={Building2}
                    title="Business basics"
                    hint="Who is on camera and where they operate."
                  />
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <Field label="Business name" hint="Required">
                      <IconField
                        icon={<Building2 className="size-4" />}
                        disabled={busy}
                      >
                        <input
                          className={cn(fieldControl, "h-9")}
                          value={form.businessName}
                          disabled={busy}
                          onChange={(e) => update("businessName", e.target.value)}
                          placeholder="On-camera name"
                        />
                      </IconField>
                    </Field>
                    <Field label="Location / market" hint="Required">
                      <IconField icon={<MapPin className="size-4" />} disabled={busy}>
                        <input
                          className={cn(fieldControl, "h-9")}
                          value={form.location}
                          disabled={busy}
                          onChange={(e) => update("location", e.target.value)}
                          placeholder="City, region, or online"
                        />
                      </IconField>
                    </Field>
                    <Field
                      label="What you do"
                      hint="Plain-language description"
                      className="sm:col-span-2"
                    >
                      <IconField
                        icon={<FileText className="size-4" />}
                        disabled={busy}
                        tall
                      >
                        <textarea
                          className={cn(fieldControl, "min-h-[72px] resize-y py-2")}
                          value={form.businessDescription ?? ""}
                          disabled={busy}
                          rows={3}
                          onChange={(e) =>
                            update("businessDescription", e.target.value)
                          }
                          placeholder="Fast emergency plumbing for homeowners and landlords"
                        />
                      </IconField>
                    </Field>
                  </div>
                </div>

                <Divider label="Audience" />
                <div className="mt-4">
                  <SectionHeader
                    icon={Users}
                    title="Audience & angle"
                    hint="Who they speak to, what hurts, and why they win."
                  />
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <Field
                      label="Ideal customer"
                      hint="Required"
                      className="sm:col-span-2"
                    >
                      <IconField icon={<Users className="size-4" />} disabled={busy} tall>
                        <textarea
                          className={cn(fieldControl, "min-h-[72px] resize-y py-2")}
                          value={form.audience ?? ""}
                          disabled={busy}
                          rows={2}
                          onChange={(e) => update("audience", e.target.value)}
                          placeholder="Who should feel spoken to"
                        />
                      </IconField>
                    </Field>
                    <Field
                      label="Customer problem"
                      hint="Required"
                      className="sm:col-span-2"
                    >
                      <IconField icon={<Target className="size-4" />} disabled={busy} tall>
                        <textarea
                          className={cn(fieldControl, "min-h-[72px] resize-y py-2")}
                          value={form.customerProblem ?? ""}
                          disabled={busy}
                          rows={2}
                          onChange={(e) =>
                            update("customerProblem", e.target.value)
                          }
                          placeholder="What pain makes them stop scrolling"
                        />
                      </IconField>
                    </Field>
                    <Field
                      label="Why you"
                      hint="Differentiator"
                      className="sm:col-span-2"
                    >
                      <IconField
                        icon={<BadgeCheck className="size-4" />}
                        disabled={busy}
                        tall
                      >
                        <textarea
                          className={cn(fieldControl, "min-h-[72px] resize-y py-2")}
                          value={form.uniqueAdvantage ?? ""}
                          disabled={busy}
                          rows={2}
                          onChange={(e) =>
                            update("uniqueAdvantage", e.target.value)
                          }
                          placeholder="Licensed, same-day, honest pricing"
                        />
                      </IconField>
                    </Field>
                  </div>
                </div>

                <Divider label="Offer" />
                <div className="mt-4">
                  <SectionHeader
                    icon={Megaphone}
                    title="Offer & CTA"
                    hint="What they sell and what the viewer should do next."
                  />
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <Field
                      label="Services"
                      hint="One per line"
                      className="sm:col-span-2"
                    >
                      <IconField icon={<Wrench className="size-4" />} disabled={busy} tall>
                        <textarea
                          className={cn(fieldControl, "min-h-[88px] resize-y py-2")}
                          value={form.services ?? ""}
                          disabled={busy}
                          rows={4}
                          onChange={(e) => update("services", e.target.value)}
                          placeholder={"Emergency Plumbing\nDrain Cleaning"}
                        />
                      </IconField>
                    </Field>
                    <Field label="Offer / promo" hint="Required with services">
                      <IconField
                        icon={<Megaphone className="size-4" />}
                        disabled={busy}
                      >
                        <input
                          className={cn(fieldControl, "h-9")}
                          value={form.offer ?? ""}
                          disabled={busy}
                          onChange={(e) => update("offer", e.target.value)}
                          placeholder="Free estimate, first visit discount"
                        />
                      </IconField>
                    </Field>
                    <Field label="CTA" hint="Required with goal">
                      <IconField
                        icon={<TextQuote className="size-4" />}
                        disabled={busy}
                      >
                        <input
                          className={cn(fieldControl, "h-9")}
                          value={form.cta ?? ""}
                          disabled={busy}
                          onChange={(e) => update("cta", e.target.value)}
                          placeholder="Call now / Book online"
                        />
                      </IconField>
                    </Field>
                    <Field label="Content goal">
                      <IconField icon={<Target className="size-4" />} disabled={busy}>
                        <input
                          className={cn(fieldControl, "h-9")}
                          value={form.contentGoal ?? ""}
                          disabled={busy}
                          onChange={(e) => update("contentGoal", e.target.value)}
                          placeholder="Service calls, bookings, DMs"
                        />
                      </IconField>
                    </Field>
                    <Field label="Brand voice">
                      <IconField
                        icon={<Sparkles className="size-4" />}
                        disabled={busy}
                      >
                        <input
                          className={cn(fieldControl, "h-9")}
                          value={form.brandVoice ?? ""}
                          disabled={busy}
                          onChange={(e) => update("brandVoice", e.target.value)}
                          placeholder="Calm, direct, trustworthy"
                        />
                      </IconField>
                    </Field>
                  </div>
                </div>

                <Divider label="Evidence" />
                <div className="mt-4">
                  <SectionHeader
                    icon={BadgeCheck}
                    title="Public proof"
                    hint="Optional links and approved claims scripts are allowed to use."
                  />
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <Field label="Website">
                      <IconField icon={<Globe2 className="size-4" />} disabled={busy}>
                        <input
                          className={cn(fieldControl, "h-9")}
                          value={form.website ?? ""}
                          disabled={busy}
                          onChange={(e) => update("website", e.target.value)}
                          placeholder="https://"
                        />
                      </IconField>
                    </Field>
                    <Field label="Instagram">
                      <IconField icon={<AtSign className="size-4" />} disabled={busy}>
                        <input
                          className={cn(fieldControl, "h-9")}
                          value={form.instagram ?? ""}
                          disabled={busy}
                          onChange={(e) => update("instagram", e.target.value)}
                          placeholder="@handle or URL"
                        />
                      </IconField>
                    </Field>
                    <Field
                      label="Approved proof"
                      hint="Only numbers/claims scripts may use"
                      className="sm:col-span-2"
                    >
                      <IconField
                        icon={<ShieldCheck className="size-4" />}
                        disabled={busy}
                        tall
                      >
                        <textarea
                          className={cn(fieldControl, "min-h-[72px] resize-y py-2")}
                          value={form.proofNotes ?? ""}
                          disabled={busy}
                          rows={2}
                          onChange={(e) => update("proofNotes", e.target.value)}
                          placeholder="4.9 Google rating, 2-hour response window"
                        />
                      </IconField>
                    </Field>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-sm md:px-5">
                <div className="min-w-0">
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <TextQuote className="size-3.5" aria-hidden />
                    Scripts
                    <select
                      value={form.scriptCount ?? 8}
                      disabled={busy}
                      onChange={(e) =>
                        update("scriptCount", Number(e.target.value))
                      }
                      className="h-8 rounded-lg border border-border bg-background px-2 text-sm text-foreground"
                    >
                      {[6, 7, 8, 9, 10].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                  {!brief.ok ? (
                    <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-400">
                      Still need: {brief.missing.join(", ")}
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Brief looks complete. AI will use this over generic pack
                      samples.
                    </p>
                  )}
                </div>
                <Button
                  type="submit"
                  className="rounded-full"
                  disabled={busy || !brief.ok}
                >
                  {busy ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <TextQuote className="size-3.5" aria-hidden />
                  )}
                  {busy ? "Writing scripts…" : "Generate scripts"}
                </Button>
              </div>
            </div>
          )}

          {error ? (
            <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </form>
      </div>

      <NichePickerModal
        open={nichePickerOpen}
        onClose={() => setNichePickerOpen(false)}
        onPick={onPickNiche}
        loadingSlug={loadingSlug}
        items={niches.length ? niches : undefined}
        title="Choose a niche pack"
        description="We curate audience, problem, services, CTA, and voice from the pack. You edit anything that is not yours before generate."
      />
    </div>
  );
}
