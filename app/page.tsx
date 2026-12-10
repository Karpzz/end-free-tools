import { CommunityCta } from "@/components/community-cta";
import { HeroSection } from "@/components/hero-section";
import { HomeSky } from "@/components/home-sky";
import { LogosSection } from "@/components/logos-section";
import { Testimonials } from "@/components/testimonials";
import { WorkShowcase } from "@/components/work-showcase";

export default function Home() {
  return (
    <div className="relative flex flex-1 flex-col bg-background">
      <HomeSky />

      <div className="relative z-10 flex flex-1 flex-col">
        <HeroSection />
        <div className="mx-auto w-full max-w-5xl px-4 md:px-8">
          <LogosSection />
        </div>
        <section className="border-t border-border/80 bg-background">
          <WorkShowcase />
        </section>
        <Testimonials />
        <CommunityCta />
      </div>
    </div>
  );
}
