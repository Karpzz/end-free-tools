import { LogoCloud } from "@/components/logo-cloud";

/** Brand strip - title stays free of side rails; grid owns its own border. */
export function LogosSection() {
  return (
    <section className="relative bg-background pt-10 pb-16">
      <div
        aria-hidden
        className="pointer-events-none absolute top-0 left-1/2 h-px w-screen -translate-x-1/2 bg-border"
      />

      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-center px-6 pt-10 pb-5 md:pt-12 md:pb-6">
          <h2 className="text-center font-light text-lg tracking-tight text-muted-foreground md:text-xl">
            Trusted by{" "}
            <span className="text-foreground">teams we ship with</span>
          </h2>
        </div>

        <LogoCloud />
      </div>
    </section>
  );
}
