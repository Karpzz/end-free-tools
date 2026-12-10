export const NICHE_SCRIPTS_RESULT_KEY = "end.niche-scripts.result";
export const NICHE_SCRIPTS_DRAFT_KEY = "end.niche-scripts.draft";

export type NicheScriptJob =
  | "reach"
  | "trust"
  | "proof"
  | "desire"
  | "offer";

export type NicheScriptSurface = "reel" | "tiktok" | "short";

export type NicheScriptsInput = {
  nicheSlug?: string;
  niche: string;
  businessName: string;
  location: string;
  /** What the business does in plain language. */
  businessDescription?: string;
  audience?: string;
  customerProblem?: string;
  uniqueAdvantage?: string;
  /** Highlighted / primary services, comma or newline separated. */
  services?: string;
  offer?: string;
  cta?: string;
  brandVoice?: string;
  contentGoal?: string;
  website?: string;
  instagram?: string;
  /** Proof notes, reviews, numbers the creator is allowed to say. */
  proofNotes?: string;
  /** Target script count, clamped 6-10. */
  scriptCount?: number;
};

export type NicheScriptsDraft = {
  form: NicheScriptsInput;
  step: "niche" | "brief";
  /** True while a generate request was in flight (survives refresh). */
  generating?: boolean;
};

export function saveNicheScriptsDraft(draft: NicheScriptsDraft): void {
  try {
    sessionStorage.setItem(NICHE_SCRIPTS_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    /* quota / private mode */
  }
}

export function loadNicheScriptsDraft(): NicheScriptsDraft | null {
  try {
    const raw = sessionStorage.getItem(NICHE_SCRIPTS_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as NicheScriptsDraft;
    if (!parsed?.form || typeof parsed.form !== "object") return null;
    if (parsed.step !== "niche" && parsed.step !== "brief") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearNicheScriptsDraft(): void {
  try {
    sessionStorage.removeItem(NICHE_SCRIPTS_DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

function surfaceLabelForExport(s: NicheScriptItem["surface"]) {
  if (s === "tiktok") return "TikTok";
  if (s === "short") return "YT Short";
  return "Reel";
}

/** Plain-text pack for download. */
export function formatNicheScriptsDownload(result: NicheScriptsResult): string {
  const lines: string[] = [
    "Niche Scripts",
    result.nicheLabel,
    result.nicheSlug,
    "",
    result.positioning,
    "",
  ];

  if (result.hooks.length) {
    lines.push("HOOK BANK", "");
    result.hooks.forEach((hook, i) => {
      lines.push(`${String(i + 1).padStart(2, "0")}. ${hook}`);
    });
    lines.push("");
  }

  lines.push(`SCRIPTS · ${result.scripts.length}`, "");
  result.scripts.forEach((script, i) => {
    lines.push(
      `${String(i + 1).padStart(2, "0")}. ${script.title}`,
      `Job: ${script.job} · ${surfaceLabelForExport(script.surface)}`,
      `Hook: ${script.hook}`,
      "",
      script.body,
      "",
      `CTA: ${script.cta}`,
      `Cover: ${script.coverText}`,
      `Film: ${script.filmingNotes}`,
      "",
      "---",
      "",
    );
  });

  if (result.nextActions.length) {
    lines.push("THIS WEEK", "");
    result.nextActions.forEach((action, i) => {
      lines.push(`${String(i + 1).padStart(2, "0")}. ${action}`);
    });
    lines.push("");
  }

  return lines.join("\n").trimEnd() + "\n";
}

export function downloadNicheScriptsPack(result: NicheScriptsResult): void {
  const slug =
    result.nicheSlug?.trim() ||
    result.nicheLabel
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") ||
    "pack";
  const blob = new Blob([formatNicheScriptsDownload(result)], {
    type: "text/plain;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Niche-Scripts-${slug}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

const OPTIONAL_STRING_KEYS = [
  "nicheSlug",
  "businessDescription",
  "audience",
  "customerProblem",
  "uniqueAdvantage",
  "services",
  "offer",
  "cta",
  "brandVoice",
  "contentGoal",
  "website",
  "instagram",
  "proofNotes",
] as const;

/** Fields the brief step must fill before Generate. */
export function nicheScriptsBriefReady(input: NicheScriptsInput): {
  ok: boolean;
  missing: string[];
} {
  const missing: string[] = [];
  if (!input.nicheSlug?.trim() && !input.niche.trim()) missing.push("niche");
  if (!input.businessName.trim()) missing.push("business name");
  if (!input.location.trim()) missing.push("location");
  if (!input.audience?.trim()) missing.push("audience");
  if (!input.customerProblem?.trim()) missing.push("customer problem");
  if (!input.offer?.trim() && !input.services?.trim()) {
    missing.push("offer or services");
  }
  if (!input.cta?.trim() && !input.contentGoal?.trim()) {
    missing.push("CTA or content goal");
  }
  return { ok: missing.length === 0, missing };
}

export type NicheScriptItem = {
  id: string;
  title: string;
  job: NicheScriptJob;
  surface: NicheScriptSurface;
  hook: string;
  body: string;
  cta: string;
  filmingNotes: string;
  coverText: string;
};

export type NicheScriptsResult = {
  nicheLabel: string;
  nicheSlug: string;
  positioning: string;
  hooks: string[];
  scripts: NicheScriptItem[];
  nextActions: string[];
  generatedAt: string;
  input: NicheScriptsInput;
};

export function clampScriptCount(n: unknown): number {
  const v = typeof n === "number" ? n : Number(n);
  if (!Number.isFinite(v)) return 8;
  return Math.min(10, Math.max(6, Math.round(v)));
}

export function isNicheScriptsInput(body: unknown): body is NicheScriptsInput {
  if (!body || typeof body !== "object") return false;
  const o = body as Record<string, unknown>;
  const niche = typeof o.niche === "string" ? o.niche.trim() : "";
  const nicheSlug =
    typeof o.nicheSlug === "string" ? o.nicheSlug.trim() : "";
  if (!niche && !nicheSlug) return false;
  if (typeof o.businessName !== "string" || !o.businessName.trim()) return false;
  if (typeof o.location !== "string" || !o.location.trim()) return false;
  for (const key of OPTIONAL_STRING_KEYS) {
    if (o[key] != null && typeof o[key] !== "string") return false;
  }
  if (o.scriptCount != null && !Number.isFinite(Number(o.scriptCount))) {
    return false;
  }
  return true;
}

export const NICHE_SCRIPTS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "nicheLabel",
    "nicheSlug",
    "positioning",
    "hooks",
    "scripts",
    "nextActions",
  ],
  properties: {
    nicheLabel: { type: "string" },
    nicheSlug: { type: "string" },
    positioning: { type: "string" },
    hooks: {
      type: "array",
      items: { type: "string" },
    },
    scripts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "id",
          "title",
          "job",
          "surface",
          "hook",
          "body",
          "cta",
          "filmingNotes",
          "coverText",
        ],
        properties: {
          id: { type: "string" },
          title: { type: "string" },
          job: {
            type: "string",
            enum: ["reach", "trust", "proof", "desire", "offer"],
          },
          surface: {
            type: "string",
            enum: ["reel", "tiktok", "short"],
          },
          hook: { type: "string" },
          body: { type: "string" },
          cta: { type: "string" },
          filmingNotes: { type: "string" },
          coverText: { type: "string" },
        },
      },
    },
    nextActions: {
      type: "array",
      items: { type: "string" },
    },
  },
} as const;

export function normalizeNicheScriptsResult(
  raw: unknown,
  input: NicheScriptsInput,
  fallbackSlug: string,
  fallbackLabel: string,
): NicheScriptsResult {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  const scriptsRaw = Array.isArray(o.scripts) ? o.scripts : [];
  const scripts: NicheScriptItem[] = scriptsRaw
    .map((item, i) => {
      if (!item || typeof item !== "object") return null;
      const s = item as Record<string, unknown>;
      const job = String(s.job ?? "reach");
      const surface = String(s.surface ?? "reel");
      return {
        id: String(s.id ?? `ns-${i + 1}`),
        title: String(s.title ?? `Script ${i + 1}`).trim(),
        job: (["reach", "trust", "proof", "desire", "offer"].includes(job)
          ? job
          : "reach") as NicheScriptJob,
        surface: (["reel", "tiktok", "short"].includes(surface)
          ? surface
          : "reel") as NicheScriptSurface,
        hook: String(s.hook ?? "").trim(),
        body: String(s.body ?? "").trim(),
        cta: String(s.cta ?? "").trim(),
        filmingNotes: String(s.filmingNotes ?? "").trim(),
        coverText: String(s.coverText ?? "").trim(),
      };
    })
    .filter((s): s is NicheScriptItem => Boolean(s?.hook && s?.body));

  const hooks = (Array.isArray(o.hooks) ? o.hooks : [])
    .map((h) => String(h ?? "").trim())
    .filter(Boolean);
  const nextActions = (Array.isArray(o.nextActions) ? o.nextActions : [])
    .map((a) => String(a ?? "").trim())
    .filter(Boolean);

  return {
    nicheLabel: String(o.nicheLabel ?? fallbackLabel).trim() || fallbackLabel,
    nicheSlug: String(o.nicheSlug ?? fallbackSlug).trim() || fallbackSlug,
    positioning:
      String(o.positioning ?? "").trim() ||
      `Short-form content pack for ${fallbackLabel}.`,
    hooks,
    scripts,
    nextActions,
    generatedAt: new Date().toISOString(),
    input,
  };
}
