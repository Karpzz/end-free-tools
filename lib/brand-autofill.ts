/** Studio / operator brands pinned at the bottom of niche autofill pickers. */
export const BRAND_AUTOFILL_ITEMS: { slug: string; label: string }[] = [
  { slug: "astryx", label: "Astryx" },
  { slug: "astryx-connor", label: "Astryx Connor" },
  { slug: "mr-illiquid", label: "Mr Illiquid" },
];

export const BRAND_AUTOFILL_SLUGS = new Set(
  BRAND_AUTOFILL_ITEMS.map((b) => b.slug),
);
