import { LogoCloud } from "@/components/logo-cloud";

/** Brand strip — full-height side rails + continuous horizontal/vertical grid lines. */
export function LogosSection() {
  return (
    <section className="relative bg-background pt-10 pb-16">
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-0 h-px w-screen -translate-x-1/2 bg-border"
      />

      <div className="mx-auto max-w-5xl border-x border-border">
        <div className="grid grid-cols-2 md:grid-cols-4">
          <div className="col-span-2 flex items-center justify-center border-b border-border px-6 py-10 md:col-span-4 md:py-14">
            <h2 className="text-center font-light text-lg tracking-tight text-muted-foreground md:text-xl">
              Trusted by{" "}
              <span className="text-foreground">teams we ship with</span>
            </h2>
          </div>

          <LogoCloud />
        </div>
      </div>
    </section>
  );
}
