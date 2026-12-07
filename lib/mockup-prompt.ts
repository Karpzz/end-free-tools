import type { BriefFormState } from "@/lib/brief-types";
import { briefFormToMockupContext } from "@/lib/brief-to-mockup-context";
import type { HeroStyleVariant } from "@/lib/mockup-hero-variants";
import type { SectionScene } from "@/lib/mockup-section-scenes";
import { SUPREME_DESIGN_SYSTEM_MD } from "@/lib/supreme-design-system";

function sharedHead(brief: BriefFormState): string[] {
  return [
    "Generate a single high-fidelity website UI mockup image (not a photograph of a physical screen in a room unless the brief asks for mobile frame).",
    "Follow the design system and client brief exactly. No watermarks. No logos of unrelated brands.",
    "",
    "## Design system",
    SUPREME_DESIGN_SYSTEM_MD,
    "",
    "## Client brief",
    briefFormToMockupContext(brief),
  ];
}

export function buildHeroVariantPrompt(
  brief: BriefFormState,
  variant: HeroStyleVariant,
): string {
  return [
    ...sharedHead(brief),
    "",
    "## This mockup frame",
    `Hero style direction: ${variant.title}`,
    variant.instruction,
  ].join("\n");
}

export function buildSectionMockupPrompt(
  brief: BriefFormState,
  section: SectionScene,
  chosenHero: HeroStyleVariant,
): string {
  return [
    ...sharedHead(brief),
    "",
    "## Chosen hero direction (keep visual continuity)",
    `The user selected hero style: "${chosenHero.title}".`,
    chosenHero.styleLock,
    "",
    "## This mockup frame",
    `Section: ${section.title}`,
    section.instruction,
  ].join("\n");
}
