import { DecorIcon } from "@/components/decor-icon";
import { cn } from "@/lib/utils";

type Logo = {
  src: string;
  alt: string;
};

/** Efferd logo-cloud-2 grid - alternating cells + corner crosses. */
export function LogoCloud() {
  return (
    <div className="grid grid-cols-2 border border-border md:grid-cols-4">
      <LogoCard
        className="relative border-r border-b border-border bg-secondary dark:bg-secondary/30"
        logo={{
          src: "/partner-logos/nvidia.svg",
          alt: "Nvidia",
        }}
      >
        <DecorIcon className="z-10" position="bottom-right" />
      </LogoCard>

      <LogoCard
        className="border-b border-border md:border-r"
        logo={{
          src: "/partner-logos/supabase.svg",
          alt: "Supabase",
        }}
      />

      <LogoCard
        className="relative border-r border-b border-border md:bg-secondary dark:md:bg-secondary/30"
        logo={{
          src: "/partner-logos/github.svg",
          alt: "GitHub",
        }}
      >
        <DecorIcon className="z-10" position="bottom-right" />
        <DecorIcon className="z-10 hidden md:block" position="bottom-left" />
      </LogoCard>

      <LogoCard
        className="relative border-b border-border bg-secondary md:bg-background dark:bg-secondary/30 md:dark:bg-background"
        logo={{
          src: "/partner-logos/openai.svg",
          alt: "OpenAI",
        }}
      />

      <LogoCard
        className="relative border-r border-b border-border bg-secondary md:border-b-0 md:bg-background dark:bg-secondary/30 md:dark:bg-background"
        logo={{
          src: "/partner-logos/cursor.svg",
          alt: "Cursor",
        }}
      >
        <DecorIcon className="z-10 md:hidden" position="bottom-right" />
      </LogoCard>

      <LogoCard
        className="border-b border-border bg-background md:border-r md:border-b-0 md:bg-secondary dark:md:bg-secondary/30"
        logo={{
          src: "/partner-logos/clerk.svg",
          alt: "Clerk",
        }}
      />

      <LogoCard
        className="border-r border-border"
        logo={{
          src: "/partner-logos/claude.svg",
          alt: "Claude",
        }}
      />

      <LogoCard
        className="bg-secondary dark:bg-secondary/30"
        logo={{
          src: "/partner-logos/vercel.svg",
          alt: "Vercel",
        }}
      />
    </div>
  );
}

type LogoCardProps = React.ComponentProps<"div"> & {
  logo: Logo;
};

function LogoCard({ logo, className, children, ...props }: LogoCardProps) {
  return (
    <div
      className={cn(
        "group flex items-center justify-center bg-background px-4 py-8 transition-colors duration-200 md:p-8",
        "hover:bg-muted/70 dark:hover:bg-white/[0.04]",
        className,
      )}
      {...props}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        alt={logo.alt}
        className="pointer-events-none h-4 max-w-[120px] select-none object-contain opacity-70 grayscale transition duration-200 md:h-5 dark:brightness-0 dark:invert group-hover:scale-[1.04] group-hover:opacity-100 group-hover:grayscale-0 dark:group-hover:brightness-0 dark:group-hover:invert"
        height={24}
        loading="lazy"
        src={logo.src}
        width={120}
      />
      {children}
    </div>
  );
}
