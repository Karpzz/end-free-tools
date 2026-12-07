import { randomUUID } from "crypto";
import fs from "fs";
import path from "path";

import type { BriefFormState } from "@/lib/brief-types";

const LEADS_PATH = path.join(process.cwd(), "data", "leads.jsonl");

export interface StoredLead {
  id: string;
  createdAt: string;
  source: "brief-wizard";
  payload: BriefFormState;
  /** True for seeded demo rows (not from real submissions). */
  demo?: boolean;
}

function ensureDataDir(): void {
  const dir = path.dirname(LEADS_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function appendLead(payload: BriefFormState): StoredLead {
  ensureDataDir();
  const row: StoredLead = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    source: "brief-wizard",
    payload,
  };
  fs.appendFileSync(`${LEADS_PATH}`, `${JSON.stringify(row)}\n`, "utf8");
  return row;
}

export function readAllLeads(): StoredLead[] {
  if (!fs.existsSync(LEADS_PATH)) return [];
  const raw = fs.readFileSync(LEADS_PATH, "utf8");
  const lines = raw.split("\n").filter(Boolean);
  const out: StoredLead[] = [];
  for (const line of lines) {
    try {
      out.push(JSON.parse(line) as StoredLead);
    } catch {
      /* skip corrupt line */
    }
  }
  return out.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}
