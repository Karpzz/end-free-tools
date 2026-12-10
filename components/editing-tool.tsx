"use client";

import {
  ArrowLeft,
  Building2,
  Clapperboard,
  Film,
  Mic2,
  SlidersHorizontal,
  Save,
  Shuffle,
  Sparkles,
  Tags,
  Upload,
  Wand2,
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

import { StyleTemplateCard } from "@/components/editing-style-templates";
import { MockupGenerationAgentPanel } from "@/components/mockup-generation-agent-panel";
import { Button } from "@/components/ui/button";
import {
  clearEditingImport,
  DEFAULT_EDITING_MODULES,
  DEFAULT_EDIT_ELEMENTS,
  editStyleLabel,
  livePreviewUrl,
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
import {
  STYLE_TEMPLATES,
  featuredStyleTemplates,
  moreStyleTemplates,
  isStyleTemplateId,
  simpleStyleTemplates,
  SIMPLE_STYLE_TEMPLATE_IDS,
  SIMPLE_STYLE_TEMPLATE_ID_SET,
  type StyleTemplateId,
} from "@/lib/edit-style-templates";
import { cn } from "@/lib/utils";

type SourceMode = "upload" | "script";
type WorkflowMode = "simple" | "advanced";
type SimpleStylePick = StyleTemplateId | "auto" | "random";

const SIMPLE_CAPTION_COLORS = [
  { hex: "#FFFFFF", label: "White" },
  { hex: "#F2EDE4", label: "Cream" },
  { hex: "#FFE600", label: "Yellow" },
  { hex: "#FF6A00", label: "Orange" },
  { hex: "#FF2D55", label: "Pink" },
  { hex: "#FF3B30", label: "Red" },
  { hex: "#34C759", label: "Green" },
  { hex: "#0A84FF", label: "Blue" },
  { hex: "#0B0B0B", label: "Black" },
] as const;

const DEFAULT_SIMPLE_TEMPLATE: StyleTemplateId = "soft-lower";
const DEFAULT_SIMPLE_CAPTION_COLOR = "#FFFFFF";
const DEFAULT_SIMPLE_HIGHLIGHT_COLOR = "#FFE600";

function isSimpleStylePick(value: string | undefined): value is SimpleStylePick {
  return (
    value === "auto" ||
    value === "random" ||
    (isStyleTemplateId(value) && SIMPLE_STYLE_TEMPLATE_ID_SET.has(value))
  );
}

function resolveSimpleStyleTemplate(pick: string | undefined): string {
  if (pick === "auto") return "auto";
  if (pick === "random") {
    const i = Math.floor(Math.random() * SIMPLE_STYLE_TEMPLATE_IDS.length);
    return SIMPLE_STYLE_TEMPLATE_IDS[i] ?? DEFAULT_SIMPLE_TEMPLATE;
  }
  if (isStyleTemplateId(pick) && SIMPLE_STYLE_TEMPLATE_ID_SET.has(pick)) {
    return pick;
  }
  return DEFAULT_SIMPLE_TEMPLATE;
}

function resolveAdvancedStyleTemplate(pick: string | undefined): string {
  if (pick === "auto" || !pick) return "auto";
  if (pick === "random") {
    const pool = STYLE_TEMPLATES;
    const i = Math.floor(Math.random() * pool.length);
    return pool[i]?.id ?? "auto";
  }
  if (isStyleTemplateId(pick)) return pick;
  return "auto";
}

function CaptionColorRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p className="text-sm font-medium">{label}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        {SIMPLE_CAPTION_COLORS.map((swatch) => {
          const active = value.toUpperCase() === swatch.hex.toUpperCase();
          return (
            <button
              key={`${label}-${swatch.hex}`}
              type="button"
              title={swatch.label}
              aria-label={swatch.label}
              onClick={() => onChange(swatch.hex)}
              className={cn(
                "size-7 rounded-full border transition",
                active
                  ? "border-foreground ring-2 ring-foreground/25"
                  : "border-border hover:border-foreground/40",
              )}
              style={{ backgroundColor: swatch.hex }}
            />
          );
        })}
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground">
          <span
            className="size-3.5 rounded-full border border-border"
            style={{ backgroundColor: value }}
          />
          Custom
          <input
            type="color"
            className="sr-only"
            value={value}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
          />
        </label>
      </div>
    </div>
  );
}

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

/** Lean captions-only defaults - motion graphics stay in git for reuse. */
function leanCaptionsInput(p: EditingInput): EditingInput {
  const tpl = String(p.styleTemplate ?? "").trim();
  return {
    ...p,
    editStyle: "captions",
    theme: "big-type",
    styleTemplate:
      tpl === "auto" || tpl === "random" || isStyleTemplateId(tpl)
        ? tpl
        : "auto",
    autoVisuals: false,
    visualIntensity: 0,
    elements: {
      motion: false,
      charts: false,
      popups: false,
      callouts: false,
      behind: false,
      zooms: false,
    },
  };
}
const MAX_MB = 250;

const emptyInput = (): EditingInput =>
  leanCaptionsInput({
    businessName: "",
    niche: "",
    platform: "instagram-reel",
    modules: { ...DEFAULT_EDITING_MODULES },
    editStyle: "captions",
    theme: "big-type",
    styleTemplate: "auto",
    captionColor: DEFAULT_SIMPLE_CAPTION_COLOR,
    captionHighlight: false,
    captionHighlightColor: DEFAULT_SIMPLE_HIGHLIGHT_COLOR,
    elements: { ...DEFAULT_EDIT_ELEMENTS },
    visualIntensity: 0,
    autoVisuals: false,
    captionStyle: "bold-operator",
    gradePreset: "neutral",
    pacing: "smooth",
    scriptContext: "",
    offer: "",
    brandVoice: "",
    cta: "",
  });

const DEV_AUTOFILL: EditingInput = leanCaptionsInput({
  businessName: "Mr Illiquid",
  niche: "Personal brand / content agency operator",
  platform: "instagram-reel",
  modules: { ...DEFAULT_EDITING_MODULES },
  editStyle: "captions",
  theme: "big-type",
  styleTemplate: "auto",
  elements: { ...DEFAULT_EDIT_ELEMENTS, behind: false },
  visualIntensity: 0,
  autoVisuals: false,
  captionStyle: "bold-operator",
  gradePreset: "neutral",
  pacing: "smooth",
  scriptContext:
    "Most creators are soft. They teach without proof and flex without a lesson. If you want money and standards, stop watching entertainers. Follow an operator. One hard opinion per clip. Proof over flex. Hit Telegram and start building.",
  offer:
    "Follow → Telegram community → coaching / agency systems / END Free Tools.",
  brandVoice:
    "Direct, confrontational honesty, calm authority, proof over flex",
  cta: "Join the Telegram",
});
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
                ? "border-primary bg-primary text-primary-foreground shadow-sm"
                : "border-border bg-background text-muted-foreground hover:border-primary/30 hover:text-foreground",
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
                      active ? "text-primary-foreground/65" : "text-muted-foreground",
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

function ResumeStickyBar({
  jobId,
  label,
}: {
  jobId: string;
  label: string;
}) {
  return (
    <div
      className={cn(
        "sticky bottom-0 z-30 mt-auto shrink-0",
        "border-t border-sky-500/25 bg-background/95 backdrop-blur-md",
        "supports-[backdrop-filter]:bg-background/85",
        "pb-[max(0.75rem,env(safe-area-inset-bottom))]",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-1 pt-3 sm:px-0">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Continue where you left off</p>
          <p className="truncate text-xs text-muted-foreground">{label}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link
            href="/tools/editing/saves"
            className="rounded-full border border-border px-3.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
          >
            All saves
          </Link>
          <Link
            href={`/tools/editing/results?jobId=${encodeURIComponent(jobId)}`}
            className="rounded-full bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground"
          >
            Open Editor
          </Link>
        </div>
      </div>
    </div>
  );
}

export function EditingTool() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fileRef = useRef<HTMLInputElement>(null);

  const [workflowMode, setWorkflowMode] = useState<WorkflowMode | null>(null);
  const [form, setForm] = useState<EditingInput>(emptyInput);
  const [sourceMode, setSourceMode] = useState<SourceMode>("upload");
  const [ttsVoice, setTtsVoice] = useState<TtsVoiceId>("nova");
  const [files, setFiles] = useState<File[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const file = files[0] ?? null;
  const [importLabel, setImportLabel] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completedCount, setCompletedCount] = useState(0);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [stylesExpanded, setStylesExpanded] = useState(false);
  const [resume, setResume] = useState<{
    jobId: string;
    label: string;
  } | null>(null);
  const isSimple = workflowMode === "simple";
  const steps = sourceMode === "script" ? SCRIPT_STEPS : UPLOAD_STEPS;

  const pickWorkflow = (mode: WorkflowMode) => {
    setWorkflowMode(mode);
    setError(null);
    if (mode === "simple") {
      setSourceMode("upload");
      setForm((prev) =>
        leanCaptionsInput({
          ...prev,
          styleTemplate: SIMPLE_STYLE_TEMPLATE_ID_SET.has(
            prev.styleTemplate as StyleTemplateId,
          )
            ? prev.styleTemplate
            : DEFAULT_SIMPLE_TEMPLATE,
          captionColor: prev.captionColor || DEFAULT_SIMPLE_CAPTION_COLOR,
          captionHighlight: prev.captionHighlight === true,
          captionHighlightColor:
            prev.captionHighlightColor || DEFAULT_SIMPLE_HIGHLIGHT_COLOR,
        }),
      );
    }
  };

  const backToChooser = () => {
    setWorkflowMode(null);
    setError(null);
  };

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
      setWorkflowMode("advanced");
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

  const acceptFiles = (incoming: FileList | File[] | null) => {
    if (!incoming) return;
    const list = Array.from(incoming).filter((f) => f.type.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(f.name));
    if (!list.length) {
      setError("Drop video files (MP4 / MOV / WebM).");
      return;
    }
    const tooBig = list.find((f) => f.size > MAX_MB * 1_000_000);
    if (tooBig) {
      setError(`Keep each upload under ${MAX_MB}MB (${tooBig.name}).`);
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFiles(list);
    setPreviewUrl(URL.createObjectURL(list[0]!));
    setError(null);
  };

  const clearFile = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFiles([]);
    setPreviewUrl(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    acceptFiles(e.dataTransfer.files);
  };

  const canSubmit = useMemo(() => {
    if (!footageReady || loading) return false;
    if (!isSimple) return true;
    return isSimpleStylePick(form.styleTemplate);
  }, [footageReady, loading, isSimple, form.styleTemplate]);

  const onSubmit = async () => {
    if (!canSubmit) return;
    if (sourceMode === "upload" && !files.length) return;
    if (sourceMode === "script" && scriptText.length < 12) return;

    const lockedPrefs = {
      styleTemplate: isSimple
        ? resolveSimpleStyleTemplate(form.styleTemplate)
        : resolveAdvancedStyleTemplate(form.styleTemplate),
      captionColor:
        form.captionColor?.trim() || DEFAULT_SIMPLE_CAPTION_COLOR,
      captionHighlight: form.captionHighlight === true,
      captionHighlightColor:
        form.captionHighlightColor?.trim() || DEFAULT_SIMPLE_HIGHLIGHT_COLOR,
    };

    const inputForRender: EditingInput = leanCaptionsInput(
      sourceMode === "script"
        ? {
            ...form,
            ...lockedPrefs,
            scriptContext: scriptText,
            elements: {
              ...normalizeEditElements(form.elements),
              behind: false,
            },
          }
        : {
            ...form,
            ...lockedPrefs,
          },
    );

    const batch = sourceMode === "upload" && files.length > 1;
    const queue = sourceMode === "script" ? [null as File | null] : files;

    setLoading(true);
    setError(null);
    setCompletedCount(0);
    setActiveStepIndex(0);
    setProgressLabel(
      sourceMode === "script"
        ? "Preparing script…"
        : batch
          ? `Batch · ${files.length} takes…`
          : "Preparing upload…",
    );

    try {
      const finishedJobIds: string[] = [];
      let lastSession: {
        jobId: string;
        edit: EditDoc;
        video: RenderedVideo;
        ideas?: EditIdeasPlan | null;
        styleTemplate?: string;
      } | null = null;

      for (let i = 0; i < queue.length; i++) {
        const current = queue[i];
        const label = batch
          ? `Take ${i + 1}/${queue.length}${current ? ` · ${current.name}` : ""}`
          : null;
        setActiveStepIndex(1);
        setProgressLabel(
          sourceMode === "script"
            ? "Generating voice + timed captions…"
            : `${label ? `${label} · ` : ""}Transcribing and sampling frames…`,
        );

        let analysis: VideoAnalysis;
        if (sourceMode === "script") {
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
          const fd = new FormData();
          fd.append("video", current!);
          const analyzeRes = await fetch("/api/editing/analyze", {
            method: "POST",
            body: fd,
          });
          const analyzeJson = (await analyzeRes.json()) as {
            analysis?: VideoAnalysis;
            error?: string;
          };
          if (!analyzeRes.ok || !analyzeJson.analysis) {
            throw new Error(
              analyzeJson.error ||
                `Video analysis failed${current ? ` (${current.name})` : ""}.`,
            );
          }
          analysis = analyzeJson.analysis;
        }

        const jobId = analysis.jobId;
        if (!jobId) throw new Error("Job was not saved. Try again.");
        const styleId: EditStyleId = "captions";

        setCompletedCount(2);
        setActiveStepIndex(2);
        const auto =
          String(inputForRender.styleTemplate ?? "") === "auto" ||
          !isStyleTemplateId(inputForRender.styleTemplate);
        setProgressLabel(
          `${label ? `${label} · ` : ""}${
            auto ? "AI picking style + rendering…" : `Rendering ${editStyleLabel(styleId)} edit…`
          }`,
        );

        const renderRes = await fetch("/api/editing/render", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jobId, styleId, input: inputForRender }),
        });
        const renderJson = (await renderRes.json()) as {
          video?: RenderedVideo;
          edit?: EditDoc;
          ideas?: EditIdeasPlan | null;
          stylePick?: { styleTemplate?: string } | null;
          previewUrl?: string;
          error?: string;
        };
        if (!renderRes.ok || !renderJson.video || !renderJson.edit || !renderJson.previewUrl) {
          throw new Error(
            renderJson.error ||
              `Video render failed${current ? ` (${current.name})` : ""}.`,
          );
        }

        finishedJobIds.push(jobId);
        lastSession = {
          jobId,
          edit: renderJson.edit,
          video: renderJson.video,
          ideas: renderJson.ideas,
          styleTemplate: renderJson.stylePick?.styleTemplate,
        };
      }

      if (!lastSession) throw new Error("Nothing rendered.");

      setCompletedCount(3);
      setActiveStepIndex(3);
      setProgressLabel(batch ? "Opening batch…" : "Opening editor…");
      const sessionInput: EditingInput = {
        ...inputForRender,
        styleTemplate:
          (isStyleTemplateId(lastSession.styleTemplate)
            ? lastSession.styleTemplate
            : inputForRender.styleTemplate) ?? "auto",
      };
      saveEditingSession({
        jobId: lastSession.jobId,
        input: sessionInput,
        previewUrl: livePreviewUrl(lastSession.jobId),
        edit: lastSession.edit,
        exported: lastSession.video,
        exportedKey: JSON.stringify(lastSession.edit),
        ideas: lastSession.ideas ?? undefined,
        createdAt: new Date().toISOString(),
      });
      if (batch && finishedJobIds.length > 1) {
        try {
          localStorage.setItem(
            "end-editing-batch",
            JSON.stringify({ jobIds: finishedJobIds, at: Date.now() }),
          );
        } catch {
          /* ignore */
        }
      }
      setCompletedCount(4);

      await new Promise((r) => setTimeout(r, FINAL_HOLD_MS));
      const go = () =>
        router.push(
          batch && finishedJobIds.length > 1
            ? "/tools/editing/saves?batch=1"
            : "/tools/editing/results",
        );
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

  if (!workflowMode && !loading) {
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm shadow-blue-600/25 hover:bg-blue-700"
            >
              <Save className="size-3.5" aria-hidden />
              My Saves
            </Link>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col justify-center gap-6 py-4">
          <div className="mx-auto max-w-xl text-center">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Free Tool
            </p>
            <h1 className="mt-2 flex items-center justify-center gap-2 text-2xl font-light tracking-tight md:text-3xl">
              <Clapperboard className="size-6 shrink-0 opacity-70" aria-hidden />
              Editing Workflow
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Pick how you want to edit. Start simple, or open the full toolkit.
            </p>
          </div>

          <div className="mx-auto grid w-full max-w-4xl gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => pickWorkflow("simple")}
              className={cn(
                "group flex flex-col gap-4 rounded-xl border border-border bg-card p-5 text-left shadow-sm transition",
                "hover:border-primary/50 hover:bg-primary/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              )}
            >
              <span className="inline-flex size-11 items-center justify-center rounded-xl border border-border bg-muted/40 text-foreground transition group-hover:border-primary/30 group-hover:bg-primary group-hover:text-primary-foreground">
                <Wand2 className="size-5" aria-hidden />
              </span>
              <span>
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-medium tracking-tight">
                    Simplified Workflow
                  </span>
                  <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-emerald-700 uppercase dark:text-emerald-400">
                    Fast
                  </span>
                </span>
                <span className="mt-1.5 block text-sm leading-snug text-muted-foreground">
                  Drop clips, pick one of four caption styles, set caption colour. Everything else is auto.
                </span>
              </span>
              <span className="mt-auto text-[11px] font-medium text-muted-foreground">
                Aspire · Soft · Dual Pill · Glow
              </span>
            </button>

            <button
              type="button"
              onClick={() => pickWorkflow("advanced")}
              className={cn(
                "group flex flex-col gap-4 rounded-xl border border-border bg-card p-5 text-left shadow-sm transition",
                "hover:border-primary/50 hover:bg-primary/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              )}
            >
              <span className="inline-flex size-11 items-center justify-center rounded-xl border border-border bg-muted/40 text-foreground transition group-hover:border-primary/30 group-hover:bg-primary group-hover:text-primary-foreground">
                <SlidersHorizontal className="size-5" aria-hidden />
              </span>
              <span>
                <span className="text-base font-medium tracking-tight">
                  Advanced Workflow
                </span>
                <span className="mt-1.5 block text-sm leading-snug text-muted-foreground">
                  Full template library, caption colour, Auto/Random, script-to-voice, and batch.
                </span>
              </span>
              <span className="mt-auto text-[11px] font-medium text-muted-foreground">
                More control before the live editor
              </span>
            </button>
          </div>
        </div>

        {resume ? (
          <ResumeStickyBar jobId={resume.jobId} label={resume.label} />
        ) : null}
      </div>
    );
  }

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
                ? "AI + OpenAI TTS + Whisper"
                : "AI style pick + Whisper + ffmpeg"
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
              : files.length > 1
                ? `Batching ${files.length} takes. AI styles each, then you open them from Saves.`
                : "AI picks a pack, then captions + hook render. Usually under a minute."}
          </p>
        </div>
      </div>
    );
  }

  if (isSimple) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <form
          className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card shadow"
          onSubmit={(e) => {
            e.preventDefault();
            if (!footageReady) {
              setError("Add a video first.");
              return;
            }
            setError(null);
            void onSubmit();
          }}
        >
          <div className="relative flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 md:px-5">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={backToChooser}
                className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                <ArrowLeft className="size-3.5" aria-hidden />
                Workflows
              </button>
              <span className="text-muted-foreground/40" aria-hidden>
                /
              </span>
              <h1 className="flex flex-wrap items-center gap-2 text-lg font-light tracking-tight md:text-xl">
                <Clapperboard className="size-4 shrink-0 opacity-70" aria-hidden />
                <span>Editing Workflow</span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-[10px] font-medium tracking-[0.18em] text-foreground uppercase shadow-sm">
                  <Wand2 className="size-3 text-emerald-600 dark:text-emerald-400" aria-hidden />
                  Simplified
                </span>
              </h1>
            </div>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              <div className="hidden items-center gap-1 text-[10px] font-medium text-muted-foreground sm:flex">
                <span className="rounded-md border border-border bg-background/80 px-1.5 py-0.5">
                  {files.length > 1 ? `Batch · ${files.length}` : "Clips"}
                </span>
                <span aria-hidden className="opacity-40">
                  →
                </span>
                <span className="inline-flex items-center gap-1 rounded-md border border-border bg-background/80 px-1.5 py-0.5">
                  <Wand2 className="size-2.5 opacity-70" aria-hidden />
                  Style
                </span>
                <span aria-hidden className="opacity-40">
                  →
                </span>
                <span className="rounded-md border border-border bg-background/80 px-1.5 py-0.5">
                  Done
                </span>
              </div>
              <Link
                href="/tools/editing/saves"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm shadow-blue-600/25 hover:bg-blue-700"
              >
                <Save className="size-3.5" aria-hidden />
                My Saves
              </Link>
            </div>
          </div>

          <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <section className="flex min-h-0 flex-col gap-3 overflow-hidden border-b border-border p-4 lg:border-r lg:border-b-0 md:p-5">
              <div className="flex shrink-0 items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">Your Clips</p>
                  <p className="text-xs text-muted-foreground">
                    Drop takes · we auto-edit the rest
                  </p>
                </div>
                {files.length ? (
                  <button
                    type="button"
                    onClick={clearFile}
                    className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                  >
                    Clear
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
                  "relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-dashed transition-all",
                  dragOver
                    ? "border-primary bg-primary/[0.04] ring-2 ring-foreground/15"
                    : file
                      ? "border-border bg-background"
                      : "border-border bg-muted/20 hover:border-primary/35 hover:bg-muted/35",
                )}
              >
                {!files.length ? (
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="flex min-h-[140px] flex-1 flex-col items-center justify-center gap-2 px-4 py-6 text-center"
                  >
                    <span className="relative inline-flex size-10 items-center justify-center rounded-xl border border-border bg-background shadow-sm">
                      <Film className="size-4 text-foreground" aria-hidden />
                      <span className="absolute -right-1 -bottom-1 inline-flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Upload className="size-2.5" strokeWidth={2.5} />
                      </span>
                    </span>
                    <div>
                      <p className="text-sm font-medium">Drop Takes Here</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        MP4 / MOV ·{" "}
                        <span className="font-medium text-foreground underline underline-offset-2">
                          Browse
                        </span>
                      </p>
                    </div>
                  </button>
                ) : (
                  <div className="flex min-h-0 flex-1 flex-col">
                    <div className="relative min-h-0 flex-1 bg-black">
                      <video
                        src={previewUrl ?? undefined}
                        controls
                        className="absolute inset-0 size-full object-contain"
                      />
                      {files.length > 1 ? (
                        <span className="absolute top-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-medium tracking-wide text-white uppercase backdrop-blur-sm">
                          Batch · {files.length}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-3 py-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium">
                          {files.length === 1
                            ? file!.name
                            : `${files.length} takes ready`}
                        </p>
                        <p className="text-[10px] text-muted-foreground">
                          {files.length === 1
                            ? `${(file!.size / 1_000_000).toFixed(1)} MB`
                            : "Same style on every take"}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 shrink-0 rounded-full px-2.5 text-[11px] font-normal"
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
                  multiple
                  accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.m4v"
                  className="hidden"
                  onChange={(e) => acceptFiles(e.target.files)}
                />
              </div>
            </section>

            <section className="flex min-h-0 flex-col gap-3 overflow-hidden p-4 md:p-5">
              <div className="shrink-0">
                <p className="text-sm font-medium tracking-tight">Caption Style</p>
                <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
                  Lock a pack, randomise, or let AI choose. Everything else stays automatic.
                </p>
              </div>

              <div className="grid min-h-0 flex-1 grid-cols-3 grid-rows-2 content-stretch gap-2.5">
                {simpleStyleTemplates().map((t) => {
                  const active =
                    isStyleTemplateId(form.styleTemplate) &&
                    form.styleTemplate === t.id;
                  return (
                    <StyleTemplateCard
                      key={t.id}
                      dense
                      template={t}
                      active={active}
                      videoSrc={previewUrl}
                      captionColor={
                        form.captionColor || DEFAULT_SIMPLE_CAPTION_COLOR
                      }
                      captionHighlightColor={
                        form.captionHighlight
                          ? form.captionHighlightColor ||
                            DEFAULT_SIMPLE_HIGHLIGHT_COLOR
                          : null
                      }
                      onPick={() =>
                        setForm((p) =>
                          leanCaptionsInput({
                            ...p,
                            styleTemplate: t.id,
                            captionColor:
                              p.captionColor || DEFAULT_SIMPLE_CAPTION_COLOR,
                          }),
                        )
                      }
                    />
                  );
                })}

                <button
                  type="button"
                  onClick={() =>
                    setForm((p) =>
                      leanCaptionsInput({
                        ...p,
                        styleTemplate: "random",
                        captionColor:
                          p.captionColor || DEFAULT_SIMPLE_CAPTION_COLOR,
                      }),
                    )
                  }
                  className={cn(
                    "flex h-full min-h-0 flex-col items-center justify-center gap-2 rounded-xl border px-3 py-4 text-center transition",
                    form.styleTemplate === "random"
                      ? "border-emerald-500 bg-emerald-500/[0.06] ring-2 ring-emerald-500"
                      : "border-border bg-muted/20 hover:border-primary/40 hover:bg-muted/35",
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex size-10 items-center justify-center rounded-xl border",
                      form.styleTemplate === "random"
                        ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                        : "border-border bg-background text-foreground",
                    )}
                  >
                    <Shuffle className="size-4" aria-hidden />
                  </span>
                  <span>
                    <span
                      className={cn(
                        "block text-[13px] font-medium tracking-tight",
                        form.styleTemplate === "random"
                          ? "font-semibold text-emerald-700 dark:text-emerald-400"
                          : "text-foreground",
                      )}
                    >
                      Randomise
                    </span>
                    <span
                      className={cn(
                        "mt-1 block text-[10px] leading-snug",
                        form.styleTemplate === "random"
                          ? "text-emerald-800/70 dark:text-emerald-300/70"
                          : "text-muted-foreground",
                      )}
                    >
                      Surprise pick from the four packs
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setForm((p) =>
                      leanCaptionsInput({
                        ...p,
                        styleTemplate: "auto",
                        captionColor:
                          p.captionColor || DEFAULT_SIMPLE_CAPTION_COLOR,
                      }),
                    )
                  }
                  className={cn(
                    "flex h-full min-h-0 flex-col items-center justify-center gap-2 rounded-xl border px-3 py-4 text-center transition",
                    form.styleTemplate === "auto"
                      ? "border-emerald-500 bg-emerald-500/[0.06] ring-2 ring-emerald-500"
                      : "border-border bg-muted/20 hover:border-primary/40 hover:bg-muted/35",
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex size-10 items-center justify-center overflow-hidden rounded-xl border",
                      form.styleTemplate === "auto"
                        ? "border-emerald-500/30 bg-emerald-500/15"
                        : "border-border bg-background",
                    )}
                  >
                    <Image
                      src="/icon-512.png?v=mi-1"
                      alt=""
                      width={28}
                      height={28}
                      className="size-7 rounded-md object-cover"
                      unoptimized
                      aria-hidden
                    />
                  </span>
                  <span>
                    <span
                      className={cn(
                        "block text-[13px] font-medium tracking-tight",
                        form.styleTemplate === "auto"
                          ? "font-semibold text-emerald-700 dark:text-emerald-400"
                          : "text-foreground",
                      )}
                    >
                      END Picks
                    </span>
                    <span
                      className={cn(
                        "mt-1 block text-[10px] leading-snug",
                        form.styleTemplate === "auto"
                          ? "text-emerald-800/70 dark:text-emerald-300/70"
                          : "text-muted-foreground",
                      )}
                    >
                      Best pack for this take
                    </span>
                  </span>
                </button>
              </div>

              <div className="flex shrink-0 flex-col gap-2.5 border-t border-border pt-3">
                <CaptionColorRow
                  label="Caption"
                  value={form.captionColor || DEFAULT_SIMPLE_CAPTION_COLOR}
                  onChange={(hex) =>
                    setForm((p) => ({ ...p, captionColor: hex }))
                  }
                />

                <label className="inline-flex w-fit cursor-pointer items-center gap-2 text-xs text-foreground">
                  <input
                    type="checkbox"
                    className="size-3.5 rounded border-border accent-emerald-600"
                    checked={form.captionHighlight === true}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        captionHighlight: e.target.checked,
                        captionHighlightColor:
                          p.captionHighlightColor ||
                          DEFAULT_SIMPLE_HIGHLIGHT_COLOR,
                      }))
                    }
                  />
                  Highlight spoken word
                </label>

                {form.captionHighlight ? (
                  <CaptionColorRow
                    label="Highlight"
                    value={
                      form.captionHighlightColor ||
                      DEFAULT_SIMPLE_HIGHLIGHT_COLOR
                    }
                    onChange={(hex) =>
                      setForm((p) => ({ ...p, captionHighlightColor: hex }))
                    }
                  />
                ) : null}
              </div>
            </section>
          </div>

          {error ? (
            <p className="shrink-0 border-t border-destructive/20 bg-destructive/5 px-4 py-2 text-sm text-destructive md:px-5">
              {error}
            </p>
          ) : null}

          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/20 px-4 py-3 md:px-5">
            <p className="text-xs text-muted-foreground">
              {form.styleTemplate === "auto"
                ? files.length > 1
                  ? `${files.length} takes · AI styles each + colour`
                  : "AI picks style + colour → render → editor"
                : form.styleTemplate === "random"
                  ? files.length > 1
                    ? `${files.length} takes · randomised style + colour`
                    : "Random style + colour → render → editor"
                  : files.length > 1
                    ? `${files.length} takes · locked style + colour`
                    : "Locked style + colour → render → editor"}
            </p>
            <Button type="submit" className="rounded-full" disabled={!canSubmit}>
              {files.length > 1 ? (
                <Wand2 className="size-3.5" aria-hidden />
              ) : (
                <Clapperboard className="size-3.5" aria-hidden />
              )}
              {files.length > 1 ? `Batch ${files.length}` : "RenderEdit"}
            </Button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={backToChooser}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Workflows
        </button>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <span className="rounded-full border border-border px-3 py-1 text-[11px] tracking-wide text-muted-foreground uppercase">
            <span className="font-medium text-emerald-600 dark:text-emerald-400">
              Live
            </span>
            {" · MP4 Render"}
          </span>
          <Link
            href="/tools/editing/saves"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm shadow-blue-600/25 hover:bg-blue-700"
          >
            <Save className="size-3.5" aria-hidden />
            My Saves
          </Link>
        </div>
      </div>

      <form
        className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card shadow"
        onSubmit={(e) => {
          e.preventDefault();
          if (!footageReady) {
            setError(
              sourceMode === "script"
                ? "Paste a script first."
                : "Add a video first.",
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
          <div className="relative flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="flex flex-wrap items-center gap-2 text-xl font-light tracking-tight md:text-2xl">
                <Clapperboard className="size-5 shrink-0 opacity-70" aria-hidden />
                <span>Editing Workflow</span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-[10px] font-medium tracking-[0.18em] text-foreground uppercase shadow-sm">
                  <SlidersHorizontal className="size-3" aria-hidden />
                  Advanced
                </span>
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Set footage, caption colour, and pack. AI fills the rest, then you fine-tune live.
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
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <span className="rounded-md border border-border bg-background/80 px-2 py-1">
                  {sourceMode === "script"
                    ? "Script"
                    : files.length > 1
                      ? `Batch · ${files.length}`
                      : "Footage"}
                </span>
                <span aria-hidden className="opacity-40">→</span>
                <span className="inline-flex items-center gap-1 rounded-md border border-border bg-background/80 px-2 py-1">
                  <Sparkles className="size-3 opacity-70" aria-hidden />
                  Style
                </span>
                <span aria-hidden className="opacity-40">→</span>
                <span className="rounded-md border border-border bg-background/80 px-2 py-1">
                  Edit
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
                  Upload footage or generate from script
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
                  label: "From script",
                  hint: "AI voice",
                  icon: <Mic2 className="size-3.5" />,
                },
              ]}
            />

            {sourceMode === "upload" ? (
              <div className="space-y-2">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <Label>Raw footage</Label>
                    <Hint>
                      MP4 / MOV / WebM · max {MAX_MB}MB each · multi-select for batch
                    </Hint>
                  </div>
                  {files.length ? (
                    <button
                      type="button"
                      onClick={clearFile}
                      className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                    >
                      Remove all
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
                      ? "border-primary bg-primary/[0.04] ring-2 ring-foreground/15"
                      : file
                        ? "border-border bg-background"
                        : "border-border bg-muted/20 hover:border-primary/35 hover:bg-muted/35",
                  )}
                >
                  {!files.length ? (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="flex w-full flex-col items-center gap-2.5 px-4 py-8 text-center"
                    >
                      <span className="relative inline-flex size-12 items-center justify-center rounded-2xl border border-border bg-background shadow-sm">
                        <Film className="size-4 text-foreground" aria-hidden />
                        <span className="absolute -right-1 -bottom-1 inline-flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <Upload className="size-2.5" strokeWidth={2.5} />
                        </span>
                      </span>
                      <div>
                        <p className="text-sm font-medium">Drop takes here</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          One file or a batch ·{" "}
                          <span className="font-medium text-foreground underline underline-offset-2">
                            Browse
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
                        {files.length > 1 ? (
                          <span className="absolute top-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-medium tracking-wide text-white uppercase backdrop-blur-sm">
                            Batch · {files.length}
                          </span>
                        ) : null}
                      </div>
                      <div className="space-y-2 border-t border-border px-3 py-2.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {files.length === 1
                                ? file!.name
                                : `${files.length} takes ready`}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {files.length === 1
                                ? `${(file!.size / 1_000_000).toFixed(1)} MB`
                                : "AI styles each, then open from Saves"}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="shrink-0 rounded-full font-normal"
                            onClick={() => fileRef.current?.click()}
                          >
                            {files.length > 1 ? "Add / replace" : "Replace"}
                          </Button>
                        </div>
                        {files.length > 1 ? (
                          <ul className="flex max-h-28 flex-col gap-1 overflow-y-auto">
                            {files.map((f, i) => (
                              <li
                                key={`${f.name}-${f.size}-${i}`}
                                className="flex items-center gap-2 rounded-lg border border-border/70 bg-muted/20 px-2 py-1.5"
                              >
                                <button
                                  type="button"
                                  className="min-w-0 flex-1 truncate text-left text-[11px] font-medium hover:underline"
                                  onClick={() => {
                                    if (previewUrl) URL.revokeObjectURL(previewUrl);
                                    setPreviewUrl(URL.createObjectURL(f));
                                    // Move selected to front for preview clarity.
                                    setFiles((prev) => {
                                      const next = [...prev];
                                      const [picked] = next.splice(i, 1);
                                      return picked ? [picked, ...next] : next;
                                    });
                                  }}
                                  title="Preview this take"
                                >
                                  {i + 1}. {f.name}
                                </button>
                                <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                                  {(f.size / 1_000_000).toFixed(1)}MB
                                </span>
                                <button
                                  type="button"
                                  className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground"
                                  aria-label={`Remove ${f.name}`}
                                  onClick={() => {
                                    setFiles((prev) => {
                                      const next = prev.filter((_, k) => k !== i);
                                      if (!next.length) {
                                        if (previewUrl) URL.revokeObjectURL(previewUrl);
                                        setPreviewUrl(null);
                                        return [];
                                      }
                                      if (i === 0) {
                                        if (previewUrl) URL.revokeObjectURL(previewUrl);
                                        setPreviewUrl(URL.createObjectURL(next[0]!));
                                      }
                                      return next;
                                    });
                                  }}
                                >
                                  <X className="size-3.5" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    </div>
                  )}
                  <input
                    ref={fileRef}
                    type="file"
                    multiple
                    accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.m4v"
                    className="hidden"
                    onChange={(e) => acceptFiles(e.target.files)}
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
                  placeholder="Hook first. Keep it short-form. This becomes the voiceover and captions."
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
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background text-muted-foreground hover:border-primary/30 hover:text-foreground",
                          )}
                        >
                          <span className="block text-xs font-medium">
                            {v.label}
                          </span>
                          <span
                            className={cn(
                              "block text-[10px]",
                              active
                                ? "text-primary-foreground/70"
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

            <details open className="group rounded-xl border border-border bg-muted/15 open:bg-muted/25">
              <summary className="cursor-pointer list-none px-3.5 py-2.5 text-sm font-medium marker:content-none [&::-webkit-details-marker]:hidden">
                <span className="flex items-center justify-between gap-2">
                  <span>Optional details</span>
                  <span className="text-[11px] font-normal text-muted-foreground group-open:hidden">
                    Name · topic
                  </span>
                </span>
              </summary>
              <div className="grid gap-3 border-t border-border px-3.5 py-3 sm:grid-cols-2">
                <div>
                  <Label>Creator name</Label>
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
                  <Label>Topic</Label>
                  <IconField icon={<Tags className="size-4" aria-hidden />}>
                    <FieldInput
                      className="mt-0 pl-14"
                      value={form.niche}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, niche: e.target.value }))
                      }
                      placeholder="Helps AI, e.g. agency growth"
                    />
                  </IconField>
                </div>
              </div>
            </details>
          </section>

          {/* Style pane */}
          <section className="min-h-0 space-y-4 overflow-y-auto p-5 md:p-6">
            <div>
              <p className="text-sm font-medium">Style & captions</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Colour now, pack now or Auto. Everything else stays editable after render.
              </p>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() =>
                  setForm((p) =>
                    leanCaptionsInput({
                      ...p,
                      styleTemplate: "auto",
                      captionColor:
                        p.captionColor || DEFAULT_SIMPLE_CAPTION_COLOR,
                    }),
                  )
                }
                className={cn(
                  "flex items-start gap-3 rounded-2xl border px-3.5 py-3 text-left transition",
                  String(form.styleTemplate ?? "auto") === "auto"
                    ? "border-emerald-500 bg-emerald-500/[0.06] ring-2 ring-emerald-500"
                    : "border-border hover:border-primary/40",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 inline-flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border",
                    String(form.styleTemplate ?? "auto") === "auto"
                      ? "border-emerald-500/30 bg-emerald-500/15"
                      : "border-border bg-muted/40",
                  )}
                >
                  <Image
                    src="/icon-512.png?v=mi-1"
                    alt=""
                    width={28}
                    height={28}
                    className="size-7 rounded-md object-cover"
                    unoptimized
                    aria-hidden
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">END Picks</span>
                    <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-emerald-700 uppercase dark:text-emerald-400">
                      Recommended
                    </span>
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                    Best pack per take from your library.
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setForm((p) =>
                    leanCaptionsInput({
                      ...p,
                      styleTemplate: "random",
                      captionColor:
                        p.captionColor || DEFAULT_SIMPLE_CAPTION_COLOR,
                    }),
                  )
                }
                className={cn(
                  "flex items-start gap-3 rounded-2xl border px-3.5 py-3 text-left transition",
                  form.styleTemplate === "random"
                    ? "border-emerald-500 bg-emerald-500/[0.06] ring-2 ring-emerald-500"
                    : "border-border hover:border-primary/40",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-xl border",
                    form.styleTemplate === "random"
                      ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                      : "border-border bg-muted/40 text-foreground",
                  )}
                >
                  <Shuffle className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="text-sm font-medium">Randomise</span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                    Surprise pack from the full template library.
                  </span>
                </span>
              </button>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Or lock a pack
                </p>
                {isStyleTemplateId(form.styleTemplate) ||
                form.styleTemplate === "random" ? (
                  <button
                    type="button"
                    className="text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                    onClick={() =>
                      setForm((p) =>
                        leanCaptionsInput({ ...p, styleTemplate: "auto" }),
                      )
                    }
                  >
                    Back to Auto
                  </button>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {(stylesExpanded
                  ? [...featuredStyleTemplates(), ...moreStyleTemplates()]
                  : featuredStyleTemplates()
                ).map((t) => {
                  const active =
                    isStyleTemplateId(form.styleTemplate) &&
                    form.styleTemplate === t.id;
                  return (
                    <StyleTemplateCard
                      key={t.id}
                      template={t}
                      active={active}
                      videoSrc={previewUrl}
                      captionColor={
                        form.captionColor || DEFAULT_SIMPLE_CAPTION_COLOR
                      }
                      captionHighlightColor={
                        form.captionHighlight
                          ? form.captionHighlightColor ||
                            DEFAULT_SIMPLE_HIGHLIGHT_COLOR
                          : null
                      }
                      onPick={() =>
                        setForm((p) =>
                          leanCaptionsInput({
                            ...p,
                            styleTemplate: t.id as StyleTemplateId,
                            captionColor:
                              p.captionColor || DEFAULT_SIMPLE_CAPTION_COLOR,
                          }),
                        )
                      }
                    />
                  );
                })}
              </div>
              {moreStyleTemplates().length ? (
                <button
                  type="button"
                  className="mt-2 text-left text-[11px] font-medium text-primary underline-offset-2 hover:underline dark:text-white"
                  onClick={() => setStylesExpanded((v) => !v)}
                >
                  {stylesExpanded
                    ? "Show fewer templates"
                    : `View more templates (${moreStyleTemplates().length})`}
                </button>
              ) : null}
            </div>

            <div className="space-y-2.5 border-t border-border pt-3">
              <CaptionColorRow
                label="Caption"
                value={form.captionColor || DEFAULT_SIMPLE_CAPTION_COLOR}
                onChange={(hex) =>
                  setForm((p) => ({ ...p, captionColor: hex }))
                }
              />
              <label className="inline-flex w-fit cursor-pointer items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  className="size-3.5 rounded border-border accent-emerald-600"
                  checked={form.captionHighlight === true}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      captionHighlight: e.target.checked,
                      captionHighlightColor:
                        p.captionHighlightColor ||
                        DEFAULT_SIMPLE_HIGHLIGHT_COLOR,
                    }))
                  }
                />
                Highlight spoken word
              </label>
              {form.captionHighlight ? (
                <CaptionColorRow
                  label="Highlight"
                  value={
                    form.captionHighlightColor ||
                    DEFAULT_SIMPLE_HIGHLIGHT_COLOR
                  }
                  onChange={(hex) =>
                    setForm((p) => ({ ...p, captionHighlightColor: hex }))
                  }
                />
              ) : null}
            </div>

            <p className="text-xs text-muted-foreground">
              {String(form.styleTemplate ?? "auto") === "auto"
                ? files.length > 1
                  ? `Batch of ${files.length}: each take gets its own AI pick + your colours.`
                  : "AI chooses the pack after analyse. Your caption colour still applies."
                : form.styleTemplate === "random"
                  ? "One random pack at render · colour and highlight stay yours."
                  : STYLE_TEMPLATES.find((t) => t.id === form.styleTemplate)
                      ?.summary}
            </p>
          </section>
        </div>

        {error ? (
          <p className="shrink-0 border-t border-destructive/20 bg-destructive/5 px-5 py-2.5 text-sm text-destructive md:px-6">
            {error}
          </p>
        ) : null}

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/20 px-5 py-3.5 md:px-6">
          <p className="max-w-[20rem] text-xs leading-snug text-muted-foreground sm:max-w-none">
            {sourceMode === "script"
              ? "Voice + canvas first, then edit live · kept ~1 hour"
              : files.length > 1
                ? `${files.length} takes · styles + colours · open from Saves when done`
                : form.styleTemplate === "random"
                  ? "Random pack + your colours → live editor · kept ~1 hour"
                  : String(form.styleTemplate ?? "auto") === "auto"
                    ? "AI picks pack → render → live editor · kept ~1 hour"
                    : "Locked pack + your colours → live editor · kept ~1 hour"}
          </p>
          <Button
            type="submit"
            className="rounded-full"
            disabled={!canSubmit}
          >
            {files.length > 1 && sourceMode === "upload" ? (
              <Sparkles className="size-3.5" aria-hidden />
            ) : (
              <Clapperboard className="size-3.5" aria-hidden />
            )}
            {sourceMode === "script"
              ? "Generate & open editor"
              : files.length > 1
                ? `Batch edit ${files.length}`
                : "Render & open editor"}
          </Button>
        </div>
      </form>
    </div>
  );
}
