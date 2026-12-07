"use client";

import {
  Building2,
  Captions,
  Clapperboard,
  Film,
  Mic2,
  Shapes,
  Tags,
  Upload,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type DragEvent,
  type ReactNode,
} from "react";

import { MockupGenerationAgentPanel } from "@/components/mockup-generation-agent-panel";
import { Button } from "@/components/ui/button";
import {
  clearEditingImport,
  DEFAULT_EDITING_MODULES,
  DEFAULT_EDIT_ELEMENTS,
  EDIT_THEMES,
  editStyleLabel,
  loadEditingImport,
  loadEditingSession,
  MAX_SCRIPT_CHARS,
  normalizeEditElements,
  saveEditingSession,
  TTS_VOICES,
  type EditingInput,
  type EditStyleId,
  type RenderedVideo,
  type TtsVoiceId,
  type VideoAnalysis,
} from "@/lib/editing";
import type { EditIdeasPlan } from "@/lib/edit-ideas";
import type { EditDoc } from "@/lib/edit-overlay";
import { cn } from "@/lib/utils";

type SourceMode = "upload" | "script";

const UPLOAD_STEPS = [
  { title: "Upload & Prefs" },
  { title: "Analyse Footage" },
  { title: "First Render" },
  { title: "Open Editor" },
] as const;

const SCRIPT_STEPS = [
  { title: "Script & Prefs" },
  { title: "Generate Voice" },
  { title: "First Render" },
  { title: "Open Editor" },
] as const;

const FINAL_HOLD_MS = 700;

/** The two editing styles are presets over theme + elements. */
function withEditStyle(p: EditingInput, editStyle: EditStyleId, script: boolean): EditingInput {
  const motion = editStyle === "motion";
  const keepTheme = EDIT_THEMES.find((t) => t.id === p.theme)?.styleBias === editStyle;
  return {
    ...p,
    editStyle,
    theme: keepTheme ? p.theme : motion ? "high-energy" : "big-type",
    // Captions = burn-ins + hook + cuts. Motion = full graphics pack.
    autoVisuals: motion,
    elements: {
      motion,
      charts: motion,
      popups: motion,
      callouts: motion,
      behind: motion && !script,
      zooms: false,
    },
    visualIntensity: motion ? (p.visualIntensity ?? 70) : 0,
  };
}
const MAX_MB = 250;

const emptyInput = (): EditingInput =>
  withEditStyle(
    {
      businessName: "",
      niche: "",
      platform: "instagram-reel",
      modules: { ...DEFAULT_EDITING_MODULES },
      editStyle: "captions",
      theme: "big-type",
      elements: { ...DEFAULT_EDIT_ELEMENTS },
      visualIntensity: 70,
      autoVisuals: true,
      captionStyle: "bold-operator",
      gradePreset: "neutral",
      pacing: "tight-jump-cut",
      scriptContext: "",
      offer: "",
      brandVoice: "",
      cta: "",
    },
    "captions",
    false,
  );

const DEV_AUTOFILL: EditingInput = {
  businessName: "Mr Illiquid",
  niche: "Personal brand / content agency operator",
  platform: "instagram-reel",
  modules: { ...DEFAULT_EDITING_MODULES },
  editStyle: "captions",
  theme: "big-type",
  elements: { ...DEFAULT_EDIT_ELEMENTS, behind: false },
  visualIntensity: 75,
  autoVisuals: true,
  captionStyle: "bold-operator",
  gradePreset: "contrast",
  pacing: "tight-jump-cut",
  scriptContext:
    "Most creators are soft. They teach without proof and flex without a lesson. If you want money and standards, stop watching entertainers. Follow an operator. One hard opinion per clip. Proof over flex. Hit Telegram and start building.",
  offer:
    "Follow → Telegram community → coaching / agency systems / END Free Tools.",
  brandVoice:
    "Direct, confrontational honesty, calm authority, proof over flex",
  cta: "Join the Telegram",
};

const isDev = process.env.NODE_ENV === "development";

function Label({ children }: { children: React.ReactNode }) {
  return (
    <span className="block text-sm font-medium text-foreground">{children}</span>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="mt-1 text-xs text-muted-foreground">{children}</p>;
}

function FieldInput({
  className,
  ...props
}: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none",
        "placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40",
        "disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

function IconField({
  icon,
  children,
}: {
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="relative mt-1.5">
      <span className="pointer-events-none absolute top-0 bottom-0 left-0 z-10 flex w-11 items-center justify-center text-muted-foreground">
        <span className="flex size-full items-center justify-center border-r border-border">
          {icon}
        </span>
      </span>
      {children}
    </div>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  disabled,
}: {
  value: T;
  options: {
    value: T;
    label: string;
    icon?: ReactNode;
    image?: string;
    hint?: string;
  }[];
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  const withImages = options.some((o) => o.image);
  const withIcons = !withImages && options.some((o) => o.icon);
  return (
    <div
      className={cn(
        "mt-1.5 grid gap-1.5",
        options.length === 3 ? "grid-cols-3" : "grid-cols-2",
        disabled && "pointer-events-none opacity-45",
      )}
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              "rounded-xl border text-center transition-all",
              withImages
                ? "flex flex-col overflow-hidden p-0"
                : withIcons
                  ? "flex flex-col items-center gap-1.5 px-2.5 py-3"
                  : "px-2.5 py-2",
              active
                ? "border-foreground bg-foreground text-background shadow-sm"
                : "border-border bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground",
            )}
          >
            {opt.image ? (
              <span className="relative aspect-[3/4] w-full bg-muted/40">
                <Image
                  src={opt.image}
                  alt=""
                  fill
                  sizes="160px"
                  className="object-cover"
                />
                <span
                  className={cn(
                    "absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2 pb-2 pt-6 text-left",
                  )}
                >
                  <span className="block text-xs font-medium text-white">
                    {opt.label}
                  </span>
                  {opt.hint ? (
                    <span className="block text-[10px] leading-tight text-white/70">
                      {opt.hint}
                    </span>
                  ) : null}
                </span>
              </span>
            ) : (
              <>
                {opt.icon ? (
                  <span
                    className={cn(
                      "inline-flex size-7 items-center justify-center rounded-lg",
                      active ? "bg-background/15" : "bg-muted/60",
                    )}
                    aria-hidden
                  >
                    {opt.icon}
                  </span>
                ) : null}
                <span className="text-xs font-medium">{opt.label}</span>
                {opt.hint ? (
                  <span
                    className={cn(
                      "text-[10px] leading-tight",
                      active ? "text-background/65" : "text-muted-foreground",
                    )}
                  >
                    {opt.hint}
                  </span>
                ) : null}
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function EditingTool() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fileRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<EditingInput>(emptyInput);
  const [sourceMode, setSourceMode] = useState<SourceMode>("upload");
  const [ttsVoice, setTtsVoice] = useState<TtsVoiceId>("nova");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [importLabel, setImportLabel] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completedCount, setCompletedCount] = useState(0);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [resume, setResume] = useState<{
    jobId: string;
    label: string;
  } | null>(null);
  const steps = sourceMode === "script" ? SCRIPT_STEPS : UPLOAD_STEPS;

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(async () => {
      const local = loadEditingSession();
      try {
        const res = await fetch("/api/editing/jobs");
        const json = (await res.json()) as {
          jobs?: { jobId: string; label: string; kept: boolean }[];
        };
        const jobs = json.jobs ?? [];
        if (cancelled) return;
        if (local?.jobId && jobs.some((j) => j.jobId === local.jobId)) {
          const hook = local.edit?.hookTitle?.trim();
          setResume({
            jobId: local.jobId,
            label: hook || jobs.find((j) => j.jobId === local.jobId)?.label || "Last edit",
          });
          return;
        }
        const first = jobs.find((j) => j.kept) ?? jobs[0];
        if (first) setResume({ jobId: first.jobId, label: first.label });
      } catch {
        if (!cancelled && local?.jobId) {
          setResume({
            jobId: local.jobId,
            label: local.edit?.hookTitle?.trim() || "Last edit",
          });
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (searchParams.get("importScripts") !== "1") return;
    const imported = loadEditingImport();
    if (!imported) return;
    queueMicrotask(() => {
      const script = imported.scriptContext || "";
      setForm((prev) => ({
        ...prev,
        businessName: imported.businessName || prev.businessName,
        niche: imported.niche || prev.niche,
        platform: imported.platform || prev.platform,
        scriptContext: script || prev.scriptContext,
        sourcePostId: imported.sourcePostId,
        offer: imported.offer || prev.offer,
        brandVoice: imported.brandVoice || prev.brandVoice,
        cta: imported.cta || prev.cta,
        elements: script
          ? { ...normalizeEditElements(prev.elements), behind: false }
          : prev.elements,
      }));
      if (script.trim().length >= 12) setSourceMode("script");
      setImportLabel(imported.label);
      clearEditingImport();
    });
  }, [searchParams]);

  const scriptText = (form.scriptContext ?? "").trim();
  const footageReady =
    sourceMode === "upload" ? Boolean(file) : scriptText.length >= 12;

  const setMode = (mode: SourceMode) => {
    setSourceMode(mode);
    setError(null);
    if (mode === "script") {
      setForm((p) => ({
        ...p,
        elements: { ...normalizeEditElements(p.elements), behind: false },
      }));
    }
  };

  const acceptFile = (next: File | null) => {
    if (!next) return;
    if (next.size > MAX_MB * 1_000_000) {
      setError(`Keep uploads under ${MAX_MB}MB.`);
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(next);
    setPreviewUrl(URL.createObjectURL(next));
    setError(null);
  };

  const clearFile = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) acceptFile(f);
  };

  const canSubmit = useMemo(() => {
    return footageReady && !loading;
  }, [footageReady, loading]);

  const onSubmit = async () => {
    if (!canSubmit) return;
    if (sourceMode === "upload" && !file) return;
    if (sourceMode === "script" && scriptText.length < 12) return;

    const inputForRender: EditingInput =
      sourceMode === "script"
        ? {
            ...form,
            scriptContext: scriptText,
            elements: {
              ...normalizeEditElements(form.elements),
              behind: false,
            },
          }
        : form;

    setLoading(true);
    setError(null);
    setCompletedCount(0);
    setActiveStepIndex(0);
    setProgressLabel(
      sourceMode === "script" ? "Preparing script…" : "Preparing upload…",
    );

    try {
      setActiveStepIndex(1);
      let analysis: VideoAnalysis;

      if (sourceMode === "script") {
        setProgressLabel("Generating voice + timed captions…");
        const genRes = await fetch("/api/editing/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            script: scriptText,
            voice: ttsVoice,
            theme: form.theme,
            businessName: form.businessName,
            niche: form.niche,
          }),
        });
        const genJson = (await genRes.json()) as {
          analysis?: VideoAnalysis;
          error?: string;
        };
        if (!genRes.ok || !genJson.analysis) {
          throw new Error(genJson.error || "Script video generation failed.");
        }
        analysis = genJson.analysis;
      } else {
        setProgressLabel("Transcribing and sampling frames…");
        const fd = new FormData();
        fd.append("video", file!);
        const analyzeRes = await fetch("/api/editing/analyze", {
          method: "POST",
          body: fd,
        });
        const analyzeJson = (await analyzeRes.json()) as {
          analysis?: VideoAnalysis;
          error?: string;
        };
        if (!analyzeRes.ok || !analyzeJson.analysis) {
          throw new Error(analyzeJson.error || "Video analysis failed.");
        }
        analysis = analyzeJson.analysis;
      }

      const jobId = analysis.jobId;
      if (!jobId) throw new Error("Job was not saved. Try again.");
      const styleId: EditStyleId = form.editStyle ?? "captions";

      setCompletedCount(2);
      setActiveStepIndex(2);
      setProgressLabel(`Rendering ${editStyleLabel(styleId)} edit…`);

      const renderRes = await fetch("/api/editing/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId, styleId, input: inputForRender }),
      });
      const renderJson = (await renderRes.json()) as {
        video?: RenderedVideo;
        edit?: EditDoc;
        ideas?: EditIdeasPlan | null;
        previewUrl?: string;
        error?: string;
      };
      if (!renderRes.ok || !renderJson.video || !renderJson.edit || !renderJson.previewUrl) {
        throw new Error(renderJson.error || "Video render failed.");
      }

      setCompletedCount(3);
      setActiveStepIndex(3);
      setProgressLabel("Opening editor…");
      saveEditingSession({
        jobId,
        input: inputForRender,
        previewUrl: renderJson.previewUrl,
        edit: renderJson.edit,
        exported: renderJson.video,
        exportedKey: JSON.stringify(renderJson.edit),
        ideas: renderJson.ideas ?? undefined,
        createdAt: new Date().toISOString(),
      });
      setCompletedCount(4);

      await new Promise((r) => setTimeout(r, FINAL_HOLD_MS));
      const go = () => router.push("/tools/editing/results");
      if (typeof document !== "undefined" && typeof document.startViewTransition === "function") {
        document.startViewTransition(go);
      } else {
        go();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setLoading(false);
      setProgressLabel(null);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col">
        <div className="mb-6">
          <Link
            href="/tools"
            className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            ← All Tools
          </Link>
        </div>
        <div className="flex min-h-[min(520px,calc(100dvh-8rem))] flex-col items-center justify-center gap-6 py-8">
          <MockupGenerationAgentPanel
            mode="generating"
            steps={[...steps]}
            jobHeadline={`Render ${editStyleLabel(form.editStyle ?? "captions")} Edit`}
            statusBusyLabel="Rendering"
            agentTitle="Editing Agent"
            previewFile={`${form.businessName.trim().toLowerCase().replace(/\s+/g, "-") || (sourceMode === "script" ? "script" : "take")}.${form.editStyle ?? "captions"}.mp4`}
            modelLabel={
              sourceMode === "script"
                ? "Claude + OpenAI TTS + Whisper"
                : "Claude recipe + Whisper + ffmpeg"
            }
            providerLabel="Anthropic / OpenAI"
            framesLabel="Word-timed captions"
            qualityLabel="1080x1920"
            navTabs={[
              {
                id: "footage",
                label: sourceMode === "script" ? "Script" : "Footage",
              },
              {
                id: "analyse",
                label: sourceMode === "script" ? "Voice" : "Analyse",
                active: true,
              },
              { id: "render", label: "Render" },
            ]}
            closeHref="/tools/editing"
            activeStepIndex={activeStepIndex}
            completedCount={completedCount}
            progressLabel={progressLabel}
          />
          <p className="max-w-sm text-center text-xs text-muted-foreground">
            {sourceMode === "script"
              ? "Voiceover, canvas, and captions build from your script. Usually under a minute."
              : form.editStyle === "motion"
                ? "Full motion pack from your take. Usually under a minute for a short clip."
                : "Captions, silence cuts, and a hook only. Usually under a minute for a short take."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/tools"
          className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          ← All Tools
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/tools/editing/saves"
            className="rounded-full border border-border px-3 py-1 text-[11px] font-medium tracking-wide text-foreground uppercase hover:bg-muted"
          >
            My Saves
          </Link>
          <span className="rounded-full border border-border px-3 py-1 text-[11px] tracking-wide text-muted-foreground uppercase">
            <span className="font-medium text-emerald-600 dark:text-emerald-400">
              Live
            </span>
            {" · MP4 Render"}
          </span>
        </div>
      </div>

      {resume ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/30 bg-sky-500/5 px-4 py-3">
          <div className="min-w-0">
            <p className="text-sm font-medium">Continue where you left off</p>
            <p className="truncate text-xs text-muted-foreground">{resume.label}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link
              href="/tools/editing/saves"
              className="rounded-full border border-border px-3.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
            >
              All saves
            </Link>
            <Link
              href={`/tools/editing/results?jobId=${encodeURIComponent(resume.jobId)}`}
              className="rounded-full bg-foreground px-3.5 py-1.5 text-xs font-medium text-background"
            >
              Open Editor
            </Link>
          </div>
        </div>
      ) : null}

      <form
        className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card shadow"
        onSubmit={(e) => {
          e.preventDefault();
          if (!footageReady) {
            setError(
              sourceMode === "script"
                ? "Paste A Script First."
                : "Add A Video First.",
            );
            return;
          }
          setError(null);
          void onSubmit();
        }}
      >
        <div className="relative shrink-0 border-b border-border px-5 py-4 md:px-6">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.55]"
            style={{
              background:
                "radial-gradient(ellipse 80% 120% at 100% -20%, color-mix(in oklab, var(--foreground) 8%, transparent), transparent 55%)",
            }}
          />
          <div className="relative flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Free Tool
              </p>
              <h1 className="mt-1 flex items-center gap-2 text-xl font-light tracking-tight md:text-2xl">
                <Clapperboard className="size-5 shrink-0 opacity-70" aria-hidden />
                Editing Workflow
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Upload A Take Or Generate From Script, Then Edit Live
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isDev ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="font-normal"
                  disabled={loading}
                  onClick={() => {
                    setForm({ ...DEV_AUTOFILL });
                    setMode("script");
                    setTtsVoice("onyx");
                    setError(null);
                    setImportLabel(null);
                  }}
                >
                  Autofill · Mr Illiquid
                </Button>
              ) : null}
              <div className="flex items-center gap-2 text-[11px] font-medium text-muted-foreground">
                <span className="rounded-md border border-border bg-background/80 px-2 py-1">
                  {sourceMode === "script" ? "Script" : "Footage"}
                </span>
                <span aria-hidden>+</span>
                <span className="rounded-md border border-border bg-background/80 px-2 py-1">
                  Style
                </span>
              </div>
            </div>
          </div>
        </div>

        {importLabel ? (
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border bg-muted/25 px-5 py-2.5 text-sm md:px-6">
            <div className="min-w-0">
              <p className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
                Imported From Viral Scripts
              </p>
              <p className="mt-0.5 truncate font-medium">{importLabel}</p>
            </div>
            <button
              type="button"
              className="shrink-0 text-muted-foreground hover:text-foreground"
              onClick={() => {
                setImportLabel(null);
                setForm((p) => ({
                  ...p,
                  scriptContext: "",
                  sourcePostId: undefined,
                }));
              }}
              aria-label="Clear import"
            >
              <X className="size-4" />
            </button>
          </div>
        ) : null}

        <div className="grid min-h-0 flex-1 lg:grid-cols-2">
          {/* Source pane */}
          <section className="min-h-0 space-y-4 overflow-y-auto border-b border-border p-5 lg:border-r lg:border-b-0 md:p-6">
            <div className="flex items-center gap-2">
              <span className="inline-flex size-7 items-center justify-center rounded-lg border border-border bg-muted/40">
                {sourceMode === "script" ? (
                  <Mic2 className="size-3.5" aria-hidden />
                ) : (
                  <Film className="size-3.5" aria-hidden />
                )}
              </span>
              <div>
                <p className="text-sm font-medium">Source</p>
                <p className="text-xs text-muted-foreground">
                  Upload Footage Or Generate From Script
                </p>
              </div>
            </div>

            <Segmented<SourceMode>
              value={sourceMode}
              onChange={setMode}
              options={[
                {
                  value: "upload",
                  label: "Upload",
                  hint: "Your take",
                  icon: <Film className="size-3.5" />,
                },
                {
                  value: "script",
                  label: "From Script",
                  hint: "AI voice",
                  icon: <Mic2 className="size-3.5" />,
                },
              ]}
            />

            {sourceMode === "upload" ? (
              <div className="space-y-2">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <Label>Raw Footage</Label>
                    <Hint>MP4 / MOV / WebM · Max {MAX_MB}MB</Hint>
                  </div>
                  {file ? (
                    <button
                      type="button"
                      onClick={clearFile}
                      className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                    >
                      Remove
                    </button>
                  ) : null}
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={onDrop}
                  className={cn(
                    "relative overflow-hidden rounded-2xl border border-dashed transition-all",
                    dragOver
                      ? "border-foreground bg-foreground/[0.04] ring-2 ring-foreground/15"
                      : file
                        ? "border-border bg-background"
                        : "border-border bg-muted/20 hover:border-foreground/35 hover:bg-muted/35",
                  )}
                >
                  {!file ? (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="flex w-full flex-col items-center gap-2.5 px-4 py-8 text-center"
                    >
                      <span className="relative inline-flex size-12 items-center justify-center rounded-2xl border border-border bg-background shadow-sm">
                        <Film className="size-4 text-foreground" aria-hidden />
                        <span className="absolute -right-1 -bottom-1 inline-flex size-5 items-center justify-center rounded-full bg-foreground text-background">
                          <Upload className="size-2.5" strokeWidth={2.5} />
                        </span>
                      </span>
                      <div>
                        <p className="text-sm font-medium">Drop Your Take Here</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Or{" "}
                          <span className="font-medium text-foreground underline underline-offset-2">
                            Browse Files
                          </span>
                        </p>
                      </div>
                    </button>
                  ) : (
                    <div>
                      <div className="relative bg-black">
                        <video
                          src={previewUrl ?? undefined}
                          controls
                          className="max-h-44 w-full object-contain lg:max-h-52"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-3 border-t border-border px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {file.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {(file.size / 1_000_000).toFixed(1)} MB Ready
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="shrink-0 rounded-full font-normal"
                          onClick={() => fileRef.current?.click()}
                        >
                          Replace
                        </Button>
                      </div>
                    </div>
                  )}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.m4v"
                    className="hidden"
                    onChange={(e) => acceptFile(e.target.files?.[0] ?? null)}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <Label>Script</Label>
                    <Hint>
                      Spoken word-for-word · Max {MAX_SCRIPT_CHARS} chars
                    </Hint>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    {scriptText.length}/{MAX_SCRIPT_CHARS}
                  </span>
                </div>
                <textarea
                  value={form.scriptContext ?? ""}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      scriptContext: e.target.value.slice(0, MAX_SCRIPT_CHARS),
                    }))
                  }
                  rows={8}
                  placeholder="Hook first. Keep it short-form — this becomes the voiceover and captions."
                  className={cn(
                    "w-full resize-y rounded-2xl border border-border bg-background px-3.5 py-3 text-sm outline-none",
                    "placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40",
                    "min-h-[160px]",
                  )}
                />

                <div>
                  <Label>Voice</Label>
                  <Hint>AI narration for the canvas video</Hint>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {TTS_VOICES.map((v) => {
                      const active = ttsVoice === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setTtsVoice(v.id)}
                          className={cn(
                            "rounded-xl border px-2 py-2 text-left transition-colors",
                            active
                              ? "border-foreground bg-foreground text-background"
                              : "border-border bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                          )}
                        >
                          <span className="block text-xs font-medium">
                            {v.label}
                          </span>
                          <span
                            className={cn(
                              "block text-[10px]",
                              active
                                ? "text-background/70"
                                : "text-muted-foreground",
                            )}
                          >
                            {v.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <p className="rounded-xl border border-border bg-muted/25 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
                  Builds a 1080×1920 canvas with AI voice, then packs captions
                  and your selected elements. Behind-head is off (no person in
                  frame).
                </p>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Creator Name (Optional)</Label>
                <IconField icon={<Building2 className="size-4" aria-hidden />}>
                  <FieldInput
                    className="mt-0 pl-14"
                    value={form.businessName}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        businessName: e.target.value,
                      }))
                    }
                    placeholder="Mr Illiquid"
                  />
                </IconField>
              </div>
              <div>
                <Label>Topic (Optional)</Label>
                <IconField icon={<Tags className="size-4" aria-hidden />}>
                  <FieldInput
                    className="mt-0 pl-14"
                    value={form.niche}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, niche: e.target.value }))
                    }
                    placeholder="Helps pick callouts, e.g. agency growth"
                  />
                </IconField>
              </div>
            </div>
          </section>

          {/* Style pane */}
          <section className="min-h-0 space-y-5 overflow-y-auto p-5 md:p-6">
            <div className="space-y-2.5">
              <p className="text-sm font-medium">Editing Style</p>
              <div role="radiogroup" aria-label="Editing style" className="grid gap-2.5 sm:grid-cols-2">
                {(
                  [
                    {
                      id: "captions",
                      label: "Captions",
                      hint: "Just captions, clean cuts, and a hook. No graphics or zooms.",
                      icon: <Captions className="size-5" aria-hidden />,
                    },
                    {
                      id: "motion",
                      label: "Motion Graphics",
                      hint: "Full pack — captions, callouts, behind-head, info cards, B-roll.",
                      icon: <Shapes className="size-5" aria-hidden />,
                    },
                  ] as const
                ).map((opt) => {
                  const active = (form.editStyle ?? "captions") === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setForm((p) => withEditStyle(p, opt.id, sourceMode === "script"))}
                      className={cn(
                        "flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors",
                        active
                          ? "border-foreground bg-foreground/[0.04] ring-1 ring-foreground"
                          : "border-border hover:border-foreground/40",
                      )}
                    >
                      <span
                        className={cn(
                          "inline-flex size-10 shrink-0 items-center justify-center rounded-xl border",
                          active
                            ? "border-foreground bg-foreground text-background"
                            : "border-border bg-muted/40 text-muted-foreground",
                        )}
                      >
                        {opt.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{opt.label}</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">{opt.hint}</span>
                      </span>
                      <span
                        className={cn(
                          "mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full border",
                          active ? "border-foreground" : "border-border",
                        )}
                      >
                        {active ? <span className="size-2 rounded-full bg-foreground" /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-sm font-medium">Look</p>
              <div className="flex flex-wrap gap-1.5">
                {EDIT_THEMES.filter((t) => t.styleBias === (form.editStyle ?? "captions")).map((t) => {
                  const active = form.theme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      title={t.hint}
                      aria-pressed={active}
                      onClick={() => setForm((p) => ({ ...p, theme: t.id }))}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                        active
                          ? "border-foreground bg-foreground text-background"
                          : "border-border text-muted-foreground hover:border-foreground/40 hover:text-foreground",
                      )}
                    >
                      <span className="flex">
                        {t.colors.slice(0, 3).map((c) => (
                          <span
                            key={c}
                            className="-ml-1 size-2.5 rounded-full border border-black/20 first:ml-0"
                            style={{ background: c }}
                          />
                        ))}
                      </span>
                      {t.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                {EDIT_THEMES.find((t) => t.id === form.theme)?.hint}. Everything can be changed in
                the editor, including colour grade and export resolution.
              </p>
            </div>

            {form.editStyle === "motion" ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium">How Many Graphics</p>
                  <span className="text-xs text-muted-foreground">
                    {(form.visualIntensity ?? 70) < 40
                      ? "A few"
                      : (form.visualIntensity ?? 70) < 75
                        ? "Balanced"
                        : "Lots"}
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  step={5}
                  value={form.visualIntensity ?? 70}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, visualIntensity: Number(e.target.value) }))
                  }
                  className="h-1.5 w-full accent-foreground"
                  aria-label="How many graphics"
                />
                <p className="text-xs text-muted-foreground">
                  The editor also suggests 3 to 5 alternatives for every part, so you can swap any
                  of them.
                </p>
              </div>
            ) : null}
          </section>
        </div>

        {error ? (
          <p className="shrink-0 border-t border-destructive/20 bg-destructive/5 px-5 py-2.5 text-sm text-destructive md:px-6">
            {error}
          </p>
        ) : null}

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/20 px-5 py-3.5 md:px-6">
          <p className="text-xs text-muted-foreground">
            {sourceMode === "script"
              ? "Voice + Canvas First, Then Edit Live · Job Kept 1 Hour"
              : "One Render, Then Edit Live And Re-Export · Upload Kept 1 Hour"}
          </p>
          <Button
            type="submit"
            className="rounded-full"
            disabled={!canSubmit}
          >
            <Clapperboard className="size-3.5" aria-hidden />
            {sourceMode === "script"
              ? "Generate & Open Editor"
              : "Render & Open Editor"}
          </Button>
        </div>
      </form>
    </div>
  );
}
