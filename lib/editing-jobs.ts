/**
 * On-disk jobs for the Editing tool: the uploaded take, analysis, edit.json,
 * and rendered MP4s live under tmp/editing-jobs/<jobId>/.
 * Fresh uploads expire quickly; once you Save or Export they are kept so you
 * can leave and open the project again later.
 */

import { randomBytes } from "crypto";
import fs from "fs/promises";
import path from "path";

import type { EditDoc } from "@/lib/edit-overlay";
import type { VideoAnalysis } from "@/lib/editing";

/** Unsaved / abandoned uploads. */
export const EDITING_JOB_TTL_MS = 24 * 60 * 60 * 1000;
/** After Save or Export — reopen for weeks. */
export const EDITING_JOB_KEPT_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const JOB_ID_RE = /^[a-f0-9]{24}$/;

export function editingJobsRoot(): string {
  return path.join(process.cwd(), "tmp", "editing-jobs");
}

export function isValidJobId(id: unknown): id is string {
  return typeof id === "string" && JOB_ID_RE.test(id);
}

export function jobDir(jobId: string): string {
  if (!isValidJobId(jobId)) throw new Error("Invalid job id.");
  return path.join(editingJobsRoot(), jobId);
}

function jobMetaPath(jobId: string): string {
  return path.join(jobDir(jobId), "meta.json");
}

export type EditingJobMeta = {
  kept?: boolean;
  keptAt?: string;
  label?: string;
  updatedAt?: string;
};

async function readJobMeta(jobId: string): Promise<EditingJobMeta | null> {
  try {
    const raw = await fs.readFile(jobMetaPath(jobId), "utf8");
    return JSON.parse(raw) as EditingJobMeta;
  } catch {
    return null;
  }
}

async function writeJobMeta(jobId: string, patch: EditingJobMeta): Promise<void> {
  const prev = (await readJobMeta(jobId)) ?? {};
  const next: EditingJobMeta = {
    ...prev,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  await fs.writeFile(jobMetaPath(jobId), `${JSON.stringify(next, null, 2)}\n`);
}

/** True once the project has a saved edit or an exported MP4. */
export async function jobIsKept(jobId: string): Promise<boolean> {
  if (!isValidJobId(jobId)) return false;
  const dir = jobDir(jobId);
  const meta = await readJobMeta(jobId);
  if (meta?.kept) return true;
  try {
    const files = await fs.readdir(dir);
    return files.includes("edit.json") || files.includes("out.mp4") || files.includes("edit.LOCKED.json");
  } catch {
    return false;
  }
}

async function jobTtlMs(jobId: string): Promise<number> {
  return (await jobIsKept(jobId)) ? EDITING_JOB_KEPT_TTL_MS : EDITING_JOB_TTL_MS;
}

/** Pin a job after Save / Export so it survives leaving the tab. */
export async function markJobKept(jobId: string, label?: string): Promise<void> {
  if (!isValidJobId(jobId)) return;
  await writeJobMeta(jobId, {
    kept: true,
    keptAt: new Date().toISOString(),
    ...(label ? { label: label.slice(0, 80) } : {}),
  });
  await touchJob(jobId);
}

export async function purgeExpiredJobs(now = Date.now()): Promise<void> {
  const root = editingJobsRoot();
  let entries: string[];
  try {
    entries = await fs.readdir(root);
  } catch {
    return;
  }
  await Promise.all(
    entries.map(async (name) => {
      if (!isValidJobId(name)) return;
      const dir = path.join(root, name);
      try {
        const stat = await fs.stat(dir);
        const ttl = await jobTtlMs(name);
        if (now - stat.mtimeMs > ttl) {
          await fs.rm(dir, { recursive: true, force: true });
        }
      } catch {
        /* already gone */
      }
    }),
  );
}

export async function createJob(): Promise<{ jobId: string; dir: string }> {
  await purgeExpiredJobs();
  const jobId = randomBytes(12).toString("hex");
  const dir = jobDir(jobId);
  await fs.mkdir(dir, { recursive: true });
  return { jobId, dir };
}

export async function jobExists(jobId: string): Promise<boolean> {
  if (!isValidJobId(jobId)) return false;
  try {
    const dir = jobDir(jobId);
    const stat = await fs.stat(dir);
    const ttl = await jobTtlMs(jobId);
    return Date.now() - stat.mtimeMs <= ttl;
  } catch {
    return false;
  }
}

export async function touchJob(jobId: string): Promise<void> {
  const now = new Date();
  await fs.utimes(jobDir(jobId), now, now).catch(() => undefined);
}

export type EditingJobSummary = {
  jobId: string;
  updatedAt: string;
  kept: boolean;
  hasExport: boolean;
  hasPreview: boolean;
  label: string;
  durationSec: number | null;
};

/** Recent jobs still on disk (kept first), for reopen UI. */
export async function listEditingJobs(limit = 12): Promise<EditingJobSummary[]> {
  await purgeExpiredJobs();
  const root = editingJobsRoot();
  let entries: string[];
  try {
    entries = await fs.readdir(root);
  } catch {
    return [];
  }
  const rows: EditingJobSummary[] = [];
  for (const name of entries) {
    if (!isValidJobId(name)) continue;
    if (!(await jobExists(name))) continue;
    const dir = jobDir(name);
    try {
      const [stat, files, meta, editRaw] = await Promise.all([
        fs.stat(dir),
        fs.readdir(dir),
        readJobMeta(name),
        fs.readFile(path.join(dir, "edit.json"), "utf8").catch(() => null),
      ]);
      let durationSec: number | null = null;
      let label = meta?.label?.trim() || "";
      if (editRaw) {
        try {
          const edit = JSON.parse(editRaw) as EditDoc;
          durationSec = Number.isFinite(edit.durationSec) ? edit.durationSec : null;
          if (!label) {
            const hook = edit.hookTitle?.trim();
            const call = edit.callouts?.find((c) => c.text.trim())?.text.trim();
            label = (hook || call || "Saved edit").replace(/\s+/g, " ").slice(0, 60);
          }
        } catch {
          /* ignore */
        }
      }
      if (!label) label = files.includes("out.mp4") ? "Exported edit" : "Take";
      rows.push({
        jobId: name,
        updatedAt: new Date(stat.mtimeMs).toISOString(),
        kept: Boolean(meta?.kept) || files.includes("edit.json") || files.includes("out.mp4"),
        hasExport: files.includes("out.mp4"),
        hasPreview: files.includes("preview.mp4"),
        label,
        durationSec,
      });
    } catch {
      /* skip */
    }
  }
  rows.sort((a, b) => {
    if (a.kept !== b.kept) return a.kept ? -1 : 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
  return rows.slice(0, Math.max(1, Math.min(40, limit)));
}

export async function findSourceVideo(jobId: string): Promise<string | null> {
  const dir = jobDir(jobId);
  try {
    const files = await fs.readdir(dir);
    const src = files.find((f) => /^source\.(mp4|mov|webm|m4v)$/.test(f));
    return src ? path.join(dir, src) : null;
  } catch {
    return null;
  }
}

export async function saveJobAnalysis(
  jobId: string,
  analysis: VideoAnalysis,
): Promise<void> {
  await fs.writeFile(
    path.join(jobDir(jobId), "analysis.json"),
    JSON.stringify(analysis),
  );
}

export async function loadJobAnalysis(
  jobId: string,
): Promise<VideoAnalysis | null> {
  try {
    const raw = await fs.readFile(
      path.join(jobDir(jobId), "analysis.json"),
      "utf8",
    );
    return JSON.parse(raw) as VideoAnalysis;
  } catch {
    return null;
  }
}

export type JobVideoKind = "edit" | "preview" | "part";

export function isJobVideoKind(v: unknown): v is JobVideoKind {
  return v === "edit" || v === "preview" || v === "part";
}

/**
 * `edit` = full draft MP4 (`out.mp4`)
 * `part` = 5s “Render this part” check (`out-part.mp4`) — never overwrites full export
 * `preview` = light editor proxy
 */
export function jobVideoPath(jobId: string, kind: JobVideoKind): string {
  const name =
    kind === "edit" ? "out.mp4" : kind === "part" ? "out-part.mp4" : "preview.mp4";
  return path.join(jobDir(jobId), name);
}

function mmss(t: number): string {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, "0")}`;
}

/** Human + machine timings lock so agents can fix one cut without rewriting graphics. */
async function writeTimingsLock(jobId: string, doc: EditDoc): Promise<void> {
  const dir = jobDir(jobId);
  const stamp = new Date().toISOString();
  const cuts = doc.cuts ?? [];
  const inserts = doc.inserts ?? [];
  const popups = doc.popups ?? [];
  const callouts = doc.callouts ?? [];

  const extract = {
    jobId,
    lockedAt: stamp,
    durationSec: doc.durationSec,
    rules: [
      "DO NOT rewrite cuts/popups/callouts/inserts wholesale.",
      "When user says fix THIS cut/graphic/broll, change ONLY that indexed item.",
      "Always re-read TIMINGS.lock.json + edit.LOCKED.json before any edit mutation.",
    ],
    cuts: cuts.map((c, i) => ({
      i,
      start: c.start,
      end: c.end,
      label: `${mmss(c.start)} → ${mmss(c.end)}`,
    })),
    broll_inserts: inserts.map((ins, i) => ({
      i,
      id: ins.id,
      file: ins.file,
      label: ins.label,
      mode: ins.mode,
      start: ins.start,
      end: ins.end,
      range: `${mmss(ins.start)} → ${mmss(ins.end)}`,
    })),
    popups_graphics: popups.map((p, i) => ({
      i,
      kind: p.kind,
      title: p.title,
      text: p.text,
      start: p.start,
      end: p.end,
      range: `${mmss(p.start)} → ${mmss(p.end)}`,
    })),
    callouts: callouts.map((c, i) => ({
      i,
      text: c.text,
      depth: c.depth,
      shape: c.shape,
      start: c.start,
      end: c.end,
      range: `${mmss(c.start)} → ${mmss(c.end)}`,
    })),
  };

  const md = [
    `# Edit timings LOCK — job \`${jobId}\``,
    "",
    `- Locked at: **${stamp}** (user Save)`,
    `- Frozen full doc: \`edit.LOCKED.json\``,
    `- Machine extract: \`TIMINGS.lock.json\``,
    `- Source duration: **${doc.durationSec}s**`,
    "",
    "## Agent rules",
    "1. **Do not** invent new cuts or rewrite graphic times.",
    "2. When asked to fix a cut/graphic/B-roll, change **only that item**.",
    "3. Re-read this file + `edit.LOCKED.json` before mutating `edit.json`.",
    "",
    "## Cuts (ranges REMOVED from source)",
    "",
    "| # | Start | End | Clock |",
    "|---|------:|----:|-------|",
    ...cuts.map(
      (c, i) =>
        `| ${i} | ${c.start.toFixed(2)} | ${c.end.toFixed(2)} | ${mmss(c.start)} → ${mmss(c.end)} |`,
    ),
    "",
    "## B-roll inserts",
    "",
    "| # | Start | End | Clock | File | Label |",
    "|---|------:|----:|-------|------|-------|",
    ...inserts.map(
      (ins, i) =>
        `| ${i} | ${ins.start.toFixed(2)} | ${ins.end.toFixed(2)} | ${mmss(ins.start)} → ${mmss(ins.end)} | \`${ins.file ?? ""}\` | ${ins.label ?? ""} |`,
    ),
    "",
    "## Graphics (popups)",
    "",
    "| # | Start | End | Clock | Kind | Title |",
    "|---|------:|----:|-------|------|-------|",
    ...popups.map(
      (p, i) =>
        `| ${i} | ${p.start.toFixed(2)} | ${p.end.toFixed(2)} | ${mmss(p.start)} → ${mmss(p.end)} | ${p.kind ?? ""} | ${p.title ?? p.text ?? ""} |`,
    ),
    "",
    "## Callouts",
    "",
    "| # | Start | End | Clock | Text | Depth |",
    "|---|------:|----:|-------|------|-------|",
    ...callouts.map(
      (c, i) =>
        `| ${i} | ${c.start.toFixed(2)} | ${c.end.toFixed(2)} | ${mmss(c.start)} → ${mmss(c.end)} | ${c.text ?? ""} | ${c.depth ?? ""} |`,
    ),
    "",
  ].join("\n");

  await Promise.all([
    fs.writeFile(path.join(dir, "edit.LOCKED.json"), JSON.stringify(doc, null, 2)),
    fs.writeFile(path.join(dir, "TIMINGS.lock.json"), `${JSON.stringify(extract, null, 2)}\n`),
    fs.writeFile(path.join(dir, "TIMINGS.lock.md"), `${md}\n`),
  ]);
}

export async function saveJobEdit(jobId: string, doc: EditDoc): Promise<void> {
  const dir = jobDir(jobId);
  await fs.writeFile(path.join(dir, "edit.json"), JSON.stringify(doc));
  // Best-effort lock snapshot for surgical agent edits — never block save.
  await writeTimingsLock(jobId, doc).catch(() => undefined);
  const label =
    doc.hookTitle?.trim() ||
    doc.callouts?.find((c) => c.text.trim())?.text.trim() ||
    undefined;
  await markJobKept(jobId, label).catch(() => undefined);
}
