import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { SiTelegram } from "react-icons/si";

import { cn } from "@/lib/utils";

const TELEGRAM_COMMUNITY_URL = "https://t.me/+lmWe8XgzmzU2NGY0";

type EventCardProps = {
  className?: string;
  muted?: boolean;
};

function EventCard({ className, muted }: EventCardProps) {
  return (
    <div
      className={cn(
        "w-[min(100%,22rem)] overflow-hidden rounded-2xl border border-border bg-card p-4 text-left shadow-lg shadow-black/5 dark:shadow-none",
        muted && "select-none",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Image
            src="/icon-512.png?v=mi-1"
            alt=""
            width={22}
            height={22}
            className="size-5 rounded-full object-cover"
            unoptimized
          />
          <span className="text-xs text-muted-foreground">By Mr Illiquid</span>
        </div>
        <span className="text-xs text-muted-foreground">Live in Telegram</span>
      </div>

      <h3 className="mt-4 text-base font-medium tracking-tight text-foreground md:text-lg">
        Operator Office Hours Ask Learn and Ship
      </h3>

      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
        on <SiTelegram className="size-3.5" aria-hidden /> Telegram
      </p>

      <div className="mt-5 space-y-2 border-t border-border pt-4">
        <p className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
          About the room
        </p>
        <p
          className={cn(
            "text-sm leading-relaxed text-muted-foreground",
            !muted &&
              "[mask-image:linear-gradient(to_bottom,black_55%,transparent)]",
          )}
        >
          Drop questions on competitor research, viral scripts, editing, and
          agency systems. Operators share what they&apos;re shipping this week -
          no guru fluff, just receipts and next steps.
        </p>
      </div>
    </div>
  );
}

/** Remake of Efferd cta-18 - light surface, grid wash, floating event cards. */
export function CommunityCta() {
  return (
    <section className="relative overflow-hidden border-t border-border/80 bg-background px-4 py-16 md:px-6 md:py-24">
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0 z-0",
          "bg-[linear-gradient(to_right,color-mix(in_oklab,var(--foreground)_12%,transparent)_1px,transparent_1px),linear-gradient(to_bottom,color-mix(in_oklab,var(--foreground)_12%,transparent)_1px,transparent_1px)]",
          "[background-size:40px_40px]",
          "[mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_75%)]",
        )}
      />

      <div className="relative z-10 mx-auto max-w-5xl pb-40 text-center md:pb-48">
        <div className="relative z-20 mx-auto max-w-lg space-y-5">
          <h2 className="text-3xl tracking-tight text-foreground md:text-5xl">
            Ask Me Anything
          </h2>
          <p className="mx-auto max-w-md text-sm leading-relaxed text-muted-foreground md:text-base">
            Join the END Telegram - operators running research, scripts, and
            edits in public. Bring a question, leave with a system.
          </p>
          <a
            href={TELEGRAM_COMMUNITY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="group relative z-20 inline-flex h-10 items-center gap-2 overflow-hidden rounded-full border border-border bg-card px-5 text-sm text-foreground shadow-sm transition-[border-color,box-shadow,transform] duration-300 hover:border-foreground hover:shadow-md hover:-translate-y-0.5"
          >
            <span
              aria-hidden
              className="absolute inset-0 origin-left scale-x-0 bg-foreground transition-transform duration-300 ease-out group-hover:scale-x-100"
            />
            <span className="relative z-[1] transition-colors duration-300 group-hover:text-background">
              Join the room
            </span>
            <ArrowUpRight
              className="relative z-[1] size-4 transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-background"
              strokeWidth={2}
              aria-hidden
            />
          </a>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-0 flex h-48 items-end justify-center md:h-56">
          <div
            aria-hidden
            className="absolute bottom-2 left-1/2 w-[min(100%,22rem)] -translate-x-[118%] -rotate-[14deg] scale-90 opacity-40 blur-[1px] md:-translate-x-[128%]"
          >
            <EventCard muted />
          </div>
          <div
            aria-hidden
            className="absolute bottom-2 left-1/2 w-[min(100%,22rem)] translate-x-[18%] rotate-[8deg] scale-90 opacity-40 blur-[1px] md:translate-x-[28%]"
          >
            <EventCard muted />
          </div>
          <div className="relative translate-y-4 md:translate-y-6">
            <div className="pointer-events-none">
              <EventCard className="animate-community-float" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
