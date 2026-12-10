import type { NichePrefillJSON } from "@/lib/niche-prefill-types";
import type {
  BriefFormState,
  ContactMethod,
  FeatureKey,
  MainGoal,
  PageOption,
  PreviewKind,
  ServeArea,
  VisitorAction,
  WebsiteFeel,
} from "@/lib/brief-types";
import { createInitialBriefForm } from "@/lib/brief-types";

function newId(): string {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `s-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function norm(s: string): string {
  return s.trim().toLowerCase();
}

function mapServeArea(raw?: string): ServeArea[] {
  if (!raw) return ["local"];
  const t = norm(raw);
  const out: ServeArea[] = [];
  if (t.includes("local")) out.push("local");
  if (t.includes("national")) out.push("national");
  if (t.includes("international") || t.includes("online")) {
    if (!out.includes("national")) out.push("national");
  }
  return out.length ? out : ["local"];
}

function mapMainGoal(raw?: string): MainGoal | "" {
  if (!raw) return "leads";
  const t = norm(raw);
  if (t.includes("book") || t.includes("appointment") || t.includes("consult"))
    return "appointments";
  if (t.includes("sell") || t.includes("product")) return "sell";
  if (t.includes("showcase") || t.includes("portfolio")) return "showcase";
  if (t.includes("brand")) return "brand";
  if (t.includes("lead") || t.includes("call") || t.includes("service"))
    return "leads";
  return "leads";
}

function mapVisitorAction(raw?: string): VisitorAction | "" {
  if (!raw) return "call";
  const t = norm(raw);
  if (t.includes("book")) return "book";
  if (t.includes("form")) return "form";
  if (t.includes("buy")) return "buy";
  if (t.includes("message") || t.includes("chat")) return "message";
  if (t.includes("call") || t.includes("phone")) return "call";
  return "call";
}

function mapWebsiteFeel(tags?: string[]): WebsiteFeel[] {
  if (!tags?.length) return ["modern", "minimal"];
  const map: Record<string, WebsiteFeel> = {
    luxury: "luxury",
    luxe: "luxury",
    modern: "modern",
    minimal: "minimal",
    clean: "minimal",
    bold: "bold",
    corporate: "corporate",
    professional: "corporate",
    trustworthy: "corporate",
    friendly: "friendly",
    warm: "friendly",
    natural: "minimal",
    premium: "premium",
    elegant: "elegant",
    local: "friendly",
  };
  const out: WebsiteFeel[] = [];
  for (const tag of tags) {
    const k = norm(tag).replace(/\s+/g, " ");
    let hit = map[k];
    if (!hit) {
      const first = k.split(" ")[0] ?? "";
      hit = map[first];
    }
    if (!hit) {
      for (const [word, feel] of Object.entries(map)) {
        if (k.includes(word)) {
          hit = feel;
          break;
        }
      }
    }
    if (hit && !out.includes(hit)) out.push(hit);
  }
  return out.length ? out : ["modern", "minimal"];
}

function mapPageLabel(label: string): PageOption | null {
  const t = norm(label);
  const aliases: [string, PageOption][] = [
    ["home", "home"],
    ["about", "about"],
    ["services", "services"],
    ["service", "services"],
    ["gallery", "gallery"],
    ["work", "gallery"],
    ["testimonials", "testimonials"],
    ["reviews", "testimonials"],
    ["contact", "contact"],
    ["booking", "booking"],
    ["book", "booking"],
    ["pricing", "pricing"],
    ["plans", "pricing"],
    ["faq", "faq"],
    ["programs", "services"],
    ["program", "services"],
    ["team", "about"],
    ["emergency", "services"],
  ];
  for (const [key, opt] of aliases) {
    if (t === key || t.includes(key)) return opt;
  }
  return null;
}

function mapPages(rec?: string[]): PageOption[] {
  if (!rec?.length) {
    return ["home", "services", "about", "testimonials", "contact"];
  }
  const out: PageOption[] = [];
  const seen = new Set<PageOption>();
  for (const label of rec) {
    const m = mapPageLabel(label);
    if (m && !seen.has(m)) {
      seen.add(m);
      out.push(m);
    }
  }
  if (!seen.has("home")) out.unshift("home");
  return out.length ? out : ["home", "services", "about", "contact"];
}

function mapFeatures(lines?: string[]): FeatureKey[] {
  if (!lines?.length) return ["forms", "gallery", "reviews"];
  const out: FeatureKey[] = [];
  const t = lines.map(norm).join(" | ");
  const add = (k: FeatureKey) => {
    if (!out.includes(k)) out.push(k);
  };
  if (t.includes("book")) add("booking");
  if (t.includes("pay") || t.includes("stripe")) add("payments");
  if (t.includes("shop") || t.includes("cart") || t.includes("ecom"))
    add("ecommerce");
  if (t.includes("chat") && t.includes("live")) add("live-chat");
  if (t.includes("whatsapp")) add("whatsapp");
  if (t.includes("form") || t.includes("contact")) add("forms");
  if (t.includes("blog")) add("blog");
  if (t.includes("gallery") || t.includes("portfolio")) add("gallery");
  if (t.includes("review") || t.includes("testimonial")) add("reviews");
  return out.length ? out : ["forms", "reviews"];
}

function mapContactMethods(lines?: string[]): ContactMethod[] {
  if (!lines?.length) return ["phone", "email", "form"];
  const out: ContactMethod[] = [];
  for (const x of lines) {
    const t = norm(x);
    if (t.includes("phone") || t.includes("call")) out.push("phone");
    else if (t.includes("email")) out.push("email");
    else if (t.includes("form")) out.push("form");
    else if (t.includes("whatsapp")) out.push("whatsapp");
    else if (t.includes("address")) out.push("address");
  }
  return out.length ? out : ["phone", "email", "form"];
}

function mapPreviewKind(raw?: string): PreviewKind | "" {
  if (!raw) return "both";
  const t = norm(raw);
  if (t.includes("both")) return "both";
  if (t.includes("mobile")) return "mobile";
  if (t.includes("desktop")) return "desktop";
  return "both";
}

function mapContentPreference(raw?: string): BriefFormState["contentPreference"] {
  if (!raw) return "generate";
  const t = norm(raw);
  if (t.includes("stock")) return "stock";
  if (t.includes("write") || t.includes("all content")) return "write-all";
  return "generate";
}

/** Converts `data/niches/*.json` into wizard `BriefFormState`. */
export function nichePrefillToBriefForm(
  raw: unknown,
  existingIdea?: string,
): BriefFormState {
  const j = (typeof raw === "object" && raw !== null ? raw : {}) as NichePrefillJSON;
  const bi = j.businessInfo ?? {
    businessName: "Your Business",
    industry: "Local services",
    businessDescription: "Professional services for local clients.",
  };
  const wg = j.websiteGoal ?? {};
  const ta = j.targetAudience ?? {};
  const bs = j.brandStyle ?? {};
  const svcs = j.services?.length
    ? j.services
    : [
        { name: "Core service", description: "Primary offering for clients." },
        { name: "Consultation", description: "Discovery and planning session." },
        { name: "Maintenance plan", description: "Ongoing support option." },
        { name: "Add-on", description: "Extra value service." },
      ];

  const services = svcs.map((s) => ({
    id: newId(),
    name: s.name,
    description: s.description ?? "",
    price: s.price ?? "",
  }));

  const highlightName = j.highlightedService?.trim();
  const highlighted = highlightName
    ? services.find((s) => s.name === highlightName)
    : undefined;
  const highlightServiceId = highlighted?.id ?? services[0]!.id;

  const colors = bs.brandColors?.length
    ? `Brand colors: ${bs.brandColors.join(", ")}.`
    : "";
  const extras = [
    wg.secondaryGoal ? `Secondary goal: ${wg.secondaryGoal}` : "",
    wg.ctaText ? `CTA: ${wg.ctaText}` : "",
    j.content?.contentSupport ? `Content: ${j.content.contentSupport}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const ideaLead =
    existingIdea?.trim() ||
    `${bi.businessName} - ${bi.industry}. ${bi.businessDescription}`;

  const pages = mapPages(j.pages?.recommendedPages);
  const siteStructure: BriefFormState["siteStructure"] =
    norm(j.pages?.type ?? "").includes("one") ? "one-page" : "multi-page";

  const mustInclude = j.finalNotes?.mustInclude?.length
    ? j.finalNotes.mustInclude.join("\n")
    : ["Clear CTA", "Trust signals", "Mobile-friendly layout"].join("\n");
  const mustAvoid = j.finalNotes?.mustAvoid?.length
    ? j.finalNotes.mustAvoid.join("\n")
    : ["Cluttered layout", "Weak contact options"].join("\n");

  const formFields = j.contactSetup?.formFields?.join("\n") ?? [
    "Name",
    "Email",
    "Phone",
    "Service needed",
    "Message",
  ].join("\n");

  const fresh = createInitialBriefForm();

  return {
    ...fresh,
    initialIdea: extras ? `${ideaLead}\n\n${extras}` : ideaLead,
    businessName: bi.businessName,
    industry: bi.industry,
    businessOneSentence: bi.businessDescription,
    businessLocation: bi.location ?? "Local area",
    serveAreas: mapServeArea(bi.serviceArea),
    websiteUrl: bi.website ?? "",
    socialLinks: bi.socialMedia?.filter(Boolean).join("\n") ?? "",
    mainGoal: mapMainGoal(wg.mainGoal),
    visitorAction: mapVisitorAction(wg.primaryAction),
    idealCustomer: ta.idealCustomer ?? "",
    ageRange: ta.ageRange?.replace(/–/g, "-") ?? "",
    genderNote: ta.gender ?? "",
    customerType: ta.customerType ?? "",
    customerProblem: ta.problem ?? "",
    whyChooseYou: ta.whyChooseYou ?? "",
    hasLogo: bs.hasLogo === true ? "yes" : bs.hasLogo === false ? "no" : "",
    hasBrandColors: bs.brandColors?.length ? "yes" : "",
    websiteFeel: mapWebsiteFeel(bs.websiteFeel),
    inspirationSites: "",
    whatYouLikeAboutSites: colors,
    services,
    highlightServiceId,
    hasPhotos: j.content?.photos ?? false,
    hasVideos: j.content?.videos ?? false,
    hasTestimonials: j.content?.testimonials ?? false,
    hasReviews: j.content?.reviews ?? false,
    contentPreference: mapContentPreference(j.content?.contentSupport),
    pages,
    siteStructure,
    features: mapFeatures(j.features),
    contactMethods: mapContactMethods(j.contactSetup?.methods),
    formCollect: formFields,
    contactEmail: "",
    previewKind: mapPreviewKind(j.preview?.mockupType),
    previewBeforeBuild:
      j.preview?.previewBeforeBuild === false ? "no" : "yes",
    mustInclude,
    mustAvoid,
  };
}
