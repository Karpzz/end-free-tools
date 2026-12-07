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

const tiles: TileData[] = [
  {
    row: 0,
    col: 1,
    logo: {
      src: "https://storage.efferd.com/logo/vercel.svg",
      alt: "Vercel Logo",
    },
  },
  {
    row: 0,
    col: 3,
    logo: {
      src: "https://storage.efferd.com/logo/openai.svg",
      alt: "OpenAI Logo",
    },
  },
  { row: 1, col: 0 },
  {
    row: 1,
    col: 2,
    logo: {
      src: "https://storage.efferd.com/logo/cursor.svg",
      alt: "Cursor Logo",
    },
  },
  {
    row: 1,
    col: 4,
    logo: {
      src: "https://storage.efferd.com/logo/v0.svg",
      alt: "V0 Logo",
    },
  },
  {
    row: 2,
    col: 1,
    logo: {
      src: "https://storage.efferd.com/logo/planetscale.svg",
      alt: "Planetscale Logo",
    },
  },
  { row: 2, col: 3 },
  { row: 3, col: 0 },
  {
    row: 3,
    col: 2,
    logo: {
      src: "https://storage.efferd.com/logo/base-ui.svg",
      alt: "Base UI Logo",
    },
  },
  {
    row: 3,
    col: 4,
    logo: {
      src: "https://storage.efferd.com/logo/copilot.svg",
      alt: "Copilot Logo",
    },
  },
  {
    row: 4,
    col: 1,
    logo: {
      src: "https://storage.efferd.com/logo/github.svg",
      alt: "GitHub Logo",
    },
  },
  {
    row: 4,
    col: 3,
    logo: {
      src: "https://storage.efferd.com/logo/dub.svg",
      alt: "Dub Logo",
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
        // eslint-disable-next-line @next/next/no-img-element -- external SVG logos
        <img
          alt={logo.alt}
          className={cn(
            "pointer-events-none size-8 select-none object-contain p-1 dark:invert",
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
            Connect with your favorite tools
          </h2>
          <p className="text-sm text-muted-foreground md:text-base">
            Connect your favorite tools with our growing library of integrations.
          </p>
          <Button size="sm" className="rounded-full font-normal">
            Explore integrations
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
