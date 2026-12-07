"use client";

/* eslint-disable @next/next/no-img-element -- job frame / pack stills are dynamic URLs */

import { Download, Film, ImageIcon, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Dropdown, SectionTitle, SmallBtn, fmt } from "@/components/editing-ui";
import {
  GRADE_LOOKS,
  cssGrade,
  type GradeLookId,
} from "@/lib/edit-grade";
import type { EditInsert } from "@/lib/edit-overlay";
import { cn } from "@/lib/utils";

type AspectId = "9:16" | "16:9" | "1:1";
type StyleId = "hormozi" | "marker" | "brutal" | "soft" | "news" | "glass";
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
  { id: "hormozi", label: "Hormozi", hint: "Dark box + yellow punch" },
  { id: "marker", label: "Marker", hint: "Highlighter under last word" },
  { id: "brutal", label: "Brutal", hint: "Hard white slug" },
  { id: "soft", label: "Soft", hint: "Clean stacked type" },
  { id: "news", label: "Breaking", hint: "LIVE banner" },
  { id: "glass", label: "Glass", hint: "Frosted card" },
];

const PUNCH_COLORS = [
  { id: "#FFE600", label: "Yellow" },
  { id: "#A3FF12", label: "Lime" },
  { id: "#FFFFFF", label: "White" },
  { id: "#FDE047", label: "Marker" },
  { id: "#FF4D6D", label: "Hot" },
  { id: "#38BDF8", label: "Sky" },
];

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
  const titleSize = Math.round(cw * (style === "soft" ? 0.07 : 0.085) * textScale);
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
    (style === "news" ? titleSize * 0.9 : titleSize * 0.55);

  const cy =
    anchor === "top"
      ? pad + blockH / 2
      : anchor === "bottom"
        ? ch - pad - blockH / 2
        : ch * 0.42;

  const top = cy - blockH / 2;

  if (style === "news") {
    ctx.fillStyle = "#111111";
    ctx.fillRect(0, top, cw, blockH);
    ctx.fillStyle = "#E11D48";
    const liveW = Math.round(cw * 0.16);
    ctx.beginPath();
    roundRect(ctx, pad, top + blockH / 2 - titleSize * 0.35, liveW, titleSize * 0.7, 8);
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `800 ${Math.round(titleSize * 0.38)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("LIVE", pad + liveW / 2, top + blockH / 2);
    ctx.textAlign = "left";
    ctx.font = `800 ${Math.round(titleSize * 0.55)}px system-ui, sans-serif`;
    ctx.fillText((title || "BREAKING").slice(0, 28), pad + liveW + 16, top + blockH / 2);
    ctx.fillStyle = punchColor;
    ctx.fillRect(0, top + blockH - 4, cw, 4);
    return;
  }

  if (style === "hormozi" || style === "glass" || style === "brutal") {
    const boxPad = Math.round(titleSize * 0.35);
    const boxW = Math.min(maxW + boxPad * 2, cw - pad);
    const boxH = blockH;
    const bx = (cw - boxW) / 2;
    if (style === "brutal") {
      ctx.fillStyle = "#FFFFFF";
      roundRect(ctx, bx, top, boxW, boxH, 0);
      ctx.fill();
    } else if (style === "glass") {
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      roundRect(ctx, bx, top, boxW, boxH, 22);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.3)";
      ctx.lineWidth = 2;
      roundRect(ctx, bx + 1, top + 1, boxW - 2, boxH - 2, 20);
      ctx.stroke();
    } else {
      ctx.fillStyle = "rgba(11,11,11,0.9)";
      roundRect(ctx, bx, top, boxW, boxH, 16);
      ctx.fill();
    }
  }

  ctx.textAlign = "center";
  titleLines.forEach((line, i) => {
    const y = top + titleSize * 0.55 + i * lineH + (style === "hormozi" ? titleSize * 0.15 : 0);
    const words = line.split(" ");
    const punch = words[words.length - 1] ?? line;
    const head = words.slice(0, -1).join(" ");
    ctx.font = `800 ${titleSize}px system-ui, -apple-system, sans-serif`;

    if (style === "hormozi" && head) {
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

    if (style === "marker") {
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = Math.max(4, titleSize * 0.08);
      ctx.lineJoin = "round";
      ctx.strokeText(line, cw / 2, y);
      ctx.fillText(line, cw / 2, y);
      if (i === titleLines.length - 1) {
        const w = ctx.measureText(line).width;
        ctx.fillStyle = punchColor;
        ctx.globalAlpha = 0.9;
        ctx.fillRect(cw / 2 - w / 2 - 6, y + titleSize * 0.28, w + 12, titleSize * 0.28);
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#FFFFFF";
        ctx.strokeText(line, cw / 2, y);
        ctx.fillText(line, cw / 2, y);
      }
      return;
    }

    if (style === "brutal") {
      ctx.fillStyle = "#0B0B0B";
      ctx.fillText(line, cw / 2, y);
      return;
    }

    ctx.fillStyle = "#FFFFFF";
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = Math.max(3, titleSize * 0.06);
    ctx.lineJoin = "round";
    if (style !== "soft" && style !== "glass") {
      ctx.strokeText(line, cw / 2, y);
    }
    ctx.fillText(line, cw / 2, y);
  });

  if (subLines.length) {
    ctx.font = `600 ${subSize}px system-ui, sans-serif`;
    ctx.fillStyle = style === "brutal" ? "#333333" : "rgba(255,255,255,0.85)";
    subLines.forEach((line, i) => {
      const y =
        top +
        titleLines.length * lineH +
        titleSize * 0.35 +
        i * subH +
        (style === "hormozi" ? titleSize * 0.1 : 0);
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
  const [title, setTitle] = useState(defaultTitle?.slice(0, 48) || "STOP SCROLLING");
  const [subtitle, setSubtitle] = useState("");
  const [aspect, setAspect] = useState<AspectId>("9:16");
  // Soft = no dark slug over the frame (Hormozi box was reading as "dimmed").
  const [style, setStyle] = useState<StyleId>("soft");
  const [anchor, setAnchor] = useState<AnchorId>("center");
  const [grade, setGrade] = useState<GradeLookId>("neutral");
  const [punchColor, setPunchColor] = useState("#FFE600");
  const [textScale, setTextScale] = useState(1);
  const [dim, setDim] = useState(0);
  const [vignette, setVignette] = useState(0);
  const [uppercase, setUppercase] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionTitle hint="Source + grade + type → PNG">Thumbnail Builder</SectionTitle>
        <SmallBtn disabled={busy} onClick={() => void download()}>
          {busy ? <RefreshCw className="size-3 animate-spin" /> : <Download className="size-3" />}
          Download PNG
        </SmallBtn>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Pull a still from your take or mr.iliquid B-roll, grade it, customise the cover line, download.
      </p>

      <div className="space-y-1.5">
        <p className="text-[11px] font-medium text-muted-foreground">Source</p>
        <div className="flex flex-wrap gap-1">
          <SmallBtn active={source === "take"} onClick={() => setSource("take")}>
            <ImageIcon className="size-3" /> Take
          </SmallBtn>
          <SmallBtn
            active={source === "insert"}
            onClick={() => setSource("insert")}
            disabled={!inserts.length}
            title={inserts.length ? "From timeline B-roll" : "No B-roll inserts yet"}
          >
            <Film className="size-3" /> Timeline B-roll
          </SmallBtn>
          <SmallBtn active={source === "pack"} onClick={() => setSource("pack")}>
            Pack B-roll
          </SmallBtn>
        </div>
      </div>

      {source === "take" ? (
        <div className="flex flex-wrap items-center gap-2">
          <SmallBtn onClick={grabPlayhead}>
            <ImageIcon className="size-3" /> Use playhead · {fmt(now())}
          </SmallBtn>
          <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
            Scrub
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
              className="w-28 accent-foreground"
            />
            <span className="font-mono">{fmt(frameT)}</span>
          </label>
        </div>
      ) : null}

      {source === "insert" ? (
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-muted-foreground">Timeline inserts</p>
          {inserts.length ? (
            <div className="grid grid-cols-3 gap-1.5">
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
          )}
        </div>
      ) : null}

      {source === "pack" ? (
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-muted-foreground">
            mr.iliquid pack {packLoading ? "· loading…" : packOpts.length ? `· ${packOpts.length}` : ""}
          </p>
          <div className="max-h-48 overflow-y-auto rounded-xl border border-border p-1.5">
            <div className="grid grid-cols-4 gap-1">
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
          </div>
        </div>
      ) : null}

      <div
        className={cn(
          "relative mx-auto w-full overflow-hidden rounded-2xl bg-black ring-1 ring-border",
          aspect === "9:16"
            ? "max-w-[220px] aspect-[9/16]"
            : aspect === "16:9"
              ? "aspect-video"
              : "max-w-[280px] aspect-square",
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
        {vignette > 0.01 ? (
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

      <label className="block space-y-1">
        <span className="text-[11px] font-medium text-muted-foreground">Headline</span>
        <input
          value={title}
          maxLength={48}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
          placeholder="STOP SCROLLING"
        />
      </label>
      <label className="block space-y-1">
        <span className="text-[11px] font-medium text-muted-foreground">Subtitle (optional)</span>
        <input
          value={subtitle}
          maxLength={60}
          onChange={(e) => setSubtitle(e.target.value)}
          className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
          placeholder="One line under the punch"
        />
      </label>

      <div className="space-y-1.5">
        <p className="text-[11px] font-medium text-muted-foreground">Aspect</p>
        <div className="flex flex-wrap gap-1">
          {ASPECTS.map((a) => (
            <SmallBtn key={a.id} active={aspect === a.id} onClick={() => setAspect(a.id)}>
              {a.label} · {a.id}
            </SmallBtn>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-[11px] font-medium text-muted-foreground">Colour grade</p>
        <Dropdown
          ariaLabel="Thumbnail grade"
          value={grade}
          onChange={(v) => setGrade(v as GradeLookId)}
          options={GRADE_LOOKS.map((g) => ({ value: g.id, label: g.label, hint: g.hint }))}
          triggerClassName="w-full rounded-lg px-2.5 py-1.5 text-xs"
        />
      </div>

      <div className="space-y-1.5">
        <p className="text-[11px] font-medium text-muted-foreground">Look</p>
        <Dropdown
          ariaLabel="Thumbnail style"
          value={style}
          onChange={(v) => setStyle(v as StyleId)}
          options={STYLES.map((s) => ({ value: s.id, label: s.label, hint: s.hint }))}
          triggerClassName="w-full rounded-lg px-2.5 py-1.5 text-xs"
        />
      </div>

      <div className="space-y-1.5">
        <p className="text-[11px] font-medium text-muted-foreground">Punch colour</p>
        <div className="flex flex-wrap gap-1.5">
          {PUNCH_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              title={c.label}
              onClick={() => setPunchColor(c.id)}
              className={cn(
                "size-7 rounded-full ring-2 ring-offset-2 ring-offset-background transition",
                punchColor === c.id ? "ring-foreground" : "ring-transparent",
              )}
              style={{ background: c.id }}
            />
          ))}
          <input
            type="color"
            value={punchColor}
            onChange={(e) => setPunchColor(e.target.value)}
            className="size-7 cursor-pointer rounded-full border border-border bg-transparent p-0"
            title="Custom"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-[11px] font-medium text-muted-foreground">Place text</p>
        <div className="flex flex-wrap gap-1">
          {(["top", "center", "bottom"] as const).map((a) => (
            <SmallBtn key={a} active={anchor === a} onClick={() => setAnchor(a)}>
              {a[0]!.toUpperCase() + a.slice(1)}
            </SmallBtn>
          ))}
          <SmallBtn active={uppercase} onClick={() => setUppercase((v) => !v)}>
            AA
          </SmallBtn>
        </div>
      </div>

      <label className="flex items-center justify-between gap-3 text-[11px] text-muted-foreground">
        Text size
        <input
          type="range"
          min={0.7}
          max={1.45}
          step={0.05}
          value={textScale}
          onChange={(e) => setTextScale(Number(e.target.value))}
          className="w-32 accent-foreground"
        />
        <span className="w-8 font-mono text-foreground">{textScale.toFixed(2)}</span>
      </label>
      <label className="flex items-center justify-between gap-3 text-[11px] text-muted-foreground">
        Dim
        <input
          type="range"
          min={0}
          max={0.7}
          step={0.05}
          value={dim}
          onChange={(e) => setDim(Number(e.target.value))}
          className="w-32 accent-foreground"
        />
        <span className="w-8 font-mono text-foreground">{dim.toFixed(2)}</span>
      </label>
      <label className="flex items-center justify-between gap-3 text-[11px] text-muted-foreground">
        Vignette
        <input
          type="range"
          min={0}
          max={0.9}
          step={0.05}
          value={vignette}
          onChange={(e) => setVignette(Number(e.target.value))}
          className="w-32 accent-foreground"
        />
        <span className="w-8 font-mono text-foreground">{vignette.toFixed(2)}</span>
      </label>

      {err ? <p className="text-xs text-destructive">{err}</p> : null}
      <p className="text-[10px] text-muted-foreground">
        Export {aspectMeta.label}: high-res PNG · source {source} · grade {grade}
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
  const pos =
    anchor === "top" ? "top-[8%]" : anchor === "bottom" ? "bottom-[10%]" : "top-[38%]";
  const size = `${Math.round(13 * textScale)}px`;

  if (style === "news") {
    return (
      <div className={cn("pointer-events-none absolute inset-x-0", pos)}>
        <div className="bg-[#111] px-2 py-2">
          <div className="flex items-center gap-2">
            <span className="rounded bg-[#E11D48] px-1.5 py-0.5 text-[9px] font-bold text-white">
              LIVE
            </span>
            <span className="truncate text-[11px] font-bold text-white">{display || "BREAKING"}</span>
          </div>
          <div className="mt-1.5 h-0.5" style={{ background: punchColor }} />
        </div>
      </div>
    );
  }

  return (
    <div className={cn("pointer-events-none absolute inset-x-[6%]", pos)}>
      <div
        className={cn(
          "px-2.5 py-2 text-center",
          style === "hormozi" && "rounded-lg bg-black/90",
          style === "glass" && "rounded-2xl bg-white/15 ring-1 ring-white/30 backdrop-blur-[2px]",
          style === "brutal" && "bg-white",
        )}
      >
        <p
          className={cn(
            "leading-tight font-extrabold tracking-tight",
            style === "brutal" ? "text-black" : "text-white",
            style === "soft" && "drop-shadow",
          )}
          style={{ fontSize: size }}
        >
          {style === "hormozi" && head ? (
            <>
              {head} <span style={{ color: punchColor }}>{punch}</span>
            </>
          ) : style === "marker" ? (
            <span className="relative inline-block">
              {display}
              <span
                className="absolute inset-x-0 bottom-0 h-1.5 opacity-70"
                style={{ background: punchColor }}
              />
            </span>
          ) : (
            display
          )}
        </p>
        {subtitle.trim() ? (
          <p
            className={cn(
              "mt-1 text-[10px]",
              style === "brutal" ? "text-neutral-600" : "text-white/85",
            )}
          >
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
