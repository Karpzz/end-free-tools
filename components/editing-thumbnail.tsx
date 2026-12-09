"use client";

/* eslint-disable @next/next/no-img-element -- job frame / pack stills are dynamic URLs */

import { Download, Film, ImageIcon, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Dropdown, SmallBtn, fmt } from "@/components/editing-ui";
import {
  GRADE_LOOKS,
  cssGrade,
  type GradeLookId,
} from "@/lib/edit-grade";
import type { EditInsert } from "@/lib/edit-overlay";
import { cn } from "@/lib/utils";

type AspectId = "9:16" | "16:9" | "1:1";
type StyleId = "hormozi" | "glow-frame";
type AnchorId = "top" | "center" | "bottom";
type SourceId = "take" | "insert" | "pack";

type PackOption = {
  id: string;
  title: string;
  thumb: string;
  kind?: "photo" | "video";
};

const ASPECTS: { id: AspectId; label: string; w: number; h: number }[] = [
  { id: "9:16", label: "Shorts", w: 9, h: 16 },
  { id: "16:9", label: "YouTube", w: 16, h: 9 },
  { id: "1:1", label: "Square", w: 1, h: 1 },
];

const STYLES: { id: StyleId; label: string; hint: string }[] = [
  { id: "hormozi", label: "Hormozi", hint: "Dark box · punch word" },
  { id: "glow-frame", label: "Glow Frame", hint: "Open white frame · solid bottom · top fade" },
];

const PUNCH_COLORS = [
  { id: "#FFFFFF", label: "White" },
  { id: "#FFE600", label: "Yellow" },
  { id: "#FF2D55", label: "Hot" },
  { id: "#A3FF12", label: "Lime" },
  { id: "#38BDF8", label: "Sky" },
  { id: "#FDE047", label: "Marker" },
];

const DEFAULT_HOOK_LINE = "THIS CHANGES EVERYTHING";
const DEFAULT_GLOW_HOOK = "BEING A WINNER";
const DEFAULT_GLOW_SUB = "@handle";

/** Clean still — grade is applied in-canvas / CSS, never baked into a tiny JPEG. */
function frameUrl(jobId: string, t: number, width = 720) {
  return `/api/editing/frame?jobId=${encodeURIComponent(jobId)}&t=${t.toFixed(2)}&w=${width}`;
}

function insertPosterUrl(jobId: string, file: string) {
  return `/api/editing/video/${jobId}?kind=asset&file=${encodeURIComponent(file)}&poster=1`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Frame failed to load"));
    img.src = src;
  });
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cw: number,
  ch: number,
) {
  const ir = img.width / img.height;
  const cr = cw / ch;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (ir > cr) {
    sw = img.height * cr;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / cr;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let cur = words[0]!;
  for (let i = 1; i < words.length; i++) {
    const next = `${cur} ${words[i]}`;
    if (ctx.measureText(next).width <= maxW) cur = next;
    else {
      lines.push(cur);
      cur = words[i]!;
    }
  }
  lines.push(cur);
  return lines.slice(0, 4);
}

/** Open yellow frame: top + fading L/R legs, no bottom bar. */
function drawGlowFrame(
  ctx: CanvasRenderingContext2D,
  args: {
    title: string;
    subtitle: string;
    cw: number;
    ch: number;
    punchColor: string;
    textScale: number;
    uppercase: boolean;
  },
) {
  const { cw, ch, punchColor, textScale, uppercase } = args;
  const title = uppercase ? args.title.toUpperCase() : args.title;
  const subtitle = args.subtitle.toLowerCase();
  const frameW = cw * 0.85;
  const frameH = ch * 0.7;
  const fx = (cw - frameW) / 2;
  const fy = ch * 0.12;
  const stroke = Math.max(3, Math.round(cw * 0.007));
  const glow = punchColor || "#FFFFFF";

  // Top fades to black; bottom is solid black for the hook.
  const topFade = ctx.createLinearGradient(0, 0, 0, ch * 0.32);
  topFade.addColorStop(0, "rgba(0,0,0,0.92)");
  topFade.addColorStop(0.55, "rgba(0,0,0,0.35)");
  topFade.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = topFade;
  ctx.fillRect(0, 0, cw, ch * 0.32);

  // Soft top edge into solid black at the bottom.
  const solidY = ch * 0.68;
  const fadeH = ch * 0.16;
  const bottomFade = ctx.createLinearGradient(0, solidY - fadeH, 0, solidY);
  bottomFade.addColorStop(0, "rgba(0,0,0,0)");
  bottomFade.addColorStop(0.55, "rgba(0,0,0,0.7)");
  bottomFade.addColorStop(1, "rgba(0,0,0,1)");
  ctx.fillStyle = bottomFade;
  ctx.fillRect(0, solidY - fadeH, cw, fadeH);
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, solidY, cw, ch - solidY);

  const paintStroke = (alpha: number, blur: number, width: number) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = glow;
    ctx.lineWidth = width;
    ctx.lineCap = "square";
    ctx.shadowColor = glow;
    ctx.shadowBlur = blur;
    // Top
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + frameW, fy);
    ctx.stroke();
    // Left + right with vertical fade (draw in segments)
    const segs = 24;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const a = alpha * (1 - t0) * (1 - t0);
      if (a < 0.02) continue;
      ctx.globalAlpha = a;
      const y0 = fy + frameH * t0;
      const y1 = fy + frameH * t1;
      ctx.beginPath();
      ctx.moveTo(fx, y0);
      ctx.lineTo(fx, y1);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(fx + frameW, y0);
      ctx.lineTo(fx + frameW, y1);
      ctx.stroke();
    }
    ctx.restore();
  };

  paintStroke(0.35, 28, stroke * 2.2);
  paintStroke(0.9, 10, stroke);

  // Copy: eyebrow (white) + hook (punch) near bottom of frame.
  const maxW = frameW * 0.88;
  const hookSize = Math.round(cw * 0.072 * textScale);
  const eyeSize = Math.round(hookSize * 0.42);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const textY = fy + frameH * 0.78;

  if (subtitle.trim()) {
    ctx.font = `600 ${eyeSize}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = "#FFFFFF";
    const eyeLines = wrapLines(ctx, subtitle.trim(), maxW).slice(0, 2);
    eyeLines.forEach((line, i) => {
      ctx.fillText(line, cw / 2, textY - hookSize * 0.85 - (eyeLines.length - 1 - i) * eyeSize * 1.15);
    });
  }

  ctx.font = `900 ${hookSize}px system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = glow;
  ctx.shadowColor = "rgba(0,0,0,0.65)";
  ctx.shadowBlur = 8;
  const hookLines = wrapLines(ctx, title.trim() || DEFAULT_GLOW_HOOK, maxW).slice(0, 3);
  hookLines.forEach((line, i) => {
    ctx.fillText(line, cw / 2, textY + i * hookSize * 1.05);
  });
  ctx.shadowBlur = 0;
}

function drawOverlay(
  ctx: CanvasRenderingContext2D,
  args: {
    title: string;
    subtitle: string;
    style: StyleId;
    anchor: AnchorId;
    cw: number;
    ch: number;
    punchColor: string;
    textScale: number;
    uppercase: boolean;
    dim: number;
    vignette: number;
  },
) {
  const {
    title: rawTitle,
    subtitle: rawSub,
    style,
    anchor,
    cw,
    ch,
    punchColor,
    textScale,
    uppercase,
    dim,
    vignette,
  } = args;
  const title = uppercase ? rawTitle.toUpperCase() : rawTitle;
  const subtitle = uppercase ? rawSub.toUpperCase() : rawSub;

  if (style === "glow-frame") {
    if (dim > 0.01) {
      ctx.fillStyle = `rgba(0,0,0,${Math.min(0.5, dim)})`;
      ctx.fillRect(0, 0, cw, ch);
    }
    drawGlowFrame(ctx, {
      title: rawTitle,
      subtitle: rawSub,
      cw,
      ch,
      punchColor,
      textScale,
      uppercase,
    });
    return;
  }

  if (dim > 0.01) {
    ctx.fillStyle = `rgba(0,0,0,${Math.min(0.72, dim)})`;
    ctx.fillRect(0, 0, cw, ch);
  }
  if (vignette > 0.01) {
    const g = ctx.createRadialGradient(
      cw / 2,
      ch / 2,
      Math.min(cw, ch) * 0.2,
      cw / 2,
      ch / 2,
      Math.max(cw, ch) * 0.72,
    );
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(0,0,0,${Math.min(0.85, vignette)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
  }

  const pad = Math.round(cw * 0.06);
  const maxW = cw - pad * 2;
  const titleSize = Math.round(cw * 0.085 * textScale);
  ctx.textBaseline = "middle";
  ctx.font = `800 ${titleSize}px system-ui, -apple-system, sans-serif`;

  const titleLines = wrapLines(ctx, title || "YOUR HOOK", maxW);
  const subSize = Math.round(titleSize * 0.45);
  ctx.font = `600 ${subSize}px system-ui, -apple-system, sans-serif`;
  const subLines = subtitle.trim() ? wrapLines(ctx, subtitle, maxW) : [];

  const lineH = titleSize * 1.15;
  const subH = subSize * 1.2;
  const blockH =
    titleLines.length * lineH +
    (subLines.length ? subSize * 0.5 + subLines.length * subH : 0) +
    titleSize * 0.55;

  const cy =
    anchor === "top"
      ? pad + blockH / 2
      : anchor === "bottom"
        ? ch - pad - blockH / 2
        : ch * 0.42;

  const top = cy - blockH / 2;

  const boxPad = Math.round(titleSize * 0.35);
  const boxW = Math.min(maxW + boxPad * 2, cw - pad);
  const boxH = blockH;
  const bx = (cw - boxW) / 2;
  ctx.fillStyle = "rgba(11,11,11,0.9)";
  roundRect(ctx, bx, top, boxW, boxH, 16);
  ctx.fill();

  ctx.textAlign = "center";
  titleLines.forEach((line, i) => {
    const y = top + titleSize * 0.55 + i * lineH + titleSize * 0.15;
    const words = line.split(" ");
    const punch = words[words.length - 1] ?? line;
    const head = words.slice(0, -1).join(" ");
    ctx.font = `800 ${titleSize}px system-ui, -apple-system, sans-serif`;

    if (head) {
      const headW = ctx.measureText(`${head} `).width;
      const punchW = ctx.measureText(punch).width;
      const start = cw / 2 - (headW + punchW) / 2;
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "left";
      ctx.fillText(head, start, y);
      ctx.fillStyle = punchColor;
      ctx.fillText(punch, start + headW + 8, y);
      ctx.textAlign = "center";
      return;
    }

    ctx.fillStyle = punchColor;
    ctx.fillText(line, cw / 2, y);
  });

  if (subLines.length) {
    ctx.font = `600 ${subSize}px system-ui, sans-serif`;
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    subLines.forEach((line, i) => {
      const y =
        top + titleLines.length * lineH + titleSize * 0.35 + i * subH + titleSize * 0.1;
      ctx.fillText(line, cw / 2, y);
    });
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function ThumbnailPanel({
  jobId,
  now,
  seek,
  durationSec,
  defaultTitle,
  inserts = [],
}: {
  jobId: string;
  now: () => number;
  seek: (t: number) => void;
  durationSec: number;
  defaultTitle?: string;
  inserts?: EditInsert[];
  /** Ignored — thumbnails start clean; user opts into a grade. */
  defaultGrade?: GradeLookId;
}) {
  const [source, setSource] = useState<SourceId>("take");
  const [frameT, setFrameT] = useState(() => round2(Math.min(durationSec * 0.2, durationSec)));
  const [insertFile, setInsertFile] = useState<string | null>(inserts[0]?.file ?? null);
  const [packOpts, setPackOpts] = useState<PackOption[]>([]);
  const [packId, setPackId] = useState<string | null>(null);
  const [packLoading, setPackLoading] = useState(false);
  const [title, setTitle] = useState(
    () => (defaultTitle?.trim().slice(0, 48) || DEFAULT_GLOW_HOOK),
  );
  const [subtitle, setSubtitle] = useState("");
  const [aspect, setAspect] = useState<AspectId>("9:16");
  const [style, setStyle] = useState<StyleId>("glow-frame");
  const [anchor, setAnchor] = useState<AnchorId>("bottom");
  const [grade, setGrade] = useState<GradeLookId>("neutral");
  const [punchColor, setPunchColor] = useState("#FFFFFF");
  const [textScale, setTextScale] = useState(1);
  const [dim, setDim] = useState(0.08);
  const [vignette, setVignette] = useState(0);
  const [uppercase, setUppercase] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const pickStyle = (id: StyleId) => {
    setStyle(id);
    if (id === "glow-frame") {
      setPunchColor("#FFFFFF");
      setAnchor("bottom");
      setDim(0.08);
      setVignette(0);
      if (subtitle.trim() === "YOUR NAME ON") setSubtitle("");
      if (!title.trim() || title === DEFAULT_HOOK_LINE) setTitle(DEFAULT_GLOW_HOOK);
    } else {
      setPunchColor("#FF2D55");
      setAnchor("top");
    }
  };

  useEffect(() => {
    if (source !== "pack") return;
    if (packOpts.length) return;
    let cancelled = false;
    setPackLoading(true);
    void (async () => {
      try {
        const res = await fetch("/api/editing/stock", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jobId, action: "pack" }),
        });
        const json = (await res.json()) as {
          options?: { id: string; title: string; thumb: string; kind?: "photo" | "video" }[];
        };
        if (cancelled) return;
        const opts = (json.options ?? []).filter((o) => o.thumb);
        setPackOpts(opts);
        if (!packId && opts[0]) setPackId(opts[0].id);
      } catch {
        if (!cancelled) setErr("Could not load B-roll pack.");
      } finally {
        if (!cancelled) setPackLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [source, packOpts.length, jobId, packId]);

  useEffect(() => {
    if (source === "insert" && !insertFile && inserts[0]) {
      setInsertFile(inserts[0].file);
    }
  }, [source, insertFile, inserts]);

  const packThumb = packOpts.find((o) => o.id === packId)?.thumb ?? null;

  const src = useMemo(() => {
    if (source === "take") return frameUrl(jobId, frameT, 720);
    if (source === "insert" && insertFile) return insertPosterUrl(jobId, insertFile);
    if (source === "pack" && packThumb) return packThumb;
    return frameUrl(jobId, frameT, 720);
  }, [source, jobId, frameT, insertFile, packThumb]);

  const gradeCss = useMemo(() => cssGrade(grade), [grade]);
  // Optional grade as a light CSS filter — never re-encode a muddy proxy.
  const previewFilter =
    grade !== "neutral" && gradeCss.filter && gradeCss.filter !== "none"
      ? gradeCss.filter
      : undefined;
  const aspectMeta = ASPECTS.find((a) => a.id === aspect)!;

  const grabPlayhead = () => {
    const t = round2(Math.max(0, Math.min(durationSec, now())));
    setFrameT(t);
    setSource("take");
    seek(t);
  };

  const download = async () => {
    setBusy(true);
    setErr(null);
    try {
      const outW = aspect === "9:16" ? 1080 : aspect === "16:9" ? 1920 : 1080;
      const outH = aspect === "9:16" ? 1920 : aspect === "16:9" ? 1080 : 1080;
      // Always pull a hi-res clean still for export (not the muddy 270px graded thumb).
      const exportSrc =
        source === "take"
          ? frameUrl(jobId, frameT, Math.max(outW, outH))
          : source === "insert" && insertFile
            ? insertPosterUrl(jobId, insertFile)
            : source === "pack" && packThumb
              ? packThumb
              : frameUrl(jobId, frameT, Math.max(outW, outH));
      const img = await loadImage(exportSrc);
      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");
      if (grade !== "neutral" && gradeCss.filter && gradeCss.filter !== "none") {
        ctx.filter = gradeCss.filter;
      }
      drawCover(ctx, img, outW, outH);
      ctx.filter = "none";
      if (grade !== "neutral" && gradeCss.tint) {
        ctx.globalCompositeOperation = "soft-light";
        ctx.fillStyle = gradeCss.tint;
        ctx.fillRect(0, 0, outW, outH);
        ctx.globalCompositeOperation = "source-over";
      }
      drawOverlay(ctx, {
        title,
        subtitle,
        style,
        anchor,
        cw: outW,
        ch: outH,
        punchColor,
        textScale,
        uppercase,
        dim,
        vignette,
      });
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
      if (!blob) throw new Error("Export failed");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `thumbnail-${source}-${aspect.replace(":", "x")}.png`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not export thumbnail");
    } finally {
      setBusy(false);
    }
  };

  const punchWords = (uppercase ? title.toUpperCase() : title).trim().split(/\s+/).filter(Boolean);
  const punchWord = punchWords[punchWords.length - 1] ?? "EVERYTHING";
  const headWords = punchWords.slice(0, -1).join(" ");

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl border border-border bg-neutral-950">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
          <div className="flex flex-wrap items-center gap-1">
            {STYLES.map((s) => (
              <button
                key={s.id}
                type="button"
                title={s.hint}
                onClick={() => pickStyle(s.id)}
                className={cn(
                  "rounded-md px-2 py-1 text-[10px] font-extrabold tracking-wide transition",
                  style === s.id
                    ? "bg-white text-black"
                    : "bg-white/10 text-white/70 hover:bg-white/15",
                )}
              >
                {s.label.toUpperCase()}
              </button>
            ))}
            <span className="ml-1 hidden text-[11px] text-white/45 sm:inline">
              {STYLES.find((s) => s.id === style)?.hint}
            </span>
          </div>
          <SmallBtn disabled={busy} onClick={() => void download()}>
            {busy ? <RefreshCw className="size-3 animate-spin" /> : <Download className="size-3" />}
            PNG
          </SmallBtn>
        </div>

        <div className="flex flex-col items-center gap-3 p-3 sm:flex-row sm:items-start">
          <div
            className={cn(
              "relative w-full shrink-0 overflow-hidden rounded-xl bg-black ring-1 ring-white/10",
              aspect === "9:16"
                ? "max-w-[200px] aspect-[9/16] sm:w-[160px]"
                : aspect === "16:9"
                  ? "aspect-video max-w-md"
                  : "max-w-[220px] aspect-square sm:w-[180px]",
            )}
          >
            <img
              key={src}
              src={src}
              alt=""
              className="absolute inset-0 size-full object-cover"
              style={{ filter: previewFilter }}
            />
            {dim > 0.01 ? (
              <div
                className="pointer-events-none absolute inset-0 bg-black"
                style={{ opacity: Math.min(0.72, dim) }}
              />
            ) : null}
            {style !== "glow-frame" && vignette > 0.01 ? (
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background: `radial-gradient(circle at center, transparent 40%, rgba(0,0,0,${Math.min(0.85, vignette)}) 100%)`,
                }}
              />
            ) : null}
            {grade !== "neutral" && gradeCss.tint ? (
              <div
                className="pointer-events-none absolute inset-0 mix-blend-soft-light"
                style={{ background: gradeCss.tint }}
              />
            ) : null}
            <ThumbnailPreview
              title={title}
              subtitle={subtitle}
              style={style}
              anchor={anchor}
              punchColor={punchColor}
              textScale={textScale}
              uppercase={uppercase}
            />
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-white/55">
                {style === "glow-frame" ? "Hook (white)" : "Hook line"}
              </p>
              <input
                value={title}
                maxLength={48}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm font-semibold text-white placeholder:text-white/30 focus:border-white/40 focus:outline-none"
                placeholder={style === "glow-frame" ? DEFAULT_GLOW_HOOK : DEFAULT_HOOK_LINE}
              />
              {style === "glow-frame" ? (
                <p className="truncate text-[12px] font-extrabold tracking-tight" style={{ color: punchColor }}>
                  {(uppercase ? title : title).toUpperCase() || DEFAULT_GLOW_HOOK}
                </p>
              ) : (
                <p className="truncate text-[12px] font-extrabold tracking-tight text-white">
                  {headWords ? `${headWords} ` : null}
                  <span style={{ color: punchColor }}>{punchWord}</span>
                </p>
              )}
            </div>
            {style === "glow-frame" ? (
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-white/55">Eyebrow (white)</p>
                <input
                  value={subtitle}
                  maxLength={40}
                  onChange={(e) => setSubtitle(e.target.value.toLowerCase())}
                  className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm lowercase text-white placeholder:text-white/30 focus:border-white/40 focus:outline-none"
                  placeholder="@handle"
                />
              </div>
            ) : null}

            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-white/55">Punch colour</p>
              <div className="flex flex-wrap items-center gap-1.5">
                {PUNCH_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    title={c.label}
                    onClick={() => setPunchColor(c.id)}
                    className={cn(
                      "size-7 rounded-full ring-2 ring-offset-2 ring-offset-neutral-950 transition",
                      punchColor === c.id ? "ring-white" : "ring-transparent hover:ring-white/30",
                    )}
                    style={{ background: c.id }}
                  />
                ))}
                <input
                  type="color"
                  value={punchColor}
                  onChange={(e) => setPunchColor(e.target.value)}
                  className="size-7 cursor-pointer rounded-full border border-white/20 bg-transparent p-0"
                  title="Custom"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1">
              {(["top", "center", "bottom"] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setAnchor(a)}
                  className={cn(
                    "rounded-lg px-2.5 py-1.5 text-[11px] font-medium capitalize transition",
                    anchor === a
                      ? "bg-white text-black"
                      : "bg-white/10 text-white/70 hover:bg-white/15",
                  )}
                >
                  {a}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setUppercase((v) => !v)}
                className={cn(
                  "rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition",
                  uppercase ? "bg-white text-black" : "bg-white/10 text-white/70 hover:bg-white/15",
                )}
              >
                AA
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-border bg-muted/15 p-3">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ["take", "Take", true],
              ["insert", "B-roll", inserts.length > 0],
              ["pack", "Pack", true],
            ] as const
          ).map(([id, label, enabled]) => (
            <button
              key={id}
              type="button"
              disabled={!enabled}
              onClick={() => setSource(id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition",
                source === id
                  ? "bg-primary text-primary-foreground"
                  : "bg-background text-muted-foreground hover:text-foreground disabled:opacity-40",
              )}
            >
              {id === "take" ? <ImageIcon className="size-3" /> : <Film className="size-3" />}
              {label}
            </button>
          ))}
          <div className="ml-auto flex gap-1">
            {ASPECTS.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setAspect(a.id)}
                className={cn(
                  "rounded-lg px-2 py-1.5 text-[10px] font-semibold transition",
                  aspect === a.id
                    ? "bg-primary text-primary-foreground"
                    : "bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                {a.id}
              </button>
            ))}
          </div>
        </div>

        {source === "take" ? (
          <div className="flex flex-wrap items-center gap-2">
            <SmallBtn onClick={grabPlayhead}>
              <ImageIcon className="size-3" /> Playhead · {fmt(now())}
            </SmallBtn>
            <input
              type="range"
              min={0}
              max={Math.max(0.1, durationSec)}
              step={0.05}
              value={frameT}
              onChange={(e) => {
                const t = round2(Number(e.target.value));
                setFrameT(t);
                seek(t);
              }}
              className="min-w-[7rem] flex-1 accent-foreground"
            />
            <span className="font-mono text-[11px] text-muted-foreground">{fmt(frameT)}</span>
          </div>
        ) : null}

        {source === "insert" ? (
          inserts.length ? (
            <div className="grid grid-cols-4 gap-1.5">
              {inserts.map((ins) => (
                <button
                  key={ins.id}
                  type="button"
                  onClick={() => setInsertFile(ins.file)}
                  className={cn(
                    "overflow-hidden rounded-lg ring-1 transition",
                    insertFile === ins.file
                      ? "ring-foreground"
                      : "ring-border hover:ring-foreground/40",
                  )}
                  title={ins.label}
                >
                  <img
                    src={insertPosterUrl(jobId, ins.file)}
                    alt=""
                    className="aspect-[9/16] w-full object-cover"
                  />
                </button>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground">Add B-roll on the timeline first.</p>
          )
        ) : null}

        {source === "pack" ? (
          <div className="max-h-40 overflow-y-auto rounded-xl border border-border bg-background p-1.5">
            {packLoading ? (
              <p className="px-2 py-3 text-[11px] text-muted-foreground">Loading pack…</p>
            ) : (
              <div className="grid grid-cols-5 gap-1">
                {packOpts.slice(0, 80).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setPackId(o.id)}
                    className={cn(
                      "overflow-hidden rounded-md ring-1 transition",
                      packId === o.id ? "ring-foreground" : "ring-transparent hover:ring-border",
                    )}
                    title={o.title}
                  >
                    <img src={o.thumb} alt="" className="aspect-square w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>

      <div className="space-y-2.5">
        {style !== "glow-frame" ? (
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-muted-foreground">Subtitle</span>
            <input
              value={subtitle}
              maxLength={60}
              onChange={(e) => setSubtitle(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
              placeholder="Optional line under the punch"
            />
          </label>
        ) : null}

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-muted-foreground">Grade</p>
          <Dropdown
            ariaLabel="Thumbnail grade"
            value={grade}
            onChange={(v) => setGrade(v as GradeLookId)}
            options={GRADE_LOOKS.map((g) => ({ value: g.id, label: g.label, hint: g.hint }))}
            triggerClassName="w-full rounded-lg px-2.5 py-1.5 text-xs"
          />
        </div>

        <div className="space-y-2 rounded-xl border border-border/70 bg-muted/10 p-2.5">
          {(
            [
              ["Size", textScale, 0.7, 1.45, 0.05, setTextScale],
              ["Dim", dim, 0, 0.7, 0.05, setDim],
              ["Vignette", vignette, 0, 0.9, 0.05, setVignette],
            ] as const
          ).map(([label, value, min, max, step, set]) => (
            <label
              key={label}
              className="flex items-center justify-between gap-3 text-[11px] text-muted-foreground"
            >
              <span className="w-14 shrink-0">{label}</span>
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={value}
                onChange={(e) => set(Number(e.target.value))}
                className="min-w-0 flex-1 accent-foreground"
              />
              <span className="w-8 font-mono text-foreground">{value.toFixed(2)}</span>
            </label>
          ))}
        </div>
      </div>

      {err ? <p className="text-xs text-destructive">{err}</p> : null}
      <p className="text-[10px] text-muted-foreground">
        {aspectMeta.label} · {source} · {grade}
      </p>
    </div>
  );
}

function ThumbnailPreview({
  title,
  subtitle,
  style,
  anchor,
  punchColor,
  textScale,
  uppercase,
}: {
  title: string;
  subtitle: string;
  style: StyleId;
  anchor: AnchorId;
  punchColor: string;
  textScale: number;
  uppercase: boolean;
}) {
  const display = uppercase ? (title || "YOUR HOOK").toUpperCase() : title || "YOUR HOOK";
  const words = display.trim().split(/\s+/);
  const punch = words[words.length - 1] ?? "";
  const head = words.slice(0, -1).join(" ");
  const eye = subtitle.toLowerCase();
  const size = `${Math.round(14 * textScale)}px`;
  const glow = punchColor || "#FFFFFF";

  if (style === "glow-frame") {
    return (
      <div className="pointer-events-none absolute inset-0">
        <div
          className="absolute inset-x-0 top-0 h-[32%]"
          style={{
            background:
              "linear-gradient(to bottom, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.35) 55%, rgba(0,0,0,0) 100%)",
          }}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-[48%]"
          style={{
            background:
              "linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,0.7) 28%, #000 42%, #000 100%)",
          }}
        />
        {/* Open frame: 85% × 70%, no bottom bar, L/R fade out */}
        <div
          className="absolute left-[7.5%] top-[12%] h-[70%] w-[85%]"
          style={{
            borderTop: `2.5px solid ${glow}`,
            borderLeft: `2.5px solid ${glow}`,
            borderRight: `2.5px solid ${glow}`,
            borderBottom: "none",
            boxShadow: `0 0 14px ${glow}88, inset 0 0 10px ${glow}22`,
            WebkitMaskImage:
              "linear-gradient(to bottom, #000 0%, #000 55%, transparent 100%)",
            maskImage: "linear-gradient(to bottom, #000 0%, #000 55%, transparent 100%)",
          }}
        />
        <div className="absolute inset-x-[10%] bottom-[18%] text-center">
          {eye.trim() ? (
            <p className="mb-0.5 text-[8px] font-semibold lowercase tracking-wide text-white">{eye}</p>
          ) : null}
          <p
            className="leading-[1.05] font-black tracking-tight"
            style={{ fontSize: `${Math.round(11 * textScale)}px`, color: glow, textShadow: `0 0 10px ${glow}66` }}
          >
            {display || DEFAULT_GLOW_HOOK}
          </p>
        </div>
      </div>
    );
  }

  const pos =
    anchor === "top" ? "top-[6%]" : anchor === "bottom" ? "bottom-[10%]" : "top-[38%]";

  return (
    <div className={cn("pointer-events-none absolute inset-x-[5%]", pos)}>
      <div className="rounded-lg bg-black/92 px-2.5 py-2 text-center shadow-lg shadow-black/40">
        <p
          className="leading-[1.05] font-extrabold tracking-tight text-white"
          style={{ fontSize: size }}
        >
          {head ? (
            <>
              {head} <span style={{ color: punchColor }}>{punch}</span>
            </>
          ) : (
            <span style={{ color: punchColor }}>{punch || display}</span>
          )}
        </p>
        {subtitle.trim() ? (
          <p className="mt-1 text-[9px] font-medium text-white/80">
            {uppercase ? subtitle.toUpperCase() : subtitle}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}
