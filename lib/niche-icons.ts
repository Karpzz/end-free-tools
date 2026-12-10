import type { LucideIcon } from "lucide-react";
import {
  Briefcase,
  Building2,
  Car,
  Dumbbell,
  Gem,
  HandHeart,
  Home,
  Landmark,
  PawPrint,
  Plane,
  Scale,
  Scissors,
  Shield,
  Ship,
  Sparkles,
  Stethoscope,
  UtensilsCrossed,
  Watch,
  Waves,
  Wine,
} from "lucide-react";
import type { IconType } from "react-icons";
import { SiOnlyfans } from "react-icons/si";

export type NicheIcon = LucideIcon | IconType;

/** Local / remote marks for brand niches (tinted via CSS mask to match muted icons). */
const NICHE_MARK_URLS: { match: RegExp; url: string }[] = [
  {
    match: /^astryx(?:-connor)?$|\bastryx\b/,
    url: "/brand/astryx-mark.png",
  },
];

/** Optional brand-mark URL for a niche (prefer over Lucide when set). */
export function nicheMarkUrlForLabel(
  label: string,
  slug?: string,
): string | null {
  const t = `${label} ${slug ?? ""}`.toLowerCase().trim();
  for (const row of NICHE_MARK_URLS) {
    if (row.match.test(t) || row.match.test(slug ?? "") || row.match.test(label)) {
      return row.url;
    }
  }
  return null;
}

/** Pick an icon for a niche / vertical label (Lucide or Simple Icons). */
export function nicheIconForLabel(label: string, slug?: string): NicheIcon {
  const t = `${label} ${slug ?? ""}`.toLowerCase();

  if (/\bof\s*creators?\b|onlyfans|\bof[- ]?creator/.test(t)) return SiOnlyfans;

  if (/supercar rental|car rental|dealership|mechanic|detail|ppf|wrapping|tuning|chauffeur|motorbike|motorcycle/.test(t)) {
    return Car;
  }
  if (/jet|helicopter|plane|travel|agency/.test(t)) return Plane;
  if (/yacht|ship|boat/.test(t)) return Ship;
  if (/restaurant|chef|cater|food|cafe|coffee|bakery/.test(t)) {
    return UtensilsCrossed;
  }
  if (/gym|padel|golf|health club|tennis|pilates|crossfit|athletic|fitness/.test(t)) {
    return Dumbbell;
  }
  if (/equestrian|horse/.test(t)) return PawPrint;
  if (/shooting|security/.test(t)) return Shield;
  if (/hair|nail|salon|barber|brow|beauty|transplant/.test(t)) return Scissors;
  if (/watch/.test(t)) return Watch;
  if (/jewell?ery|gem/.test(t)) return Gem;
  if (/law|legal/.test(t)) return Scale;
  if (/account|bookkeep|cpa/.test(t)) return Landmark;
  if (/nightclub|cigar|lounge|bar|wine|club/.test(t) && !/health|padel|golf|tennis|beach|members|equestrian|shooting/.test(t)) {
    return Wine;
  }
  if (/beach|spa|wellness|massage/.test(t)) return Waves;
  if (/vet|pet|dog|animal/.test(t)) return PawPrint;
  if (/real estate|realtor|property|airbnb|mortgage/.test(t)) return Home;
  if (/supplement|perfume/.test(t)) return Sparkles;
  if (
    /dental|chiro|botox|aesthetic|plastic|surgery|longevity|physio|clinic|therapist|iv |med.?spa|doctor/.test(
      t,
    )
  ) {
    return Stethoscope;
  }
  if (/architecture|furniture|interior/.test(t)) return Building2;
  if (/members|concierge|wedding|business setup/.test(t)) return HandHeart;
  if (/coach|consultant|personal brand/.test(t)) return Briefcase;

  return Building2;
}
