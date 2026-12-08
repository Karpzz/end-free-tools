"use client";

import {
  Clapperboard,
  Dices,
  Film,
  GalleryVerticalEnd,
  Images,
  Loader2,
  Minus,
  Music2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type DragEvent,
} from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Dropdown } from "@/components/ui/dropdown";
import {
  blastPackToClipGenImport,
  tryParseClipBlastPack,
  type ClipBlastPack,
} from "@/lib/clip-blast-pack";
import {
  CLIP_GEN_BATCH_MAX,
  CLIP_GEN_BATCH_PRESETS,
  CLIP_GEN_BROLL_MAX,
  CLIP_GEN_STYLES,
  clampClipCount,
  clampClipDuration,
  clearClipGenImport,
  formatViralPostsForClipGen,
  loadClipGenImport,
  assignDistinctClipGenStyles,
  randomClipGenStyleId,
  type ClipGenBrollMode,
  type ClipGenCaptionDesign,
  type ClipGenImportPayload,
  type ClipGenJobTag,
  type ClipGenPlannedClip,
  type ClipGenStyleId,
  type ClipGenStyleMode,
} from "@/lib/clip-gen-shared";
import {
  buildStickyScriptSvg,
  CLIP_GEN_PREVIEW_STICKY,
} from "@/lib/clip-gen-sticky-svg";
import { VIRAL_BEDS, type BgMusicBedChoice } from "@/lib/edit-music-catalog";
import {
  normalizeViralScriptsResult,
  VIRAL_SCRIPTS_RESULT_KEY,
} from "@/lib/viral-scripts";
import { VIRAL_SCRIPTS_PROGRESS_KEY } from "@/lib/viral-scripts-progressive";
import { cn } from "@/lib/utils";

const isDev = process.env.NODE_ENV === "development";

const DEV_SAMPLE_SOURCE = [
  "One business means broke in 5 years",
  "If you only have one business, you will be broke in 5 years.",
  "Business one pays rent. Business two builds equity you never touch.",
  "",
  "---",
  "",
  "Stop selling time",
  "If your income dies when you sleep, you do not own a business. You own a job with extra risk.",
  "",
  "---",
  "",
  "Proof over flex",
  "Show the receipt, not the lifestyle. Operators buy systems. Tourists buy vibes.",
  "",
  "---",
  "",
  "Telegram is the close",
  "The feed is for attention. The chat is for money. Send them somewhere you can answer.",
].join("\n");

type PackSource = "upload" | "mriliquid" | "luxury" | "found";
type MachineStep = "brief" | "queue";

type PackPreview = {
  pack: string;
  label: string;
  total: number;
  findId?: string;
  queries?: string[];
  sample: { code: string; thumb: string | null; video?: string | null }[];
};

const LOCAL_PACK_BUTTONS: {
  id: Exclude<PackSource, "upload" | "found">;
  label: string;
}[] = [
  { id: "mriliquid", label: "Pack · @mr.iliquid" },
  { id: "luxury", label: "Pack · @Luxury" },
];

/** Collapsed pack / upload thumb grid — expand with View all. */
const PACK_PREVIEW_COLLAPSED = 12;

const JOB_LABEL: Record<ClipGenJobTag, string> = {
  reach: "Reach",
  trust: "Trust",
  proof: "Proof",
  desire: "Desire",
};

function loadViralScriptsFallback(): ClipGenImportPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const progressive = sessionStorage.getItem(VIRAL_SCRIPTS_PROGRESS_KEY);
    if (progressive) {
      const parsed = JSON.parse(progressive) as {
        form?: {
          contentGoal?: string;
          niche?: string;
          audience?: string;
          businessName?: string;
        };
        result?: unknown;
      };
      const result = normalizeViralScriptsResult(parsed?.result);
      if (result?.platformPosts?.length) {
        return {
          goal: parsed.form?.contentGoal || "",
          niche: parsed.form?.niche,
          audience: parsed.form?.audience,
          businessName: parsed.form?.businessName,
          contentGoal: parsed.form?.contentGoal,
          posts: result.platformPosts,
          clipCount: Math.min(
            CLIP_GEN_BATCH_MAX,
            Math.max(6, result.platformPosts.length),
          ),
        };
      }
    }
    const legacy = sessionStorage.getItem(VIRAL_SCRIPTS_RESULT_KEY);
    if (!legacy) return null;
    const parsed = JSON.parse(legacy) as {
      form?: ClipGenImportPayload;
      result?: unknown;
    };
    const result = normalizeViralScriptsResult(parsed?.result ?? parsed);
    if (!result?.platformPosts?.length) return null;
    return {
      goal: parsed.form?.contentGoal || "",
      niche: parsed.form?.niche,
      audience: parsed.form?.audience,
      businessName: parsed.form?.businessName,
      posts: result.platformPosts,
      clipCount: Math.min(
        CLIP_GEN_BATCH_MAX,
        Math.max(6, result.platformPosts.length),
      ),
    };
  } catch {
    return null;
  }
}

const PLAN_STAGES = [
  { at: 0, label: "Reading source" },
  { at: 18, label: "Cutting to useful lines" },
  { at: 42, label: "Assigning jobs & lengths" },
  { at: 68, label: "Writing sticky mid text" },
  { at: 88, label: "Assembling visual queue" },
] as const;

function PlanProgressScreen({
  clipCount,
  goal,
  progress,
}: {
  clipCount: number;
  goal: string;
  progress: number;
}) {
  const stage =
    [...PLAN_STAGES].reverse().find((s) => progress >= s.at) ?? PLAN_STAGES[0]!;
  const pct = Math.min(100, Math.max(4, Math.round(progress)));

  return (
    <div className="relative flex min-h-[min(70vh,640px)] flex-col items-center justify-center overflow-hidden px-6 py-16 text-center">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, color-mix(in oklab, var(--muted) 40%, transparent), transparent)",
        }}
      />
      {/* Fixed circle — % ellipses stretch tacky on the wide page */}
      <div
        aria-hidden
        className="pointer-events-none absolute top-[12%] left-1/2 size-[min(420px,70vw)] -translate-x-1/2 rounded-full bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.55)_0%,transparent_68%)] blur-2xl dark:bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.14)_0%,transparent_68%)]"
      />
      <div className="relative w-full max-w-md space-y-8">
        <div className="space-y-3">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-black/8 bg-white/80 px-2.5 py-1 text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase shadow-sm dark:border-white/10 dark:bg-white/10">
            <GalleryVerticalEnd className="size-3 opacity-70" aria-hidden />
            Building queue
          </p>
          <h2 className="text-2xl font-light tracking-tight md:text-3xl">
            Planning {clipCount} piece{clipCount === 1 ? "" : "s"} of content
          </h2>
          <p className="mx-auto max-w-sm text-sm text-muted-foreground">
            {goal.trim()
              ? goal.trim().slice(0, 120)
              : "Claude is dissecting your source into sticky mid-screen punches."}
          </p>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            <span>{stage.label}</span>
            <span className="font-mono normal-case tabular-nums">{pct}%</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-muted/80 ring-1 ring-black/5 dark:ring-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-zinc-700 via-zinc-900 to-zinc-600 transition-[width] duration-500 ease-out dark:from-zinc-200 dark:via-white dark:to-zinc-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <ul className="space-y-2 text-left">
          {PLAN_STAGES.map((s) => {
            const done = progress > s.at + 12;
            const active = stage.at === s.at;
            return (
              <li
                key={s.label}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition",
                  active
                    ? "border-foreground/25 bg-foreground text-background"
                    : done
                      ? "border-border bg-muted/30 text-foreground"
                      : "border-transparent text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-mono",
                    active
                      ? "border-background/30"
                      : done
                        ? "border-foreground/20 bg-foreground text-background"
                        : "border-border",
                  )}
                >
                  {done && !active ? "✓" : active ? "…" : ""}
                </span>
                {s.label}
              </li>
            );
          })}
        </ul>

        <p className="text-[11px] text-muted-foreground">
          Keep this tab open · usually under a minute
        </p>
      </div>
    </div>
  );
}

/** Mid sticky caption paint — Clip Machine has no hooks. */
function StyleCaptionPreview({
  styleId,
  text,
  design,
  className,
}: {
  styleId: ClipGenStyleId;
  text?: string;
  design?: ClipGenCaptionDesign | null;
  className?: string;
}) {
  const overlay = useMemo(
    () =>
      buildStickyScriptSvg(
        text?.trim() || CLIP_GEN_PREVIEW_STICKY,
        styleId,
        design,
      ),
    [styleId, text, design],
  );
  return (
    <div className={cn("pointer-events-none absolute inset-0", className)}>
      <div
        className="absolute inset-0 [&>svg]:absolute [&>svg]:inset-0 [&>svg]:size-full"
        dangerouslySetInnerHTML={{ __html: overlay }}
      />
    </div>
  );
}

function PhonePreview({ styleId }: { styleId: ClipGenStyleId }) {
  return (
    <div className="relative mx-auto w-[132px] shrink-0 sm:w-[148px]">
      <div className="absolute -inset-3 rounded-[2rem] bg-[radial-gradient(circle_at_40%_10%,rgba(255,255,255,0.28),transparent_65%),radial-gradient(circle_at_90%_90%,rgba(255,255,255,0.1),transparent_60%)] blur-2xl dark:bg-[radial-gradient(circle_at_40%_10%,rgba(255,255,255,0.1),transparent_65%)]" />
      <div className="relative overflow-hidden rounded-[1.35rem] border border-black/10 bg-black shadow-[0_20px_50px_-18px_rgba(0,0,0,0.45)] ring-1 ring-white/40 dark:border-white/15 dark:ring-white/10">
        <div className="relative aspect-[9/16] bg-black">
          <StyleCaptionPreview styleId={styleId} />
          <div className="absolute inset-x-0 bottom-2.5 flex items-center justify-between px-2.5">
            <span className="rounded-full bg-white/90 px-1.5 py-0.5 text-[8px] font-semibold tracking-wide text-zinc-900 shadow-sm">
              9:16
            </span>
            <span className="rounded-full bg-black/45 px-1.5 py-0.5 text-[8px] text-white/90 backdrop-blur-sm">
              preview
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

type QueueMedia = {
  kind: "video" | "image";
  src: string;
  poster?: string | null;
};

function QueueCard({
  clip,
  styleId,
  media,
  onChange,
  onRemove,
}: {
  clip: ClipGenPlannedClip;
  styleId: ClipGenStyleId;
  media: QueueMedia | null;
  onChange: (next: ClipGenPlannedClip) => void;
  onRemove: () => void;
}) {
  const sid = clip.styleId || styleId;
  const styleLabel =
    CLIP_GEN_STYLES.find((s) => s.id === sid)?.label ?? sid;
  const hasMedia = Boolean(media?.src || media?.kind === "video");
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-background shadow-sm">
      <div className="relative aspect-[9/16] bg-black">
        {media?.kind === "video" ? (
          <video
            key={media.src}
            src={media.src}
            poster={media.poster || undefined}
            muted
            playsInline
            autoPlay
            loop
            className="absolute inset-0 size-full object-cover"
          />
        ) : media?.src ? (
          <Image
            src={media.src}
            alt=""
            fill
            className="object-cover opacity-90"
            sizes="200px"
            unoptimized
          />
        ) : (
          <div className="absolute inset-0 bg-black" />
        )}
        {hasMedia ? (
          <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/20" />
        ) : null}
        {/* Always paint real sticky style so "each different" is visible */}
        <StyleCaptionPreview
          styleId={sid}
          text={clip.stickyText || clip.title}
          design={clip.captionDesign}
        />
        <div className="absolute inset-x-2 top-2 flex items-center justify-between gap-1">
          <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-medium text-zinc-900">
            {JOB_LABEL[clip.job]}
          </span>
          <span className="flex items-center gap-1">
            {clip.captionDesign ? (
              <span className="rounded-full bg-emerald-500/90 px-2 py-0.5 text-[10px] font-medium text-white">
                END
              </span>
            ) : (
              <span className="max-w-[5.5rem] truncate rounded-full bg-black/55 px-2 py-0.5 text-[10px] text-white">
                {styleLabel}
              </span>
            )}
            <span className="rounded-full bg-black/50 px-2 py-0.5 font-mono text-[10px] text-white">
              {clip.durationSec}s
            </span>
          </span>
        </div>
        <button
          type="button"
          onClick={onRemove}
          className="absolute right-2 bottom-2 rounded-full bg-black/50 p-1.5 text-white/90 hover:bg-black/70"
          aria-label="Remove clip"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
      <div className="space-y-2 border-t border-border p-3">
        <input
          value={clip.title}
          onChange={(e) => onChange({ ...clip, title: e.target.value })}
          className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm outline-none focus:border-foreground/30"
          placeholder="Title"
        />
        <textarea
          value={clip.stickyText}
          onChange={(e) => onChange({ ...clip, stickyText: e.target.value })}
          rows={2}
          className="w-full resize-none rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm outline-none focus:border-foreground/30"
          placeholder="Sticky on-screen text"
        />
        <label className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span>Length</span>
          <span className="font-mono text-foreground">{clip.durationSec}s</span>
        </label>
        <input
          type="range"
          min={6}
          max={24}
          value={clip.durationSec}
          onChange={(e) =>
            onChange({
              ...clip,
              durationSec: clampClipDuration(e.target.value),
            })
          }
          className="w-full accent-foreground"
        />
        {clip.why ? (
          <p className="text-[11px] leading-snug text-muted-foreground">
            {clip.why}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function ClipGenTool() {
  const router = useRouter();
  const search = useSearchParams();
  const [step, setStep] = useState<MachineStep>("brief");
  const [goal, setGoal] = useState("");
  const [niche, setNiche] = useState("");
  const [audience, setAudience] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [clipCount, setClipCount] = useState(8);
  const [sourceText, setSourceText] = useState("");
  const [importPosts, setImportPosts] = useState<
    NonNullable<ClipGenImportPayload["posts"]>
  >([]);
  const [importLabel, setImportLabel] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [fileUrls, setFileUrls] = useState<string[]>([]);
  const [packSource, setPackSource] = useState<PackSource>("upload");
  const [packPreview, setPackPreview] = useState<PackPreview | null>(null);
  const [packPreviewExpanded, setPackPreviewExpanded] = useState(false);
  const [uploadPreviewExpanded, setUploadPreviewExpanded] = useState(false);
  const [packBusy, setPackBusy] = useState(false);
  const [style, setStyle] = useState<ClipGenStyleId>("soft-lower");
  const [styleMode, setStyleMode] = useState<ClipGenStyleMode>("pick");
  const [music, setMusic] = useState<BgMusicBedChoice>("auto");
  const [defaultDurationSec, setDefaultDurationSec] = useState(12);
  const [brollMode, setBrollMode] = useState<ClipGenBrollMode>("cuts");
  const [plan, setPlan] = useState<ClipGenPlannedClip[]>([]);
  const [strategyNote, setStrategyNote] = useState("");
  const [planBusy, setPlanBusy] = useState(false);
  const [planProgress, setPlanProgress] = useState(0);
  const [designBusy, setDesignBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const musicOptions = useMemo(
    () => [
      {
        value: "auto" as BgMusicBedChoice,
        label: "Auto",
        hint: "Best fit for style + length",
      },
      ...VIRAL_BEDS.map((b) => ({
        value: b.id as BgMusicBedChoice,
        label: b.label,
        hint: `${b.mood} · ${b.hint}`,
      })),
    ],
    [],
  );
  const hasPack =
    packSource === "mriliquid" ||
    packSource === "luxury" ||
    (packSource === "found" && Boolean(packPreview?.findId) && (packPreview?.total ?? 0) > 0) ||
    files.length > 0;
  const hasSource = Boolean(sourceText.trim()) || importPosts.length > 0;
  const queueMediaList = useMemo((): (QueueMedia | null)[] => {
    if (
      (packSource === "mriliquid" ||
        packSource === "luxury" ||
        packSource === "found") &&
      packPreview?.sample?.length
    ) {
      return packPreview.sample.map((c) =>
        c.video
          ? {
              kind: "video" as const,
              src: c.video,
              poster: c.thumb,
            }
          : c.thumb
            ? { kind: "image" as const, src: c.thumb }
            : null,
      );
    }
    return files.map((f, i) => {
      const url = fileUrls[i];
      if (!url) return null;
      if (f.type.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(f.name)) {
        return { kind: "video" as const, src: url };
      }
      return { kind: "image" as const, src: url };
    });
  }, [packSource, packPreview, files, fileUrls]);

  const applyImport = useCallback(
    (payload: ClipGenImportPayload, opts?: { fromBlastPack?: boolean }) => {
      const posts = payload.posts ?? [];
      setImportPosts(posts);
      setGoal(
        payload.goal ||
          payload.contentGoal ||
          (payload.niche
            ? `Grow authority in ${payload.niche}`
            : "Convert attention into trust and next steps"),
      );
      setNiche(payload.niche || "");
      setAudience(payload.audience || "");
      setBusinessName(payload.businessName || "");
      if (payload.clipCount) setClipCount(clampClipCount(payload.clipCount, 8));
      if (payload.sourceText?.trim()) {
        setSourceText(payload.sourceText);
      } else if (posts.length) {
        setSourceText(formatViralPostsForClipGen(posts, CLIP_GEN_BATCH_MAX));
      }
      if (opts?.fromBlastPack) {
        setStyle("soft-lower");
      }
      setImportLabel(
        opts?.fromBlastPack
          ? `Blast pack · ${posts.length} posts`
          : posts.length
            ? `${posts.length} posts from Viral Scripts`
            : payload.sourceText
              ? "Imported source"
              : null,
      );
    },
    [],
  );

  const applyBlastPack = useCallback(
    (pack: ClipBlastPack) => {
      applyImport(blastPackToClipGenImport(pack), { fromBlastPack: true });
      setError(null);
    },
    [applyImport],
  );

  const importBlastPackFile = useCallback(
    async (file: File | null) => {
      if (!file) return;
      setError(null);
      try {
        const text = await file.text();
        const pack = tryParseClipBlastPack(text);
        if (!pack) {
          throw new Error(
            "Not a valid end.clip-blast-pack JSON. Export one from Viral Scripts.",
          );
        }
        applyBlastPack(pack);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not import blast pack.");
      }
    },
    [applyBlastPack],
  );

  const maybeParsePastedBlastPack = useCallback(
    (text: string) => {
      const pack = tryParseClipBlastPack(text);
      if (!pack) return false;
      applyBlastPack(pack);
      return true;
    },
    [applyBlastPack],
  );

  useEffect(() => {
    const wantImport = search.get("import") === "1";
    const payload = loadClipGenImport();
    if (wantImport && payload) {
      applyImport(payload, { fromBlastPack: Boolean(payload.fromBlastPack) });
      clearClipGenImport();
      const url = new URL(window.location.href);
      url.searchParams.delete("import");
      window.history.replaceState({}, "", url.pathname + url.search);
      return;
    }
    if (wantImport && !payload) {
      const fallback = loadViralScriptsFallback();
      if (fallback) applyImport(fallback);
    }
  }, [applyImport, search]);

  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setFileUrls(urls);
    return () => {
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }, [files]);

  useEffect(() => {
    if (!planBusy) {
      setPlanProgress(0);
      return;
    }
    setPlanProgress(6);
    const id = window.setInterval(() => {
      setPlanProgress((p) => {
        if (p >= 92) return 92;
        const step = p < 30 ? 3.2 : p < 60 ? 2.1 : p < 80 ? 1.2 : 0.45;
        return Math.min(92, p + step);
      });
    }, 420);
    return () => window.clearInterval(id);
  }, [planBusy]);

  const onFiles = useCallback((list: FileList | File[] | null) => {
    if (!list) return;
    const next = Array.from(list).slice(0, CLIP_GEN_BROLL_MAX);
    setFiles(next);
    setPackSource("upload");
    setPackPreview(null);
    setUploadPreviewExpanded(false);
    if (list.length > CLIP_GEN_BROLL_MAX) {
      setError(
        `Using the first ${CLIP_GEN_BROLL_MAX} of ${list.length} files (B-roll cap for a ${CLIP_GEN_BATCH_MAX}-video batch).`,
      );
    }
  }, []);

  const pullLocalPack = async (pack: Exclude<PackSource, "upload" | "found">) => {
    setError(null);
    setPackBusy(true);
    try {
      const res = await fetch(
        `/api/clip-gen/pack?pack=${encodeURIComponent(pack)}`,
      );
      const json = (await res.json()) as PackPreview & { error?: string };
      if (!res.ok) throw new Error(json.error || "Could not load pack.");
      setPackPreview(json);
      setPackSource(pack);
      setPackPreviewExpanded(false);
      setFiles([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Pack load failed.");
    } finally {
      setPackBusy(false);
    }
  };

  const autoFindClips = async () => {
    setError(null);
    if (!hasSource) {
      setError("Add source scripts first so we can match B-roll.");
      return;
    }
    setPackBusy(true);
    try {
      const res = await fetch("/api/clip-gen/find-clips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceText: sourceText.trim() || formatViralPostsForClipGen(importPosts, CLIP_GEN_BATCH_MAX),
          goal: goal.trim() || undefined,
          niche: niche.trim() || undefined,
          audience: audience.trim() || undefined,
          clipCount,
        }),
      });
      const json = (await res.json()) as PackPreview & {
        findId?: string;
        error?: string;
      };
      if (!res.ok || !json.findId) {
        throw new Error(json.error || "Auto find failed.");
      }
      setPackPreview({
        pack: "found",
        findId: json.findId,
        label: json.label || "Auto-found from source",
        total: json.total,
        queries: json.queries,
        sample: json.sample ?? [],
      });
      setPackSource("found");
      setPackPreviewExpanded(false);
      setFiles([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Auto find failed.");
    } finally {
      setPackBusy(false);
    }
  };

  const pullViralScripts = () => {
    setError(null);
    const hit = loadViralScriptsFallback();
    if (!hit) {
      setError(
        "No Viral Script & Ideation result in this browser. Generate one first, then open Clip Machine from results — or paste source here.",
      );
      return;
    }
    applyImport(hit);
  };

  const autofillDevBrief = async () => {
    if (!isDev) return;
    setError(null);
    setStep("brief");
    setGoal("Book discovery calls from operators who want a content system");
    setNiche("agency / software operators");
    setAudience("founders doing 10k–50k/mo who post but do not convert");
    setBusinessName("END Software");
    setClipCount(12);
    setDefaultDurationSec(10);
    setStyle("soft-lower");
    setMusic("auto");
    setPlan([]);
    setStrategyNote("");

    const viral = loadViralScriptsFallback();
    if (viral) {
      applyImport({
        ...viral,
        goal:
          viral.goal ||
          viral.contentGoal ||
          "Book discovery calls from operators who want a content system",
        clipCount: clampClipCount(viral.clipCount ?? 12, 12),
      });
    } else {
      setImportPosts([]);
      setImportLabel("Dev sample source");
      setSourceText(DEV_SAMPLE_SOURCE);
    }

    await pullLocalPack("mriliquid");
  };

  const onDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragging(false);
    onFiles(e.dataTransfer.files);
  };

  type EndDesignRow = {
    id: string;
    stickyText?: string;
    captionDesign: ClipGenCaptionDesign;
  };

  const applyEndDesigns = (
    clips: ClipGenPlannedClip[],
    designs: EndDesignRow[],
  ): ClipGenPlannedClip[] => {
    const byId = new Map(designs.map((d) => [d.id, d]));
    return clips.map((c, i) => {
      const hit = byId.get(c.id) ?? designs[i];
      if (!hit?.captionDesign) return c;
      return {
        ...c,
        stickyText: hit.stickyText?.trim() || c.stickyText,
        captionDesign: hit.captionDesign,
        styleId: undefined,
      };
    });
  };

  const fetchEndDesigns = async (
    clips: ClipGenPlannedClip[],
  ): Promise<EndDesignRow[]> => {
    const res = await fetch("/api/clip-gen/design", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        goal: goal.trim() || undefined,
        niche: niche.trim() || undefined,
        clips,
      }),
    });
    const json = (await res.json()) as {
      designs?: EndDesignRow[];
      error?: string;
    };
    if (!res.ok) {
      throw new Error(json.error || "END could not design captions.");
    }
    if (!json.designs?.length) {
      throw new Error("END returned no caption designs.");
    }
    return json.designs;
  };

  const buildQueue = async () => {
    setError(null);
    if (!goal.trim()) {
      setError("Add a goal — what these clips should achieve.");
      return;
    }
    // Raw blast pack JSON pasted into source — expand before planning.
    const pastedPack = tryParseClipBlastPack(sourceText.trim());
    if (pastedPack) {
      applyBlastPack(pastedPack);
    }
    if (!hasSource && !pastedPack) {
      setError("Add source scripts, import a blast pack, or paste JSON.");
      return;
    }
    setPlanBusy(true);
    try {
      const packImport = pastedPack
        ? blastPackToClipGenImport(pastedPack)
        : null;
      const res = await fetch("/api/clip-gen/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          goal: (packImport?.goal || goal).trim(),
          clipCount: packImport?.clipCount ?? clipCount,
          niche: (packImport?.niche || niche).trim() || undefined,
          audience: (packImport?.audience || audience).trim() || undefined,
          businessName:
            (packImport?.businessName || businessName).trim() || undefined,
          sourceText:
            packImport?.sourceText?.trim() || sourceText.trim() || undefined,
          posts: packImport?.posts?.length
            ? packImport.posts
            : importPosts.length
              ? importPosts
              : undefined,
          defaultDurationSec,
          style: pastedPack ? "soft-lower" : style,
        }),
      });
      const json = (await res.json()) as {
        plan?: { strategyNote?: string; clips?: ClipGenPlannedClip[] };
        error?: string;
      };
      if (!res.ok || !json.plan?.clips?.length) {
        throw new Error(json.error || "Could not build queue.");
      }
      setPlanProgress(100);
      let nextClips = json.plan.clips;
      if (styleMode === "random-all") {
        const one = randomClipGenStyleId(style);
        setStyle(one);
        nextClips = nextClips.map((c) => ({
          ...c,
          styleId: one,
          captionDesign: undefined,
        }));
      } else if (styleMode === "random-each") {
        const styles = assignDistinctClipGenStyles(nextClips.length);
        nextClips = nextClips.map((c, i) => ({
          ...c,
          styleId: styles[i]!,
          captionDesign: undefined,
        }));
        if (styles[0]) setStyle(styles[0]);
      } else if (styleMode === "pick") {
        nextClips = nextClips.map((c) => ({
          ...c,
          styleId: style,
          captionDesign: undefined,
        }));
      }
      setPlan(nextClips);
      setStrategyNote(json.plan.strategyNote || "");
      await new Promise((r) => window.setTimeout(r, 280));
      setStep("queue");
      if (styleMode === "end-decide") {
        // Auto-run END design once the queue exists.
        setDesignBusy(true);
        try {
          const designs = await fetchEndDesigns(nextClips);
          setPlan(applyEndDesigns(nextClips, designs));
        } catch (err) {
          setError(err instanceof Error ? err.message : "Design failed.");
        } finally {
          setDesignBusy(false);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Plan failed.");
    } finally {
      setPlanBusy(false);
    }
  };

  const randomizeStyleAll = () => {
    const next = randomClipGenStyleId(style);
    setStyle(next);
    setStyleMode("random-all");
    setPlan((prev) =>
      prev.map((c) => ({
        ...c,
        styleId: next,
        captionDesign: undefined,
      })),
    );
  };

  const randomizeStyleEach = () => {
    setStyleMode("random-each");
    if (!plan.length) {
      setStyle(randomClipGenStyleId());
      return;
    }
    setPlan((prev) => {
      const styles = assignDistinctClipGenStyles(prev.length);
      if (styles[0]) setStyle(styles[0]);
      return prev.map((c, i) => ({
        ...c,
        styleId: styles[i]!,
        captionDesign: undefined,
      }));
    });
  };

  const endDecideDesigns = async () => {
    setError(null);
    setStyleMode("end-decide");
    // Arm mode before a queue exists — buildQueue will auto-run designs.
    if (!plan.length) return;
    setDesignBusy(true);
    try {
      const designs = await fetchEndDesigns(plan);
      setPlan((prev) => applyEndDesigns(prev, designs));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Design failed.");
    } finally {
      setDesignBusy(false);
    }
  };

  const renderBatch = async () => {
    setError(null);
    if (!plan.length) {
      setError("Build a queue first.");
      return;
    }
    if (!hasPack) {
      setError("Upload clips, auto-find from source, or pull a local pack.");
      return;
    }
    if (styleMode === "end-decide" && plan.some((c) => !c.captionDesign)) {
      setError("Run Let END decide before rendering, or pick a template.");
      return;
    }
    // Guarantee per-clip styles before render if "each different" is armed.
    let renderPlan = plan;
    if (styleMode === "random-each" && plan.some((c) => !c.styleId)) {
      const styles = assignDistinctClipGenStyles(plan.length);
      renderPlan = plan.map((c, i) => ({
        ...c,
        styleId: c.styleId || styles[i]!,
        captionDesign: undefined,
      }));
      setPlan(renderPlan);
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.set("goal", goal.trim());
      form.set("strategyNote", strategyNote);
      form.set("style", style);
      form.set("styleMode", styleMode);
      form.set("music", music);
      form.set("durationSec", String(defaultDurationSec));
      form.set("brollMode", brollMode);
      form.set(
        "scriptsJson",
        JSON.stringify(
          renderPlan.map((c) => ({
            id: c.id,
            title: c.title,
            stickyText: c.stickyText,
            body: c.body,
            durationSec: c.durationSec,
            job: c.job,
            why: c.why,
            styleId: c.styleId,
            captionDesign: c.captionDesign,
          })),
        ),
      );
      if (packSource === "mriliquid" || packSource === "luxury") {
        form.set("pack", packSource);
      } else if (packSource === "found" && packPreview?.findId) {
        form.set("foundId", packPreview.findId);
      } else {
        for (const f of files) form.append("clips", f);
      }
      const res = await fetch("/api/clip-gen/create", {
        method: "POST",
        body: form,
      });
      const json = (await res.json()) as {
        jobId?: string;
        error?: string;
      };
      if (!res.ok || !json.jobId) {
        throw new Error(json.error || "Could not generate videos.");
      }
      router.push(
        `/tools/clip-generator/results?jobId=${encodeURIComponent(json.jobId)}`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Generate failed.");
    } finally {
      setBusy(false);
    }
  };

  if (planBusy) {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 pb-8">
        <div className="overflow-hidden rounded-2xl border border-border bg-background shadow-[0_24px_60px_-40px_rgba(0,0,0,0.45)]">
          <PlanProgressScreen
            clipCount={clipCount}
            goal={goal}
            progress={planProgress}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 pb-8">
      <div className="overflow-hidden rounded-2xl border border-border bg-background shadow-[0_24px_60px_-40px_rgba(0,0,0,0.45)]">
        <div className="relative overflow-hidden border-b border-border">
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse 80% 130% at 0% 0%, rgba(255,255,255,0.42), transparent 68%), radial-gradient(ellipse 55% 90% at 100% 0%, rgba(255,255,255,0.22), transparent 62%), linear-gradient(180deg, color-mix(in oklab, var(--muted) 28%, transparent), transparent)",
            }}
          />
          <div className="relative flex flex-col gap-6 px-5 py-6 md:flex-row md:items-center md:justify-between md:px-6">
            <div className="min-w-0 flex-1 space-y-3">
              <p className="inline-flex items-center gap-1.5 rounded-full border border-black/8 bg-white/70 px-2.5 py-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase shadow-sm backdrop-blur-sm dark:border-white/10 dark:bg-white/10">
                <span className="size-1.5 rounded-full bg-foreground/70" />
                Free tool · content machine
              </p>
              <h1 className="flex items-center gap-2 text-2xl font-light tracking-tight md:text-3xl">
                <span className="inline-flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-white to-zinc-200 text-zinc-900 shadow-sm ring-1 ring-black/5 dark:from-zinc-100 dark:to-zinc-300">
                  <GalleryVerticalEnd className="size-4" aria-hidden />
                </span>
                Clip Content Machine
              </h1>
              <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                Set a goal, feed scripts from Viral Ideation, then review a
                visual queue before blasting the batch.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {isDev ? (
                  <Button
                    type="button"
                    size="sm"
                    className="gap-1.5 bg-foreground font-normal text-background hover:bg-foreground/90"
                    disabled={busy || packBusy || planBusy}
                    onClick={() => void autofillDevBrief()}
                  >
                    {packBusy ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden />
                    ) : (
                      <Sparkles className="size-3.5" aria-hidden />
                    )}
                    Auto-fill
                  </Button>
                ) : null}
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                  {(
                    [
                      ["brief", "Brief"],
                      ["queue", "Queue"],
                      ["render", "Render"],
                    ] as const
                  ).map(([id, label], i) => {
                    const active =
                      (id === "brief" && step === "brief") ||
                      (id === "queue" && step === "queue") ||
                      (id === "render" && step === "queue" && plan.length > 0);
                    return (
                      <span key={id} className="inline-flex items-center gap-1.5">
                        {i > 0 ? (
                          <span aria-hidden className="opacity-40">
                            →
                          </span>
                        ) : null}
                        <span
                          className={cn(
                            "rounded-md border px-2 py-1",
                            active
                              ? "border-foreground/30 bg-foreground text-background"
                              : "border-black/8 bg-white/80 shadow-sm dark:border-white/10 dark:bg-white/10",
                          )}
                        >
                          {id === "queue" ? (
                            <span className="inline-flex items-center gap-1">
                              <Images className="size-3 opacity-70" aria-hidden />
                              {label}
                            </span>
                          ) : (
                            label
                          )}
                        </span>
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
            <PhonePreview styleId={style} />
          </div>
        </div>

        {importLabel ? (
          <div className="flex items-start justify-between gap-3 border-b border-border bg-gradient-to-r from-white via-white/80 to-transparent px-5 py-2.5 text-sm dark:from-white/10 dark:via-white/5 md:px-6">
            <div className="min-w-0">
              <p className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
                Imported source
              </p>
              <p className="mt-0.5 truncate font-medium">{importLabel}</p>
            </div>
            <button
              type="button"
              className="shrink-0 text-muted-foreground hover:text-foreground"
              onClick={() => {
                setImportLabel(null);
                setImportPosts([]);
              }}
              aria-label="Clear import label"
            >
              <X className="size-4" />
            </button>
          </div>
        ) : null}

        {step === "brief" ? (
          <>
            <div className="grid lg:grid-cols-2">
              <section className="space-y-4 border-b border-border p-5 lg:border-r lg:border-b-0 md:p-6">
                <div>
                  <p className="text-sm font-medium">Goal</p>
                  <p className="text-xs text-muted-foreground">
                    What blasting these clips should achieve with the audience
                  </p>
                </div>
                <textarea
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  rows={3}
                  placeholder="e.g. Book discovery calls from operators who want a content system"
                  className="w-full resize-y rounded-xl border border-border bg-gradient-to-b from-white to-muted/20 px-3.5 py-3 text-sm leading-relaxed outline-none focus:border-foreground/25 dark:from-white/5"
                />

                <div className="overflow-hidden rounded-xl border border-black/8 bg-gradient-to-br from-white via-white to-muted/35 dark:border-white/10 dark:from-white/[0.07] dark:via-transparent dark:to-white/[0.03]">
                  <div className="flex items-end justify-between gap-3 border-b border-black/5 px-3.5 py-3 dark:border-white/10">
                    <div className="min-w-0">
                      <p className="text-sm font-medium tracking-tight">
                        Batch size
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Pieces to plan and render in this blast
                      </p>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono text-3xl leading-none tracking-tight tabular-nums">
                        {clipCount}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        / {CLIP_GEN_BATCH_MAX}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-3 p-3.5">
                    <div
                      className="grid grid-cols-4 gap-px overflow-hidden rounded-lg border border-border bg-border"
                      role="group"
                      aria-label="Batch size presets"
                    >
                      {CLIP_GEN_BATCH_PRESETS.map((n) => {
                        const active = clipCount === n;
                        return (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setClipCount(n)}
                            className={cn(
                              "relative flex flex-col items-center gap-0.5 bg-background px-2 py-2.5 transition",
                              active
                                ? "bg-foreground text-background"
                                : "hover:bg-muted/50",
                            )}
                          >
                            <span className="font-mono text-sm tabular-nums leading-none">
                              {n}
                            </span>
                            <span
                              className={cn(
                                "text-[9px] tracking-[0.14em] uppercase",
                                active
                                  ? "text-background/65"
                                  : "text-muted-foreground",
                              )}
                            >
                              vids
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setClipCount((n) => clampClipCount(n - 1, 1))
                        }
                        className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-background text-foreground transition hover:border-foreground/30"
                        aria-label="Fewer videos"
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <div className="relative min-w-0 flex-1">
                        <input
                          type="range"
                          min={1}
                          max={CLIP_GEN_BATCH_MAX}
                          value={clipCount}
                          onChange={(e) =>
                            setClipCount(clampClipCount(e.target.value, clipCount))
                          }
                          className="w-full accent-foreground"
                          aria-label="Batch size"
                        />
                        <div className="mt-1 flex justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
                          <span>1</span>
                          <span>exact</span>
                          <span>{CLIP_GEN_BATCH_MAX}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setClipCount((n) =>
                            clampClipCount(n + 1, CLIP_GEN_BATCH_MAX),
                          )
                        }
                        className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-background text-foreground transition hover:border-foreground/30"
                        aria-label="More videos"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>

                    <div className="border-t border-black/5 pt-3 dark:border-white/10">
                      <label className="flex items-center justify-between text-sm font-medium">
                        <span>Default length</span>
                        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                          {defaultDurationSec}s each
                        </span>
                      </label>
                      <input
                        type="range"
                        min={6}
                        max={24}
                        value={defaultDurationSec}
                        onChange={(e) =>
                          setDefaultDurationSec(
                            clampClipDuration(e.target.value),
                          )
                        }
                        className="mt-2.5 w-full accent-foreground"
                      />
                    </div>

                    <div className="space-y-2 border-t border-black/5 pt-3 dark:border-white/10">
                      <div>
                        <p className="text-sm font-medium">B-roll edit</p>
                        <p className="text-[11px] text-muted-foreground">
                          How pack clips are cut into each video
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setBrollMode("cuts")}
                          className={cn(
                            "rounded-lg border px-2.5 py-2 text-left transition",
                            brollMode === "cuts"
                              ? "border-foreground bg-foreground text-background"
                              : "border-border hover:border-foreground/35",
                          )}
                        >
                          <p className="text-[12px] font-medium">Multi cuts</p>
                          <p
                            className={cn(
                              "mt-0.5 text-[10px] leading-snug",
                              brollMode === "cuts"
                                ? "text-background/70"
                                : "text-muted-foreground",
                            )}
                          >
                            ~3s stitches from several clips
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => setBrollMode("single")}
                          className={cn(
                            "rounded-lg border px-2.5 py-2 text-left transition",
                            brollMode === "single"
                              ? "border-foreground bg-foreground text-background"
                              : "border-border hover:border-foreground/35",
                          )}
                        >
                          <p className="text-[12px] font-medium">One clip</p>
                          <p
                            className={cn(
                              "mt-0.5 text-[10px] leading-snug",
                              brollMode === "single"
                                ? "text-background/70"
                                : "text-muted-foreground",
                            )}
                          >
                            Hold a single B-roll for the take
                          </p>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    value={niche}
                    onChange={(e) => setNiche(e.target.value)}
                    placeholder="Niche"
                    className="rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none"
                  />
                  <input
                    value={audience}
                    onChange={(e) => setAudience(e.target.value)}
                    placeholder="Audience"
                    className="rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium">Source</p>
                      <p className="text-xs text-muted-foreground">
                        Scripts, Viral posts, blast pack JSON
                        {isDev ? ", or local packs" : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {importPosts.length ? (
                        <span className="rounded-full border border-black/8 bg-white px-2.5 py-1 font-mono text-[11px] shadow-sm dark:border-white/10 dark:bg-white/10">
                          {importPosts.length} posts
                        </span>
                      ) : null}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="font-normal"
                        disabled={busy}
                        onClick={pullViralScripts}
                      >
                        Viral Ideation
                      </Button>
                      <label
                        className={cn(
                          buttonVariants({ variant: "outline", size: "sm" }),
                          "cursor-pointer gap-1.5 font-normal",
                        )}
                      >
                        <Upload className="size-3.5" aria-hidden />
                        Import blast pack
                        <input
                          type="file"
                          accept="application/json,.json"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0] ?? null;
                            void importBlastPackFile(file);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    </div>
                  </div>
                  {isDev ? (
                    <div className="flex flex-wrap gap-1.5">
                      {LOCAL_PACK_BUTTONS.map((p) => {
                        const active = packSource === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            disabled={busy || packBusy}
                            onClick={() => void pullLocalPack(p.id)}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition",
                              active
                                ? "border-foreground bg-foreground text-background"
                                : "border-border hover:border-foreground/40",
                            )}
                          >
                            {packBusy && active ? (
                              <Loader2
                                className="size-3.5 animate-spin"
                                aria-hidden
                              />
                            ) : (
                              <Film className="size-3.5" aria-hidden />
                            )}
                            {p.label.replace(/^Pack · /, "")}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                  <textarea
                    value={sourceText}
                    onChange={(e) => setSourceText(e.target.value)}
                    onBlur={() => {
                      const text = sourceText.trim();
                      if (text.startsWith("{") && text.includes("end.clip-blast-pack")) {
                        maybeParsePastedBlastPack(text);
                      }
                    }}
                    onPaste={(e) => {
                      const text = e.clipboardData.getData("text");
                      if (
                        text.trim().startsWith("{") &&
                        text.includes("end.clip-blast-pack")
                      ) {
                        e.preventDefault();
                        if (!maybeParsePastedBlastPack(text)) {
                          setSourceText(text);
                        }
                      }
                    }}
                    rows={10}
                    placeholder={`Paste scripts, or drop a blast pack JSON from Viral Ideation.\n\nStop waiting for motivation\nWork when you don't feel like it\n\n---\n\nNobody is coming\nBuild the system yourself`}
                    className="min-h-[220px] w-full resize-y rounded-xl border border-border bg-gradient-to-b from-white to-muted/20 px-3.5 py-3 font-mono text-[13px] leading-relaxed outline-none focus:border-foreground/25 dark:from-white/5"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Claude will dissect this into soft multi-line sticky captions.
                    Need ASR captions?{" "}
                    <Link
                      href="/tools/editing"
                      className="underline underline-offset-4 hover:text-foreground"
                    >
                      Editing Workflow
                    </Link>
                  </p>
                </div>
              </section>

              <section className="space-y-5 p-5 md:p-6">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">Clip pack</p>
                    <p className="text-xs text-muted-foreground">
                      Caption-free B-roll · up to {CLIP_GEN_BROLL_MAX} clips for a{" "}
                      {CLIP_GEN_BATCH_MAX}-video batch
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5 font-normal"
                    disabled={busy || packBusy || planBusy || !hasSource}
                    onClick={() => void autoFindClips()}
                  >
                    {packBusy ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden />
                    ) : (
                      <Search className="size-3.5" aria-hidden />
                    )}
                    {packBusy ? "Finding clips…" : "Auto find from source"}
                  </Button>
                </div>

                {(packSource === "mriliquid" ||
                  packSource === "luxury" ||
                  packSource === "found") &&
                packPreview ? (
                  <div className="space-y-3 overflow-hidden rounded-xl border border-black/8 bg-gradient-to-br from-white via-white to-muted/30 p-3 dark:border-white/10 dark:from-white/10 dark:via-transparent dark:to-white/5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium">
                          {packSource === "found"
                            ? packPreview.label
                            : `${packPreview.label} pack · no captions`}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {packSource === "found"
                            ? `${packPreview.total} clips matched to your source`
                            : `${packPreview.total} caption-free clips available`}
                        </p>
                        {packSource === "found" && packPreview.queries?.length ? (
                          <p className="mt-1 line-clamp-2 text-[10px] text-muted-foreground">
                            Searched: {packPreview.queries.slice(0, 4).join(" · ")}
                            {packPreview.queries.length > 4 ? "…" : ""}
                          </p>
                        ) : null}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="font-normal"
                        onClick={() => {
                          setPackSource("upload");
                          setPackPreview(null);
                          setPackPreviewExpanded(false);
                        }}
                      >
                        Use uploads
                      </Button>
                    </div>
                    <div
                      className={cn(
                        "grid grid-cols-4 gap-1.5 sm:grid-cols-6",
                        packPreviewExpanded &&
                          "max-h-[min(42dvh,360px)] overflow-y-auto overscroll-contain pr-0.5",
                      )}
                    >
                      {(packPreviewExpanded
                        ? packPreview.sample
                        : packPreview.sample.slice(0, PACK_PREVIEW_COLLAPSED)
                      ).map((c) => (
                        <div
                          key={c.code}
                          className="relative aspect-[9/16] overflow-hidden rounded-md border border-black/5 bg-muted shadow-sm dark:border-white/10"
                        >
                          {c.thumb ? (
                            <Image
                              src={c.thumb}
                              alt=""
                              fill
                              className="object-cover"
                              sizes="72px"
                              unoptimized
                            />
                          ) : (
                            <div className="flex h-full items-center justify-center">
                              <Film className="size-4 opacity-40" aria-hidden />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                    {packPreview.sample.length > PACK_PREVIEW_COLLAPSED ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-full font-normal"
                        onClick={() =>
                          setPackPreviewExpanded((v) => !v)
                        }
                      >
                        {packPreviewExpanded
                          ? "Show less"
                          : `View all ${packPreview.total}`}
                      </Button>
                    ) : null}
                  </div>
                ) : (
                  <label
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={onDrop}
                    className={cn(
                      "relative flex cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border border-dashed px-4 py-10 text-center transition",
                      dragging
                        ? "border-foreground/40 bg-white"
                        : "border-border bg-gradient-to-b from-white to-muted/20 hover:border-foreground/30 dark:from-white/5",
                    )}
                  >
                    <span className="inline-flex size-11 items-center justify-center rounded-full bg-gradient-to-br from-white to-zinc-200 text-zinc-900 shadow-md ring-1 ring-black/5">
                      <Upload className="size-4" aria-hidden />
                    </span>
                    <span className="text-sm font-medium">
                      {files.length
                        ? `${files.length} file${files.length === 1 ? "" : "s"} selected`
                        : "Drop clips or browse"}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      MP4 / MOV / WebM / JPG / PNG
                    </span>
                    <input
                      type="file"
                      accept="video/mp4,video/quicktime,video/webm,image/jpeg,image/png,image/webp"
                      multiple
                      className="hidden"
                      onChange={(e) => onFiles(e.target.files)}
                    />
                  </label>
                )}

                {files.length && packSource === "upload" ? (
                  <div className="space-y-2">
                    <div
                      className={cn(
                        "grid grid-cols-4 gap-1.5 sm:grid-cols-6",
                        uploadPreviewExpanded &&
                          "max-h-[min(42dvh,360px)] overflow-y-auto overscroll-contain pr-0.5",
                      )}
                    >
                      {(uploadPreviewExpanded
                        ? files
                        : files.slice(0, PACK_PREVIEW_COLLAPSED)
                      ).map((f, i) => {
                        const url = fileUrls[i];
                        const isVid = f.type.startsWith("video/");
                        return (
                          <div
                            key={`${f.name}-${f.size}`}
                            className="relative aspect-[9/16] overflow-hidden rounded-md border border-border bg-muted"
                            title={f.name}
                          >
                            {url && !isVid ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={url}
                                alt=""
                                className="size-full object-cover"
                              />
                            ) : url && isVid ? (
                              <video
                                src={url}
                                muted
                                playsInline
                                className="size-full object-cover"
                              />
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                    {files.length > PACK_PREVIEW_COLLAPSED ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-full font-normal"
                        onClick={() =>
                          setUploadPreviewExpanded((v) => !v)
                        }
                      >
                        {uploadPreviewExpanded
                          ? "Show less"
                          : `View all ${files.length}`}
                      </Button>
                    ) : null}
                  </div>
                ) : null}

                <div className="space-y-2">
                  <div>
                    <p className="text-sm font-medium">Text style</p>
                    <p className="text-[11px] text-muted-foreground">
                      Sticky mid captions only (no hooks) · Editing type looks,
                      or let END invent freeform designs
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={busy || designBusy}
                      onClick={randomizeStyleAll}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition",
                        styleMode === "random-all"
                          ? "border-foreground bg-foreground text-background"
                          : "border-border hover:border-foreground/40",
                      )}
                    >
                      <Dices className="size-3.5" aria-hidden />
                      Randomise all
                    </button>
                    <button
                      type="button"
                      disabled={busy || designBusy}
                      onClick={randomizeStyleEach}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition",
                        styleMode === "random-each"
                          ? "border-foreground bg-foreground text-background"
                          : "border-border hover:border-foreground/40",
                      )}
                    >
                      <Dices className="size-3.5" aria-hidden />
                      Each clip different
                    </button>
                    <button
                      type="button"
                      disabled={busy || designBusy}
                      onClick={() => void endDecideDesigns()}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition",
                        styleMode === "end-decide"
                          ? "border-foreground bg-foreground text-background"
                          : "border-border hover:border-foreground/40",
                      )}
                      title="Claude invents freeform caption designs per clip"
                    >
                      {designBusy ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden />
                      ) : (
                        <Wand2 className="size-3.5" aria-hidden />
                      )}
                      Let END decide
                    </button>
                  </div>
                  {styleMode === "end-decide" ? (
                    <p className="text-[11px] text-muted-foreground">
                      {plan.length
                        ? designBusy
                          ? "END is inventing caption designs…"
                          : "Freeform designs on the queue — re-run anytime, then render."
                        : "Armed — build the queue and END invents designs automatically."}
                    </p>
                  ) : styleMode === "random-each" ? (
                    <p className="text-[11px] text-muted-foreground">
                      Each queue card gets a different template — check the
                      style chip + caption look on every thumb.
                    </p>
                  ) : null}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                    {CLIP_GEN_STYLES.map((s) => {
                      const active =
                        styleMode !== "end-decide" &&
                        (styleMode === "random-each"
                          ? plan.some((c) => c.styleId === s.id) || style === s.id
                          : style === s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setStyle(s.id);
                            setStyleMode("pick");
                            setPlan((prev) =>
                              prev.map((c) => ({
                                ...c,
                                styleId: s.id,
                                captionDesign: undefined,
                              })),
                            );
                          }}
                          className={cn(
                            "group flex flex-col overflow-hidden rounded-xl border text-left transition",
                            active
                              ? "border-foreground ring-2 ring-foreground/20"
                              : "border-border hover:border-foreground/35",
                          )}
                        >
                          {/* Square crop — mid sticky only; phone/queue stay 9:16 */}
                          <div className="relative aspect-square overflow-hidden bg-black">
                            <div className="absolute top-1/2 left-1/2 aspect-[9/16] h-[177.78%] w-full -translate-x-1/2 -translate-y-1/2">
                              <StyleCaptionPreview styleId={s.id} />
                            </div>
                          </div>
                          <div className="border-t border-border bg-background px-2 py-1.5">
                            <p className="truncate text-[12px] font-medium leading-tight">
                              {s.label}
                            </p>
                            <p className="mt-0.5 line-clamp-1 text-[10px] leading-snug text-muted-foreground">
                              {s.hint}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 rounded-xl border border-black/8 bg-gradient-to-br from-white to-muted/25 p-3.5 dark:border-white/10 dark:from-white/10 dark:to-transparent">
                  <label className="flex items-center gap-1.5 text-sm font-medium">
                    <span className="inline-flex size-6 items-center justify-center rounded-md bg-white text-foreground shadow-sm ring-1 ring-black/5 dark:bg-white/10 dark:ring-white/10">
                      <Music2 className="size-3.5" aria-hidden />
                    </span>
                    Music
                  </label>
                  <Dropdown
                    value={music}
                    onChange={setMusic}
                    options={musicOptions}
                    ariaLabel="Background music"
                    placeholder="Choose a bed…"
                  />
                </div>
              </section>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-gradient-to-r from-white via-muted/20 to-white px-5 py-4 dark:from-white/5 dark:via-transparent dark:to-white/5 md:px-6">
              <div className="min-w-0">
                {error ? (
                  <p className="text-sm text-destructive">{error}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Claude builds the visual queue · you approve before render
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={planBusy}
                onClick={() => void buildQueue()}
                className={cn(buttonVariants({ size: "lg" }), "gap-2")}
              >
                {planBusy ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <GalleryVerticalEnd className="size-4" aria-hidden />
                )}
                {planBusy ? "Building queue…" : `Build ${clipCount}-clip queue`}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="space-y-4 p-5 md:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">Visual queue</p>
                  <p className="text-xs text-muted-foreground">
                    {plan.length} clips planned
                    {strategyNote ? ` · ${strategyNote}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="font-normal"
                    disabled={planBusy}
                    onClick={() => setStep("brief")}
                  >
                    Back to brief
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="font-normal"
                    disabled={planBusy}
                    onClick={() => void buildQueue()}
                  >
                    {planBusy ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : null}
                    Rebuild queue
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5 font-normal"
                    disabled={designBusy || busy}
                    onClick={randomizeStyleEach}
                  >
                    <Dices className="size-3.5" />
                    Styles · each different
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5 font-normal"
                    disabled={designBusy || busy}
                    onClick={() => void endDecideDesigns()}
                  >
                    {designBusy ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="size-3.5" />
                    )}
                    Let END decide
                  </Button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {plan.map((clip, index) => (
                  <QueueCard
                    key={clip.id}
                    clip={clip}
                    styleId={style}
                    media={
                      queueMediaList.length
                        ? queueMediaList[index % queueMediaList.length] ?? null
                        : null
                    }
                    onChange={(next) =>
                      setPlan((prev) =>
                        prev.map((c, i) => (i === index ? next : c)),
                      )
                    }
                    onRemove={() =>
                      setPlan((prev) => prev.filter((_, i) => i !== index))
                    }
                  />
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-gradient-to-r from-white via-muted/20 to-white px-5 py-4 dark:from-white/5 dark:via-transparent dark:to-white/5 md:px-6">
              <div className="min-w-0">
                {error ? (
                  <p className="text-sm text-destructive">{error}</p>
                ) : !hasPack ? (
                  <p className="text-sm text-amber-700 dark:text-amber-300">
                    Add a B-roll pack on the brief step before rendering.
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Renders on this machine · keep the tab open
                    {packSource === "mriliquid" || packSource === "luxury"
                      ? ` · ${packPreview?.label ?? "local pack"}`
                      : ""}
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={busy || !plan.length || !hasPack}
                onClick={() => void renderBatch()}
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "gap-2 bg-gradient-to-r from-zinc-900 to-zinc-800 text-white shadow-lg shadow-black/10 hover:from-zinc-800 hover:to-zinc-700 dark:from-zinc-100 dark:to-white dark:text-zinc-900",
                )}
              >
                {busy ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Clapperboard className="size-4" aria-hidden />
                )}
                {busy
                  ? "Rendering…"
                  : `Render ${plan.length} clip${plan.length === 1 ? "" : "s"}`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
