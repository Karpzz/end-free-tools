import { spawn } from "child_process";
import { createReadStream } from "fs";
import fs from "fs/promises";
import path from "path";
import { Readable } from "stream";

import { NextResponse } from "next/server";

import {
  clipGenJobDir,
  clipGenJobExists,
  isValidClipGenJobId,
  readClipGenMeta,
} from "@/lib/clip-gen-jobs";

export const maxDuration = 120;

function safeZipName(title: string, scriptId: string, index: number): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const stem = base || scriptId.slice(0, 12);
  return `${String(index + 1).padStart(2, "0")}-${stem}.mp4`;
}

/** GET ?jobId= → zip of all ready clip MP4s */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const jobId = url.searchParams.get("jobId");
  if (!isValidClipGenJobId(jobId) || !(await clipGenJobExists(jobId!))) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }

  const meta = await readClipGenMeta(jobId!);
  if (!meta) {
    return NextResponse.json({ error: "Job meta missing." }, { status: 404 });
  }

  const ready = meta.videos.filter((v) => v.status === "ready");
  if (!ready.length) {
    return NextResponse.json({ error: "No ready clips yet." }, { status: 404 });
  }

  const dir = clipGenJobDir(jobId!);
  const outDir = path.join(dir, "out");
  const stageDir = path.join(dir, "zip-stage");
  const zipPath = path.join(dir, "clips.zip");

  await fs.rm(stageDir, { recursive: true, force: true });
  await fs.mkdir(stageDir, { recursive: true });
  await fs.rm(zipPath, { force: true });

  const staged: string[] = [];
  for (let i = 0; i < ready.length; i++) {
    const v = ready[i]!;
    const srcName = v.outFile || `${v.scriptId}.mp4`;
    const src = path.join(outDir, srcName);
    const exists = await fs.stat(src).catch(() => null);
    if (!exists) continue;
    const destName = safeZipName(v.title || v.scriptId, v.scriptId, i);
    const dest = path.join(stageDir, destName);
    try {
      await fs.link(src, dest);
    } catch {
      await fs.copyFile(src, dest);
    }
    staged.push(destName);
  }

  if (!staged.length) {
    await fs.rm(stageDir, { recursive: true, force: true });
    return NextResponse.json({ error: "No clip files on disk." }, { status: 404 });
  }

  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        "zip",
        ["-q", "-j", zipPath, ...staged.map((name) => path.join(stageDir, name))],
        { cwd: dir },
      );
      let err = "";
      child.stderr.on("data", (chunk: Buffer) => {
        err += chunk.toString();
      });
      child.on("error", reject);
      child.on("close", (code) => {
        if (code === 0) resolve();
        else reject(new Error(err.trim() || `zip exited ${code}`));
      });
    });
  } catch (e) {
    await fs.rm(stageDir, { recursive: true, force: true }).catch(() => undefined);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Zip failed." },
      { status: 500 },
    );
  } finally {
    await fs.rm(stageDir, { recursive: true, force: true }).catch(() => undefined);
  }

  const stat = await fs.stat(zipPath).catch(() => null);
  if (!stat) {
    return NextResponse.json({ error: "Zip missing after build." }, { status: 500 });
  }

  const stream = createReadStream(zipPath);
  const filename = `clip-batch-${jobId!.slice(0, 8)}.zip`;
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Length": String(stat.size),
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
