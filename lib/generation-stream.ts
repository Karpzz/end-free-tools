/** Shared SSE progress protocol for free-tool generations. */

export type GenerationProgress = {
  /** 0–100. Only advances when real work finishes - never interpolated. */
  percent: number;
  label: string;
  stepIndex: number;
  completedCount: number;
};

export type GenerationStreamHandlers<TResult> = {
  onProgress?: (progress: GenerationProgress) => void;
  onResult?: (payload: { result: TResult; meta?: unknown }) => void;
  onError?: (message: string) => void;
};

export function sseResponse(
  run: (emit: {
    progress: (p: GenerationProgress) => void;
    result: (payload: { result: unknown; meta?: unknown }) => void;
    error: (message: string) => void;
  }) => Promise<void>,
): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
        );
      };

      try {
        await run({
          progress: (p) => send("progress", p),
          result: (payload) => send("result", payload),
          error: (message) => send("error", { error: message }),
        });
      } catch (e) {
        const message = e instanceof Error ? e.message : "Generation failed.";
        try {
          send("error", { error: message });
        } catch {
          /* closed */
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

/**
 * Consume a generation SSE body. Resolves with the result payload or throws.
 */
export async function consumeGenerationStream<TResult>(
  res: Response,
  handlers?: GenerationStreamHandlers<TResult>,
): Promise<{ result: TResult; meta?: unknown }> {
  if (!res.body) {
    throw new Error("No response stream from server.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let settled: { result: TResult; meta?: unknown } | null = null;
  let streamError: string | null = null;

  const flushEvents = (chunk: string) => {
    buffer += chunk;
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";

    for (const part of parts) {
      const lines = part.split("\n");
      let event = "message";
      const dataLines: string[] = [];
      for (const line of lines) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      }
      if (!dataLines.length) continue;
      let data: unknown;
      try {
        data = JSON.parse(dataLines.join("\n"));
      } catch {
        continue;
      }

      if (event === "progress") {
        handlers?.onProgress?.(data as GenerationProgress);
      } else if (event === "result") {
        const payload = data as { result: TResult; meta?: unknown };
        settled = payload;
        handlers?.onResult?.(payload);
      } else if (event === "error") {
        const message =
          typeof data === "object" &&
          data &&
          "error" in data &&
          typeof (data as { error: unknown }).error === "string"
            ? (data as { error: string }).error
            : "Generation failed.";
        streamError = message;
        handlers?.onError?.(message);
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    flushEvents(decoder.decode(value, { stream: true }));
  }
  flushEvents(decoder.decode());

  if (streamError) throw new Error(streamError);
  if (!settled) {
    throw new Error(
      res.ok
        ? "Stream ended without a result."
        : `Request failed (${res.status}).`,
    );
  }
  return settled;
}

/** Map a 0–100 milestone percent onto a checklist of N steps. */
export function progressToStepState(
  percent: number,
  stepCount: number,
): { stepIndex: number; completedCount: number } {
  const n = Math.max(stepCount, 1);
  if (percent >= 100) return { stepIndex: n - 1, completedCount: n };
  const completedCount = Math.min(
    n - 1,
    Math.floor((Math.min(Math.max(percent, 0), 99) / 100) * n),
  );
  const stepIndex = Math.min(n - 1, completedCount);
  return { stepIndex, completedCount };
}
