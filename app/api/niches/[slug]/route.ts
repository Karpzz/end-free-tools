import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";

const NICHE_DIR = path.resolve(process.cwd(), "data", "niches");
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  if (!SLUG_RE.test(slug)) {
    return NextResponse.json({ error: "Invalid slug" }, { status: 400 });
  }
  const fp = path.join(NICHE_DIR, `${slug}.json`);
  const resolved = path.resolve(fp);
  if (!resolved.startsWith(`${NICHE_DIR}${path.sep}`)) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }
  if (!fs.existsSync(resolved)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  try {
    const raw = fs.readFileSync(resolved, "utf8");
    const json: unknown = JSON.parse(raw);
    return NextResponse.json(json);
  } catch {
    return NextResponse.json({ error: "Invalid niche file" }, { status: 500 });
  }
}
