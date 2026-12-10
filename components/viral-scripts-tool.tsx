"use client";

import {
  Building2,
  Check,
  FileUp,
  Globe,
  MapPin,
  Megaphone,
  Tags,
  Video,
  X,
  type LucideIcon,
} from "lucide-react";
import { SiInstagram, SiTelegram } from "react-icons/si";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  isValidElement,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ComponentType,
  type DragEvent,
  type ReactNode,
} from "react";

import { MockupGenerationAgentPanel } from "@/components/mockup-generation-agent-panel";
import { NichePickerModal } from "@/components/niche-picker-modal";
import { Button } from "@/components/ui/button";
import { nichePrefillToViralScriptsForm } from "@/lib/niche-json-to-tool-forms";
import {
  importResearchFromFile,
  loadLastCompetitorResearchFromSession,
  type ImportedResearch,
} from "@/lib/research-brief-import";
import {
  VIRAL_SCRIPTS_RESULT_KEY,
  type ViralScriptsInput,
} from "@/lib/viral-scripts";
import {
  saveProgressivePayload,
  type ViralScriptsProgressivePayload,
} from "@/lib/viral-scripts-progressive";
import { cn } from "@/lib/utils";

const STEPS = [
  { title: "Fetch public evidence" },
  { title: "Lock strategy spine" },
  { title: "Open progressive pack" },
] as const;

const FINAL_HOLD_MS = 700;

const emptyForm: ViralScriptsInput = {
  businessName: "",
  niche: "",
  location: "",
  audience: "",
  offer: "",
  brandVoice: "",
  contentGoal: "leads",
  platforms: "Instagram, TikTok, YouTube",
  postingCapacity: "AI picks optimal",
  useOperatorPlaybook: true,
  seedAngles: "",
  researchBrief: "",
  telegramCta: "",
  website: "",
  youtube: "",
  instagram: "",
};

function Label({ children }: { children: React.ReactNode }) {
  return (
    <span className="block text-sm font-medium text-foreground">{children}</span>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="mt-1 text-xs text-muted-foreground">{children}</p>;
}

function IconFieldShell({
  icon,
  disabled,
  children,
}: {
  icon: LucideIcon | ComponentType<{ className?: string }> | ReactNode;
  disabled?: boolean;
  children: ReactNode;
}) {
  let iconNode: ReactNode;
  if (isValidElement(icon)) {
    iconNode = icon;
  } else {
    const Icon = icon as ComponentType<{
      className?: string;
      strokeWidth?: number;
    }>;
    iconNode = <Icon className="size-4" strokeWidth={2} />;
  }

  return (
    <div
      className={cn(
        "mt-1.5 flex items-center rounded-lg border border-border bg-background transition-[border-color,box-shadow]",
        "focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/40",
        disabled && "opacity-50",
      )}
    >
      <span
        className="flex shrink-0 items-center justify-center self-stretch border-r border-border px-3 text-muted-foreground"
        aria-hidden
      >
        {iconNode}
      </span>
      {children}
    </div>
  );
}

function IconInput({
  icon,
  className,
  disabled,
  ...props
}: ComponentProps<"input"> & {
  icon: LucideIcon | ComponentType<{ className?: string }> | ReactNode;
}) {
  return (
    <IconFieldShell icon={icon} disabled={disabled}>
      <input
        className={cn(
          "min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-foreground outline-none",
          "placeholder:text-muted-foreground disabled:cursor-not-allowed",
          className,
        )}
        disabled={disabled}
        {...props}
      />
    </IconFieldShell>
  );
}

function FieldArea({
  className,
  ...props
}: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "mt-1.5 min-h-[88px] w-full resize-y rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none",
        "placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40",
        "disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

const FORM_STEPS = [
  { id: 1 as const, label: "Brief" },
  { id: 2 as const, label: "Channels" },
];

export function ViralScriptsTool() {
  const router = useRouter();
  const [form, setForm] = useState<ViralScriptsInput>(emptyForm);
  const [formStep, setFormStep] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completedCount, setCompletedCount] = useState(0);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [apiDone, setApiDone] = useState(false);
  const [progressPercent, setProgressPercent] = useState<number | null>(null);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);
  const [researchLabel, setResearchLabel] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [hasSessionResearch, setHasSessionResearch] = useState(false);
  const [nichePickerOpen, setNichePickerOpen] = useState(false);
  const [nicheLoadingSlug, setNicheLoadingSlug] = useState<string | null>(null);
  const [nicheApplyError, setNicheApplyError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const progressiveRef = useRef<ViralScriptsProgressivePayload | null>(null);
  const navigatedRef = useRef(false);
  const formSnapshotRef = useRef(form);

  async function applyNicheSlug(slug: string) {
    setNicheApplyError(null);
    setNicheLoadingSlug(slug);
    try {
      const r = await fetch(`/api/niches/${encodeURIComponent(slug)}`);
      if (!r.ok) throw new Error("bad response");
      const json: unknown = await r.json();
      setForm((prev) => nichePrefillToViralScriptsForm(json, prev));
      setError(null);
      setNichePickerOpen(false);
    } catch {
      setNicheApplyError("Could not load that niche. Try again.");
    } finally {
      setNicheLoadingSlug(null);
    }
  }

  const briefReady =
    form.businessName.trim().length > 1 &&
    form.niche.trim().length > 1 &&
    form.location.trim().length > 1;

  const canSubmit = briefReady && !loading;

  const update = <K extends keyof ViralScriptsInput>(
    key: K,
    value: ViralScriptsInput[K],
  ) => setForm((prev) => ({ ...prev, [key]: value }));

  const applyImportedResearch = (imported: ImportedResearch) => {
    setForm((prev) => {
      const a = imported.autofill;
      return {
        ...prev,
        researchBrief: imported.briefText,
        businessName: a.businessName?.trim() || prev.businessName,
        niche: a.niche?.trim() || prev.niche,
        location: a.location?.trim() || prev.location,
        audience: a.audience?.trim() || prev.audience,
        offer: a.offer?.trim() || prev.offer,
        brandVoice: a.brandVoice?.trim() || prev.brandVoice,
        contentGoal: a.contentGoal?.trim() || prev.contentGoal,
        platforms: a.platforms?.trim() || prev.platforms,
        website: a.website?.trim() || prev.website,
        telegramCta: a.telegramCta?.trim() || prev.telegramCta,
        youtube: a.youtube?.trim() || prev.youtube,
        instagram: a.instagram?.trim() || prev.instagram,
        seedAngles: a.seedAngles?.trim() || prev.seedAngles,
      };
    });
    setResearchLabel(imported.label);
    setError(null);
  };

  const clearResearch = () => {
    setForm((prev) => ({
      ...prev,
      researchBrief: "",
      seedAngles: "",
    }));
    setResearchLabel(null);
  };

  const handleResearchFile = async (file: File | null | undefined) => {
    if (!file) return;
    try {
      const imported = await importResearchFromFile(file);
      applyImportedResearch(imported);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not import research file.",
      );
    }
  };

  const onDropResearch = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    void handleResearchFile(file);
  };

  useEffect(() => {
    const imported = loadLastCompetitorResearchFromSession();
    setHasSessionResearch(Boolean(imported));
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("importResearch") === "1" && imported) {
        applyImportedResearch(imported);
        setFormStep(2);
        router.replace("/tools/viral-scripts", { scroll: false });
      }
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goToResults = () => {
    const progressive = progressiveRef.current;
    if (!progressive || navigatedRef.current) return;
    navigatedRef.current = true;
    saveProgressivePayload(progressive);
    try {
      sessionStorage.setItem(
        VIRAL_SCRIPTS_RESULT_KEY,
        JSON.stringify({
          form: progressive.form,
          result: progressive.result,
        }),
      );
    } catch {
      /* ignore */
    }
    const go = () => router.push("/tools/viral-scripts/results");
    if (
      typeof document !== "undefined" &&
      typeof document.startViewTransition === "function"
    ) {
      document.startViewTransition(go);
    } else {
      go();
    }
  };

  useEffect(() => {
    if (!loading || !apiDone) return;
    if (!progressiveRef.current) return;
    const t = window.setTimeout(() => goToResults(), FINAL_HOLD_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiDone, loading]);

  const run = async () => {
    if (!canSubmit) return;
    formSnapshotRef.current = form;
    progressiveRef.current = null;
    navigatedRef.current = false;
    setApiDone(false);
    setCompletedCount(0);
    setActiveStepIndex(0);
    setProgressPercent(4);
    setProgressLabel("Fetching public evidence...");
    setError(null);
    setLoading(true);

    try {
      setActiveStepIndex(0);
      setCompletedCount(0);
      const res = await fetch("/api/viral-scripts/spine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        payload?: ViralScriptsProgressivePayload;
      } | null;
      if (!res.ok || !data?.payload) {
        throw new Error(data?.error || "Could not lock strategy spine.");
      }

      setProgressPercent(72);
      setProgressLabel("Strategy spine locked");
      setActiveStepIndex(1);
      setCompletedCount(2);

      progressiveRef.current = data.payload;
      setProgressPercent(100);
      setProgressLabel("Opening pack - chapters generate in the background");
      setCompletedCount(STEPS.length);
      setActiveStepIndex(STEPS.length - 1);
      setApiDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setLoading(false);
      setCompletedCount(0);
      setActiveStepIndex(0);
      setProgressPercent(null);
      setProgressLabel(null);
      setApiDone(false);
      progressiveRef.current = null;
    }
  };

  if (loading) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col">
        <div className="mb-6">
          <Link
            href="/tools"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            <span aria-hidden>←</span>
            All Tools
          </Link>
        </div>
        <div className="flex min-h-[min(520px,calc(100dvh-8rem))] flex-col items-center justify-center gap-6 py-8">
          <MockupGenerationAgentPanel
            mode="generating"
            steps={STEPS}
            jobHeadline="Lock strategy spine"
            statusBusyLabel="Locking"
            agentTitle="Script Agent"
            previewFile={`${form.businessName.trim().toLowerCase().replace(/\s+/g, "-") || "pack"}.spine.json`}
            modelLabel="Claude Opus 5.5"
            providerLabel="Anthropic"
            framesLabel={`${STEPS.length} passes`}
            qualityLabel="spine-first"
            navTabs={[
              { id: "brief", label: "Brief" },
              { id: "spine", label: "Spine", active: true },
              { id: "chapters", label: "Chapters" },
            ]}
            closeHref="/tools"
            activeStepIndex={activeStepIndex}
            completedCount={completedCount}
            progressPercent={progressPercent}
            progressLabel={progressLabel}
          />
          <p className="max-w-sm text-center text-xs text-muted-foreground">
            We lock voice, CTA, and platforms first so every page stays on-brief.
            Chapters then generate in the results view.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-8">
      <div className="pb-1">
        <Link
          href="/tools"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          <span aria-hidden>←</span>
          All Tools
        </Link>
      </div>

      <form
        className="rounded-xl border border-border bg-card shadow"
        onSubmit={(e) => {
          e.preventDefault();
          if (formStep === 1) {
            if (!briefReady) {
              setError("Add business name, niche, and market to continue.");
              return;
            }
            setError(null);
            setFormStep(2);
            return;
          }
          void run();
        }}
      >
        <div className="border-b border-border px-5 py-4 md:px-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Free tool
              </p>
              <h1 className="mt-1 text-xl font-light tracking-tight md:text-2xl">
                Viral Script & Ideation
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {formStep === 1
                  ? "Step 1 of 2 - who you are and what the content is for"
                  : "Step 2 of 2 - optional channels and research to ground the pack"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="font-normal"
                disabled={loading}
                onClick={() => {
                  setNicheApplyError(null);
                  setNichePickerOpen(true);
                }}
              >
                Autofill (Choose Niche)
              </Button>
              <span className="rounded-full border border-border px-3 py-1 text-[11px] tracking-wide text-muted-foreground uppercase">
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  Live
                </span>
                {" · ~1 min"}
              </span>
            </div>
          </div>

          <ol className="mt-5 flex items-center gap-2">
            {FORM_STEPS.map((s, i) => {
              const active = formStep === s.id;
              const done = formStep > s.id;
              return (
                <li key={s.id} className="flex min-w-0 flex-1 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (s.id === 1 || briefReady) {
                        setError(null);
                        setFormStep(s.id);
                      } else {
                        setError(
                          "Add business name, niche, and market before channels.",
                        );
                      }
                    }}
                    className={cn(
                      "flex min-w-0 flex-1 items-center gap-2 rounded-lg border px-3 py-2 text-left transition-colors",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : done
                          ? "border-border bg-muted/40 text-foreground hover:bg-muted/60"
                          : "border-border text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px]",
                        active
                          ? "bg-background/20"
                          : done
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted",
                      )}
                    >
                      {done ? (
                        <Check className="size-3" strokeWidth={3} aria-hidden />
                      ) : (
                        s.id
                      )}
                    </span>
                    <span className="truncate text-xs font-medium">{s.label}</span>
                  </button>
                  {i === 0 ? (
                    <span
                      aria-hidden
                      className="hidden h-px w-3 shrink-0 bg-border sm:block"
                    />
                  ) : null}
                </li>
              );
            })}
          </ol>
        </div>

        <div className="space-y-5 px-5 py-6 md:px-6 md:py-8">
          {formStep === 1 ? (
            <>
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <Label>Business / creator name</Label>
                  <IconInput
                    icon={Building2}
                    value={form.businessName}
                    onChange={(e) => update("businessName", e.target.value)}
                    placeholder="Mr Illiquid"
                    required
                    autoFocus
                  />
                </div>

                <div>
                  <Label>Niche</Label>
                  <IconInput
                    icon={Tags}
                    value={form.niche}
                    onChange={(e) => update("niche", e.target.value)}
                    placeholder="Personal brand / content agency operator"
                    required
                  />
                </div>

                <div>
                  <Label>Market / location</Label>
                  <IconInput
                    icon={MapPin}
                    value={form.location}
                    onChange={(e) => update("location", e.target.value)}
                    placeholder="International"
                    required
                  />
                </div>

                <div>
                  <Label>Brand voice</Label>
                  <IconInput
                    icon={Megaphone}
                    value={form.brandVoice ?? ""}
                    onChange={(e) => update("brandVoice", e.target.value)}
                    placeholder="Direct, proof-first, one hard opinion..."
                  />
                </div>
              </div>

              <div>
                <Label>Who is the audience?</Label>
                <FieldArea
                  value={form.audience ?? ""}
                  onChange={(e) => update("audience", e.target.value)}
                  placeholder="Young men 18-30 who want a model to copy..."
                />
              </div>

              <div>
                <Label>Offer / funnel</Label>
                <FieldArea
                  value={form.offer ?? ""}
                  onChange={(e) => update("offer", e.target.value)}
                  placeholder="Follow -> Telegram -> apply / waitlist"
                />
              </div>
            </>
          ) : (
            <>
              <div className="rounded-lg border border-border bg-muted/30 px-4 py-3">
                <p className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                  Platforms
                </p>
                <p className="mt-1 text-sm text-foreground">
                  Instagram · TikTok · YouTube
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Every pack mixes all three. Add handles below so we can match
                  your real voice and formats.
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <Label>Website (optional)</Label>
                  <Hint>
                    Public site or link-in-bio - we scrape visible copy to ground
                    scripts.
                  </Hint>
                  <IconInput
                    icon={Globe}
                    type="url"
                    value={form.website ?? ""}
                    onChange={(e) => update("website", e.target.value)}
                    placeholder="https://"
                  />
                </div>

                <div>
                  <Label>Telegram / community CTA (optional)</Label>
                  <Hint>
                    Public channels (t.me/name) can be preview-scraped.
                    Invite-only (+hash) links stay as CTAs.
                  </Hint>
                  <IconInput
                    icon={<SiTelegram className="size-4" />}
                    value={form.telegramCta ?? ""}
                    onChange={(e) => update("telegramCta", e.target.value)}
                    placeholder="https://t.me/..."
                  />
                </div>

                <div>
                  <Label>Instagram (optional)</Label>
                  <Hint>
                    @handle or profile URL - we pull recent reels and posts to
                    match your voice and formats.
                  </Hint>
                  <IconInput
                    icon={<SiInstagram className="size-4" />}
                    value={form.instagram ?? ""}
                    onChange={(e) => update("instagram", e.target.value)}
                    placeholder="@yourbrand or https://instagram.com/..."
                  />
                </div>

                <div>
                  <Label>YouTube channel (optional)</Label>
                  <Hint>
                    Public @handle or channel URL - we pull recent titles via RSS
                    when available.
                  </Hint>
                  <IconInput
                    icon={Video}
                    type="url"
                    value={form.youtube ?? ""}
                    onChange={(e) => update("youtube", e.target.value)}
                    placeholder="https://youtube.com/@yourbrand"
                  />
                </div>
              </div>

              <div>
                <Label>Competitor research (optional)</Label>
                <Hint>
                  Drop your research JSON/txt or load the last Competitor
                  Research run - scripts use gaps, patterns, and hooks from it.
                </Hint>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.txt,.md,application/json,text/plain,text/markdown"
                  className="hidden"
                  onChange={(e) => {
                    void handleResearchFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <div
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  onDragEnter={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                  }}
                  onDrop={onDropResearch}
                  className={cn(
                    "mt-1.5 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center transition-colors",
                    dragOver
                      ? "border-ring bg-muted/40"
                      : "border-border bg-muted/20 hover:bg-muted/30",
                  )}
                >
                  <FileUp
                    className="size-5 text-muted-foreground"
                    aria-hidden
                  />
                  <p className="text-sm text-foreground">
                    Drag & drop research doc here
                  </p>
                  <p className="text-xs text-muted-foreground">
                    .json export, .txt, or .md brief
                  </p>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {hasSessionResearch ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="font-normal"
                      onClick={() => {
                        const imported =
                          loadLastCompetitorResearchFromSession();
                        if (imported) applyImportedResearch(imported);
                        else
                          setError(
                            "No competitor research found in this session.",
                          );
                      }}
                    >
                      Load last competitor research
                    </Button>
                  ) : null}
                  {researchLabel || form.researchBrief?.trim() ? (
                    <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-border bg-background px-3 py-1.5 text-xs">
                      <span className="truncate text-muted-foreground">
                        Attached:{" "}
                        <span className="font-medium text-foreground">
                          {researchLabel || "research brief"}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="ml-auto shrink-0 rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                        aria-label="Remove research brief"
                        onClick={(e) => {
                          e.stopPropagation();
                          clearResearch();
                        }}
                      >
                        <X className="size-3.5" aria-hidden />
                      </button>
                    </div>
                  ) : null}
                </div>
                <FieldArea
                  className="mt-3"
                  value={form.seedAngles ?? ""}
                  onChange={(e) => update("seedAngles", e.target.value)}
                  placeholder="Or paste gaps / publish angles manually..."
                />
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border px-4 py-3">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={form.useOperatorPlaybook !== false}
                  onChange={(e) =>
                    update("useOperatorPlaybook", e.target.checked)
                  }
                />
                <span>
                  <span className="block text-sm font-medium">
                    Use operator playbook
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    Formats, cadence, funnel, and hook patterns from the MR.
                    Illiquid content strategy.
                  </span>
                </span>
              </label>
            </>
          )}

          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4 md:px-6">
          <p className="text-sm text-muted-foreground">
            {formStep === 1 ? (
              <>
                <span className="font-medium text-foreground">1 / 2</span>
                {" · brief only"}
              </>
            ) : (
              <>
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  Free
                </span>
                {" · skip channels if you want"}
              </>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {formStep === 2 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="font-normal"
                onClick={() => {
                  setError(null);
                  setFormStep(1);
                }}
              >
                Back
              </Button>
            ) : null}
            {formStep === 1 ? (
              <Button type="submit" size="sm" disabled={!briefReady}>
                Continue
              </Button>
            ) : (
              <Button type="submit" size="sm" disabled={!canSubmit}>
                Generate strategy
              </Button>
            )}
          </div>
        </div>
      </form>

      <NichePickerModal
        open={nichePickerOpen}
        onClose={() => {
          if (!nicheLoadingSlug) setNichePickerOpen(false);
        }}
        onPick={(slug) => {
          void applyNicheSlug(slug);
        }}
        loadingSlug={nicheLoadingSlug}
        applyError={nicheApplyError}
        description="Prefills the brief from our niche library. Existing channel links and research stay when the niche has none."
      />
    </div>
  );
}
