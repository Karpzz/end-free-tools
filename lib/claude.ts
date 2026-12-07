import Anthropic from "@anthropic-ai/sdk";
import fs from "fs";
import path from "path";

/** Prefer standard name; also accept CLAUDEAPIKEY from MyIlliquid-style envs. */
export function getAnthropicApiKey(): string | null {
  const key =
    process.env.ANTHROPIC_API_KEY?.trim() ||
    process.env.CLAUDEAPIKEY?.trim() ||
    process.env.CLAUDE_API_KEY?.trim() ||
    "";
  return key || null;
}

export function getClaudeModel(): string {
  return (
    process.env.ANTHROPIC_MODEL?.trim() ||
    process.env.CLAUDE_MODEL?.trim() ||
    "claude-opus-5-5"
  );
}

export function createAnthropicClient(): Anthropic {
  const apiKey = getAnthropicApiKey();
  if (!apiKey) {
    throw new Error(
      "Claude API key is not configured. Set ANTHROPIC_API_KEY or CLAUDEAPIKEY in END-FreeTools/.env",
    );
  }
  return new Anthropic({ apiKey });
}

export function loadSkillMarkdown(skillDirName: string): string {
  const fp = path.join(
    process.cwd(),
    "docs",
    "skills",
    skillDirName,
    "SKILL.md",
  );
  try {
    return fs.readFileSync(fp, "utf8");
  } catch {
    return "";
  }
}

type JsonSchema = Record<string, unknown>;

const UNSUPPORTED_SCHEMA_KEYWORDS = new Set([
  "maxItems",
  "uniqueItems",
  "minLength",
  "maxLength",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
  "pattern",
  "minProperties",
  "maxProperties",
]);

const PROPERTY_MAP_KEYS = new Set([
  "properties",
  "$defs",
  "definitions",
  "patternProperties",
]);

/**
 * Anthropic structured outputs reject many JSON Schema keywords that OpenAI
 * accepts (minItems>1, maxItems, minLength, minimum, etc.). Strip / clamp
 * those before send; keep count guidance in the prompt instead.
 *
 * Important: keys inside `properties` / `$defs` are field names, not schema
 * keywords — never strip a property named `pattern`, `minimum`, etc.
 */
export function sanitizeAnthropicJsonSchema(schema: unknown): JsonSchema {
  return sanitizeNode(schema, "schema") as JsonSchema;
}

function sanitizeNode(
  node: unknown,
  context: "schema" | "propertyMap",
): unknown {
  if (Array.isArray(node)) {
    return node.map((item) => sanitizeNode(item, "schema"));
  }
  if (!node || typeof node !== "object") {
    return node;
  }

  const input = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  const notes: string[] = [];

  for (const [key, value] of Object.entries(input)) {
    // Property / def names are opaque — only sanitize their schema values.
    if (context === "propertyMap") {
      out[key] = sanitizeNode(value, "schema");
      continue;
    }

    if (UNSUPPORTED_SCHEMA_KEYWORDS.has(key)) {
      notes.push(`${key}: ${JSON.stringify(value)}`);
      continue;
    }

    if (key === "minItems") {
      if (value === 0 || value === 1) {
        out.minItems = value;
      } else {
        notes.push(`minItems: ${JSON.stringify(value)}`);
        out.minItems = 1;
      }
      continue;
    }

    if (PROPERTY_MAP_KEYS.has(key)) {
      out[key] = sanitizeNode(value, "propertyMap");
      continue;
    }

    out[key] = sanitizeNode(value, "schema");
  }

  if (notes.length) {
    const existing =
      typeof out.description === "string" ? `${out.description} ` : "";
    out.description = `${existing}(${notes.join("; ")})`.trim();
  }

  return out;
}

function isGrammarTooLargeError(err: unknown): boolean {
  const msg =
    err && typeof err === "object" && "message" in err
      ? String((err as { message?: unknown }).message ?? "")
      : err instanceof Error
        ? err.message
        : String(err ?? "");
  return /compiled grammar is too large|Simplify your tool schemas|reduce the number of strict tools/i.test(
    msg,
  );
}

function extractJsonObject(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) return trimmed;
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced?.[1]) return fenced[1].trim();
  const start = trimmed.indexOf("{");
  if (start < 0) return trimmed;
  // Prefer full object if closed; otherwise keep from first '{' (may be truncated).
  const end = trimmed.lastIndexOf("}");
  if (end > start) return trimmed.slice(start, end + 1);
  return trimmed.slice(start);
}

function scanJsonState(s: string): {
  inString: boolean;
  stack: ("{" | "[")[];
} {
  let inString = false;
  let escape = false;
  const stack: ("{" | "[")[] = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (inString) {
      if (escape) {
        escape = false;
        continue;
      }
      if (ch === "\\") {
        escape = true;
        continue;
      }
      if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{") stack.push("{");
    else if (ch === "[") stack.push("[");
    else if (ch === "}" || ch === "]") {
      const open = stack[stack.length - 1];
      if ((ch === "}" && open === "{") || (ch === "]" && open === "[")) {
        stack.pop();
      }
    }
  }
  return { inString, stack };
}

/** Close truncated JSON and strip trailing commas so JSON.parse can succeed. */
export function repairJsonText(raw: string): string {
  let s = extractJsonObject(raw).replace(/^\uFEFF/, "");
  let state = scanJsonState(s);

  // If cut inside a string, drop the unfinished value/key back to a safe boundary.
  if (state.inString) {
    const colon = s.lastIndexOf(":");
    const comma = s.lastIndexOf(",");
    const trimAt = Math.max(colon, comma);
    if (trimAt > 0 && s[trimAt] === ":") {
      let end = trimAt - 1;
      while (end >= 0 && /\s/.test(s[end]!)) end--;
      if (s[end] === '"') {
        end--;
        while (end >= 0) {
          if (s[end] === '"' && s[end - 1] !== "\\") break;
          end--;
        }
        end--;
      }
      while (end >= 0 && /\s/.test(s[end]!)) end--;
      if (s[end] === ",") end--;
      s = s.slice(0, Math.max(end + 1, 1));
    } else if (trimAt > 0 && s[trimAt] === ",") {
      s = s.slice(0, trimAt);
    } else {
      s += '"';
    }
  }

  state = scanJsonState(s);
  if (state.inString) s += '"';
  s = s.replace(/,\s*$/, "");
  state = scanJsonState(s);
  for (let i = state.stack.length - 1; i >= 0; i--) {
    s = s.replace(/,\s*$/, "");
    s += state.stack[i] === "{" ? "}" : "]";
  }
  return s.replace(/,\s*([}\]])/g, "$1");
}

function parseJsonLenient<T>(text: string): T {
  const extracted = extractJsonObject(text);
  try {
    return JSON.parse(extracted) as T;
  } catch {
    const repaired = repairJsonText(extracted);
    return JSON.parse(repaired) as T;
  }
}

/**
 * Ask Claude for strict JSON. Loads skill markdown as system instructions
 * and constrains output with Anthropic structured outputs when a schema is provided.
 * If the schema grammar is too large for Anthropic, retries once without schema.
 * Truncated / broken JSON is repaired, then rewritten once if still invalid.
 */
export type ClaudeImage = {
  label?: string;
  mediaType: "image/jpeg" | "image/png" | "image/webp";
  /** Base64 without a data: prefix. */
  data: string;
};

export async function claudeJsonCompletion<T>(opts: {
  skillMarkdown?: string;
  systemExtra?: string;
  userPrompt: string;
  schema?: JsonSchema;
  /** Skip Anthropic json_schema (use for huge strategy packs). */
  skipSchema?: boolean;
  maxTokens?: number;
  /** Vision input: each image is sent after its label, before the prompt text. */
  images?: ClaudeImage[];
  /** Override the default model for this call. */
  model?: string;
}): Promise<T> {
  const client = createAnthropicClient();
  const model = opts.model?.trim() || getClaudeModel();
  const userContent: Anthropic.MessageParam["content"] = opts.images?.length
    ? [
        ...opts.images.flatMap((img): Anthropic.ContentBlockParam[] => [
          ...(img.label ? [{ type: "text" as const, text: img.label }] : []),
          {
            type: "image" as const,
            source: { type: "base64" as const, media_type: img.mediaType, data: img.data },
          },
        ]),
        { type: "text" as const, text: opts.userPrompt },
      ]
    : opts.userPrompt;

  const systemParts = [
    opts.skillMarkdown?.trim() || null,
    opts.systemExtra?.trim() || null,
    "Return ONLY valid JSON. No markdown fences, no commentary before or after the JSON object.",
    "Keep string values compact. Escape quotes inside strings. Do not truncate arrays mid-item.",
  ].filter(Boolean);

  const system = systemParts.join("\n\n");
  const maxTokens = opts.maxTokens ?? 8192;
  const wantSchema = Boolean(opts.schema) && !opts.skipSchema;

  const create = async (
    messages: Anthropic.MessageParam[],
    withSchema: boolean,
  ) => {
    const createParams: Anthropic.MessageCreateParamsNonStreaming = {
      model,
      max_tokens: maxTokens,
      system,
      messages,
    };
    if (withSchema && opts.schema) {
      createParams.output_config = {
        format: {
          type: "json_schema",
          schema: sanitizeAnthropicJsonSchema(opts.schema),
        },
      };
    }
    return client.messages.create(createParams);
  };

  const textFrom = (message: Anthropic.Message) =>
    message.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();

  const run = async (withSchema: boolean): Promise<T> => {
    let messages: Anthropic.MessageParam[] = [
      { role: "user", content: userContent },
    ];
    let message = await create(messages, withSchema);
    let text = textFrom(message);

    if (!text) {
      throw new Error("Claude returned an empty response.");
    }

    // Continue once if the model hit the output token cap mid-JSON.
    if (message.stop_reason === "max_tokens") {
      console.warn("[claude] response truncated at max_tokens - continuing");
      messages = [
        ...messages,
        { role: "assistant", content: text },
        {
          role: "user",
          content:
            "Continue the JSON exactly where it stopped. Output only the missing continuation so the full document becomes valid JSON. Do not repeat earlier keys.",
        },
      ];
      const cont = await create(messages, false);
      const contText = textFrom(cont);
      if (contText) text = `${text}${contText}`;
    }

    try {
      return parseJsonLenient<T>(text);
    } catch (parseErr) {
      console.warn(
        "[claude] JSON parse failed - requesting compact rewrite",
        parseErr,
      );
      const rewrite = await create(
        [
          { role: "user", content: userContent },
          { role: "assistant", content: text.slice(0, 120_000) },
          {
            role: "user",
            content: [
              "Your previous JSON was invalid or truncated.",
              "Rewrite ONE complete valid JSON object with the same required keys.",
              "Shorten long string fields (hooks/bodies under 400 chars). Prefer fewer array items over broken JSON.",
              "No markdown. No commentary.",
            ].join(" "),
          },
        ],
        false,
      );
      const rewritten = textFrom(rewrite);
      if (!rewritten) throw parseErr;
      return parseJsonLenient<T>(rewritten);
    }
  };

  if (!wantSchema) return run(false);

  try {
    return await run(true);
  } catch (err) {
    if (!isGrammarTooLargeError(err)) throw err;
    console.warn(
      "[claude] structured output grammar too large - retrying without json_schema",
    );
    return run(false);
  }
}
