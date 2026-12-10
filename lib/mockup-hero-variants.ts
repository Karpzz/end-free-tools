/** Five distinct hero directions (above-the-fold only). Supreme: black, white, gold #D4AF37. */
export const HERO_STYLE_VARIANTS = [
  {
    title: "Centered cinematic",
    instruction:
      "Desktop homepage HERO ONLY (above the fold): centered luxury composition. Large serif headline + refined sans subheadline stacked center, single gold CTA button center, thin minimal nav bar black on white. Below headline band: wide cinematic photography strip (premium salon/beauty/service mood). Massive whitespace. Flat UI mockup screenshot.",
    styleLock:
      "Match this hero family: centered symmetry, cinematic image band under copy, generous vertical rhythm, nav minimal.",
  },
  {
    title: "Split editorial",
    instruction:
      "Desktop homepage HERO ONLY: strict 50/50 split. Left half: left-aligned serif headline hierarchy, gold micro-rule accent, sans supporting line + gold outline CTA. Right half: full-height premium photography (no device chrome). Black/white fields only besides gold CTAs. Flat UI mockup.",
    styleLock:
      "Match split-screen hero: half typography column, half full-bleed photo, vertical balance, editorial spacing.",
  },
  {
    title: "Typographic dominant",
    instruction:
      "Desktop homepage HERO ONLY: typography-led asymmetric layout. Oversized serif headline lower-left quadrant, small sans subhead, gold text link or slim CTA. Small cropped premium image corner or thin horizontal slice only-image secondary. Huge white space. Flat UI mockup.",
    styleLock:
      "Match type-forward hero: asymmetric grid, oversized serif, imagery minimal/accent only.",
  },
  {
    title: "Immersive overlay",
    instruction:
      "Desktop homepage HERO ONLY: full-bleed dark cinematic photography background covering hero. White/gold headline + subhead overlaid with subtle bottom gradient scrim for readability. Single bold gold CTA pill. Nav translucent minimal on top. Premium cinematic, not cluttered. Flat UI mockup.",
    styleLock:
      "Match immersive hero: full-bleed imagery, overlaid type + scrim, bold gold CTA, cinematic contrast.",
  },
  {
    title: "Minimal zen",
    instruction:
      "Desktop homepage HERO ONLY: ultra-minimal mostly white field. Small understated nav. One dominant serif line + whisper subhead, gold pill CTA sitting low in frame with vast empty space above (luxury calm). Optional tiny abstract gold line accent. Flat UI mockup.",
    styleLock:
      "Match zen hero: extreme whitespace, restrained type scale, single gold pill CTA, calm luxury.",
  },
] as const;

export type HeroStyleVariant = (typeof HERO_STYLE_VARIANTS)[number];
