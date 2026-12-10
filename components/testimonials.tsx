import { Quote } from "lucide-react";
import type { IconType } from "react-icons";
import { FaLinkedin } from "react-icons/fa";
import { SiInstagram, SiTelegram, SiX } from "react-icons/si";

import { cn } from "@/lib/utils";

type SourceId = "telegram" | "instagram" | "x.com" | "linkedin";

type Testimonial = {
  quote: string;
  name: string;
  role: string;
  source: SourceId;
};

const SOURCE_META: Record<
  SourceId,
  { label: string; Icon: IconType }
> = {
  telegram: { label: "telegram", Icon: SiTelegram },
  instagram: { label: "instagram", Icon: SiInstagram },
  "x.com": { label: "x.com", Icon: SiX },
  linkedin: { label: "linkedin", Icon: FaLinkedin },
};

const testimonials: Testimonial[] = [
  {
    quote:
      "Competitor Research replaced a weekend of stalking accounts. I had gaps, angles, and a PDF before Monday standup.",
    name: "Jordan Hale",
    role: "Agency operator",
    source: "telegram",
  },
  {
    quote:
      "Viral Scripts finally gave me hooks I can film the same day. No more staring at a blank Notes app.",
    name: "Maya Chen",
    role: "Personal brand",
    source: "instagram",
  },
  {
    quote:
      "Editing Workflow is the first free cut tool that does not feel like CapCut homework. Upload, style, ship.",
    name: "Chris Okonkwo",
    role: "Content lead",
    source: "x.com",
  },
  {
    quote:
      "We run Ads Research before every creative sprint. Hooks and patterns land faster than guessing from the Ad Library.",
    name: "Elena Voss",
    role: "Growth, Astryx",
    source: "linkedin",
  },
  {
    quote:
      "END Free Tools is the stack I send clients when they ask how I research niches. Clean, fast, no login wall.",
    name: "Sam Rivera",
    role: "Freelance strategist",
    source: "x.com",
  },
  {
    quote:
      "Office hours in Telegram beat another course. Ask a question, get a system - not a 40-minute pitch.",
    name: "Noah Park",
    role: "OF agency builder",
    source: "telegram",
  },
];

function SourceBadge({ source }: { source: SourceId }) {
  const { label, Icon } = SOURCE_META[source];
  return (
    <span className="inline-flex items-center gap-1.5 text-xs tracking-wide">
      <Icon className="size-3" aria-hidden />
      {label}
    </span>
  );
}

function TestimonialCard({ item }: { item: Testimonial }) {
  return (
    <article
      className={cn(
        "group flex w-[min(85vw,22rem)] shrink-0 flex-col justify-between gap-8 border-r border-border bg-background p-6 transition-colors md:w-96 md:p-8",
        "hover:bg-muted/50",
      )}
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3 text-muted-foreground">
          <Quote className="size-4" strokeWidth={1.75} aria-hidden />
          <SourceBadge source={item.source} />
        </div>
        <p className="text-sm leading-relaxed text-foreground md:text-[15px]">
          {item.quote}
        </p>
      </div>

      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-xs font-medium text-muted-foreground"
        >
          {item.name
            .split(" ")
            .map((p) => p[0])
            .slice(0, 2)
            .join("")}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">
            {item.name}
          </p>
          <p className="truncate text-xs text-muted-foreground">{item.role}</p>
        </div>
      </div>
    </article>
  );
}

function MarqueeRow({
  items,
  reverse,
}: {
  items: Testimonial[];
  reverse?: boolean;
}) {
  const loop = [...items, ...items];

  return (
    <div className="overflow-hidden border-b border-border">
      <div
        className={cn(
          "flex w-max hover:[animation-play-state:paused]",
          reverse
            ? "animate-testimonials-marquee-reverse"
            : "animate-testimonials-marquee",
        )}
      >
        {loop.map((item, i) => (
          <TestimonialCard key={`${item.name}-${i}`} item={item} />
        ))}
      </div>
    </div>
  );
}

/** Remake of Efferd testimonials-7 - infinite strip with full-width dividers. */
export function Testimonials() {
  const rowA = testimonials.slice(0, 3);
  const rowB = testimonials.slice(3);

  return (
    <section className="relative border-t border-border/80 bg-background py-14 md:py-20">
      <div className="mx-auto max-w-5xl px-4 md:px-6">
        <div className="max-w-xl space-y-2 pb-8 md:pb-10">
          <h2 className="text-3xl tracking-tight text-foreground md:text-4xl">
            What operators say
          </h2>
          <p className="text-sm text-muted-foreground md:text-base">
            Feedback from people running research, scripts, and edits with END
            Free Tools.
          </p>
        </div>
      </div>

      <div className="border-y border-border">
        <MarqueeRow items={rowA} />
        <MarqueeRow items={rowB} reverse />
      </div>
    </section>
  );
}
