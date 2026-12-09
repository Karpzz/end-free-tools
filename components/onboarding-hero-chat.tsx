"use client";

import { ArrowUp, ChevronDown, Paperclip, Sparkle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { BRIEF_IDEA_STORAGE_KEY } from "@/lib/brief-types";
import { cn } from "@/lib/utils";

const PROMPT_PHRASES = [
  "Describe your project idea",
  "Describe your offer or funnel",
  "Describe the business you're building",
  "Describe the page you need",
] as const;

/** Types out rotating prompt phrases with a blinking caret. */
function useTypedPrompt(phrases: readonly string[] = PROMPT_PHRASES) {
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [charIndex, setCharIndex] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      setCharIndex(phrases[0]?.length ?? 0);
      setDeleting(false);
      return;
    }

    const phrase = phrases[phraseIndex] ?? "";
    const atEnd = charIndex >= phrase.length;
    const atStart = charIndex <= 0;

    let delay = deleting ? 28 : 42;
    if (!deleting && atEnd) delay = 1600;
    if (deleting && atStart) delay = 320;

    const t = window.setTimeout(() => {
      if (!deleting && atEnd) {
        setDeleting(true);
        return;
      }
      if (deleting && atStart) {
        setDeleting(false);
        setPhraseIndex((i) => (i + 1) % phrases.length);
        return;
      }
      setCharIndex((i) => i + (deleting ? -1 : 1));
    }, delay);

    return () => window.clearTimeout(t);
  }, [charIndex, deleting, phraseIndex, phrases, reducedMotion]);

  const text = (phrases[phraseIndex] ?? "").slice(0, charIndex);
  return { text, showCaret: !reducedMotion };
}

export function OnboardingHeroChat() {
  const router = useRouter();
  const [idea, setIdea] = useState("");
  const [citation, setCitation] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const prompt = useTypedPrompt();

  const canSend = idea.trim().length > 2;

  const handleSend = () => {
    if (!canSend) return;
    try {
      sessionStorage.setItem(BRIEF_IDEA_STORAGE_KEY, idea.trim());
    } catch {
      /* ignore private mode */
    }
    const go = () => router.push("/brief");
    if (
      typeof document !== "undefined" &&
      typeof document.startViewTransition === "function"
    ) {
      document.startViewTransition(go);
    } else {
      go();
    }
  };

  return (
    <div
      className={cn(
        "fade-in slide-in-from-bottom-10 mx-auto w-full max-w-2xl animate-in fill-mode-backwards delay-300 duration-500 ease-out",
      )}
    >
      <div className="rounded-xl border border-border bg-card shadow">
        <div className="flex gap-3 px-4 pt-4 pb-2 md:gap-3.5 md:px-5 md:pt-5">
          <Sparkle
            className="size-[18px] shrink-0 text-foreground md:size-5"
            strokeWidth={0}
            fill="currentColor"
            aria-hidden
          />
          <div className="min-w-0 flex-1">
            <div className="relative min-h-[104px] md:min-h-[120px]">
              {idea.trim() === "" && (
                <p
                  className="pointer-events-none absolute inset-x-0 top-0 text-[15px] leading-relaxed text-muted-foreground md:text-base"
                  aria-hidden
                >
                  {prompt.text}
                  {prompt.showCaret ? (
                    <span className="ml-0.5 inline-block h-[1.05em] w-[2px] translate-y-[0.12em] animate-prompt-caret bg-muted-foreground/80 align-baseline" />
                  ) : null}
                </p>
              )}
              <textarea
                className="min-h-[104px] w-full resize-none bg-transparent text-[15px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground md:min-h-[120px] md:text-base"
                placeholder=""
                rows={4}
                aria-label="Describe your project idea"
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey))
                    handleSend();
                }}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-border px-3 py-3 md:px-4">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              className="sr-only"
              multiple
              tabIndex={-1}
              onChange={() => {
                /* wire uploads later */
              }}
            />
            <button
              type="button"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-[13px] text-foreground shadow-sm transition-colors hover:bg-muted/60"
              onClick={() => fileRef.current?.click()}
            >
              <Paperclip
                className="size-3.5 text-muted-foreground"
                strokeWidth={2.5}
              />
              Attach
            </button>
            <button
              type="button"
              className="inline-flex h-9 items-center gap-1 rounded-full border border-border bg-card px-3 pr-2 text-[13px] text-foreground shadow-sm transition-colors hover:bg-muted/60"
            >
              Writing Styles
              <ChevronDown
                className="size-3.5 text-muted-foreground"
                strokeWidth={2.5}
              />
            </button>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-3 md:gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={citation}
                aria-label="Citation"
                onClick={() => setCitation((c) => !c)}
                className={cn(
                  "relative inline-flex h-[22px] w-[38px] shrink-0 rounded-full border border-border/60 transition-colors focus-visible:ring-2 focus-visible:ring-foreground/25 focus-visible:outline-none",
                  citation ? "bg-primary" : "bg-muted",
                )}
              >
                <span
                  className={cn(
                    "pointer-events-none absolute top-0.5 left-0.5 size-[18px] rounded-full bg-background shadow-sm ring-1 ring-black/5 transition-transform duration-200 ease-out dark:ring-white/10",
                    citation && "translate-x-4",
                  )}
                />
              </button>
              <span className="text-[13px] text-muted-foreground">Citation</span>
            </div>

            <button
              type="button"
              disabled={!canSend}
              onClick={handleSend}
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35",
              )}
              aria-label="Continue to clarifying questions"
            >
              <ArrowUp className="size-4" strokeWidth={2.5} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
