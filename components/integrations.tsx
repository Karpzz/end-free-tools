import Link from "next/link";

import { Button } from "@/components/ui/button";
import { FullWidthDivider } from "@/components/ui/full-width-divider";
import { cn } from "@/lib/utils";

type LogoType = {
  src: string;
  alt: string;
};

type TileData = {
  row: number;
  col: number;
  logo?: LogoType;
};

/** Stack marks that match the “Claude, Cursor, shipping tools” copy. */
const tiles: TileData[] = [
  {
    row: 0,
    col: 1,
    logo: {
      src: "/stack-icons/claude.svg",
      alt: "Claude",
    },
  },
  {
    row: 0,
    col: 3,
    logo: {
      src: "/stack-icons/openai.svg",
      alt: "OpenAI",
    },
  },
  { row: 1, col: 0 },
  {
    row: 1,
    col: 2,
    logo: {
      src: "/stack-icons/cursor.svg",
      alt: "Cursor",
    },
  },
  {
    row: 1,
    col: 4,
    logo: {
      src: "/stack-icons/github.svg",
      alt: "GitHub",
    },
  },
  {
    row: 2,
    col: 1,
    logo: {
      src: "/stack-icons/vercel.svg",
      alt: "Vercel",
    },
  },
  { row: 2, col: 3 },
  { row: 3, col: 0 },
  {
    row: 3,
    col: 2,
    logo: {
      src: "/stack-icons/instagram.svg",
      alt: "Instagram",
    },
  },
  {
    row: 3,
    col: 4,
    logo: {
      src: "/stack-icons/tiktok.svg",
      alt: "TikTok",
    },
  },
  {
    row: 4,
    col: 1,
    logo: {
      src: "/stack-icons/youtube.svg",
      alt: "YouTube",
    },
  },
  {
    row: 4,
    col: 3,
    logo: {
      src: "/stack-icons/telegram.svg",
      alt: "Telegram",
    },
  },
];

function IntegrationCard({ row, col, logo }: TileData) {
  return (
    <div
      className={cn(
        "absolute flex size-16 items-center justify-center",
        logo ? "bg-secondary/40" : "",
      )}
      style={{
        left: col * 64,
        top: row * 64,
      }}
    >
      {logo && (
        // eslint-disable-next-line @next/next/no-img-element -- local SVG logos
        <img
          alt={logo.alt}
          className={cn(
            "pointer-events-none size-8 select-none object-contain p-1 brightness-0 opacity-70 dark:invert",
          )}
          height={40}
          src={logo.src}
          width={40}
        />
      )}
    </div>
  );
}

export function Integrations() {
  return (
    <div className="relative mx-auto grid max-w-4xl grid-cols-1 gap-12 border-x border-border md:grid-cols-2 md:items-center">
      <FullWidthDivider className="-top-px" />

      <div className="p-4 md:p-6">
        <div className="space-y-4">
          <h2 className="font-light text-3xl tracking-tight text-foreground sm:text-4xl">
            Built into the stack you already use
          </h2>
          <p className="text-sm text-muted-foreground md:text-base">
            Research, scripts, and editing that sit next to Claude, Cursor, and
            your shipping tools - no extra workspace to learn.
          </p>
          <Button
            size="sm"
            className="rounded-full font-normal"
            render={<Link href="/tools" />}
            nativeButton={false}
          >
            Check our tools
          </Button>
        </div>
      </div>

      <div className="grid place-items-end">
        <div className="relative size-80">
          <div
            className={cn(
              "absolute inset-0 size-full",
              "bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)]",
              "[background-size:64px_64px]",
              "[mask-image:radial-gradient(ellipse_at_center,black,transparent)]",
            )}
          />

          {tiles.map((tile) => (
            <IntegrationCard key={`${tile.row}_${tile.col}`} {...tile} />
          ))}
        </div>
      </div>

      <FullWidthDivider className="-bottom-px" />
    </div>
  );
}
