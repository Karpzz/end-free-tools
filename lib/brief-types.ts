/** Session key - hero chat writes here before navigating to `/brief`. */
export const BRIEF_IDEA_STORAGE_KEY = "end-brief-idea";

/** Full clarifying-brief payload before mockup generation (`/brief/mockups`). */
export const BRIEF_PAYLOAD_STORAGE_KEY = "end-brief-payload";

export type ServeArea = "local" | "national" | "international";

export type MainGoal =
  | "leads"
  | "appointments"
  | "sell"
  | "showcase"
  | "brand";

export type VisitorAction =
  | "call"
  | "book"
  | "form"
  | "buy"
  | "message";

export type WebsiteFeel =
  | "luxury"
  | "modern"
  | "minimal"
  | "bold"
  | "corporate"
  | "friendly"
  | "premium"
  | "elegant";

export type ContentPreference = "write-all" | "stock" | "generate";

export type PageOption =
  | "home"
  | "about"
  | "services"
  | "gallery"
  | "testimonials"
  | "contact"
  | "booking"
  | "pricing"
  | "faq";

export type SiteStructure = "one-page" | "multi-page";

export type FeatureKey =
  | "booking"
  | "payments"
  | "ecommerce"
  | "live-chat"
  | "whatsapp"
  | "forms"
  | "blog"
  | "gallery"
  | "reviews";

export type ContactMethod =
  | "phone"
  | "email"
  | "form"
  | "whatsapp"
  | "address";

export type PreviewKind = "desktop" | "mobile" | "both";

export interface ServiceRow {
  id: string;
  name: string;
  description: string;
  price: string;
}

export interface BriefFormState {
  initialIdea: string;
  businessName: string;
  industry: string;
  businessOneSentence: string;
  businessLocation: string;
  serveAreas: ServeArea[];
  websiteUrl: string;
  socialLinks: string;
  mainGoal: MainGoal | "";
  visitorAction: VisitorAction | "";
  idealCustomer: string;
  ageRange: string;
  genderNote: string;
  customerType: string;
  customerProblem: string;
  whyChooseYou: string;
  hasLogo: "" | "yes" | "no";
  hasBrandColors: "" | "yes" | "no";
  websiteFeel: WebsiteFeel[];
  inspirationSites: string;
  whatYouLikeAboutSites: string;
  services: ServiceRow[];
  highlightServiceId: string;
  hasPhotos: boolean;
  hasVideos: boolean;
  hasTestimonials: boolean;
  hasReviews: boolean;
  contentPreference: ContentPreference | "";
  pages: PageOption[];
  siteStructure: SiteStructure | "";
  features: FeatureKey[];
  contactMethods: ContactMethod[];
  formCollect: string;
  contactEmail: string;
  previewKind: PreviewKind | "";
  previewBeforeBuild: "" | "yes" | "no";
  mustInclude: string;
  mustAvoid: string;
}

function newServiceRow(): ServiceRow {
  return {
    id:
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `s-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    name: "",
    description: "",
    price: "",
  };
}

export function createInitialBriefForm(initialIdea = ""): BriefFormState {
  const first = newServiceRow();
  return {
    initialIdea,
    businessName: "",
    industry: "",
    businessOneSentence: "",
    businessLocation: "",
    serveAreas: [],
    websiteUrl: "",
    socialLinks: "",
    mainGoal: "",
    visitorAction: "",
    idealCustomer: "",
    ageRange: "",
    genderNote: "",
    customerType: "",
    customerProblem: "",
    whyChooseYou: "",
    hasLogo: "",
    hasBrandColors: "",
    websiteFeel: [],
    inspirationSites: "",
    whatYouLikeAboutSites: "",
    services: [first],
    highlightServiceId: first.id,
    hasPhotos: false,
    hasVideos: false,
    hasTestimonials: false,
    hasReviews: false,
    contentPreference: "",
    pages: [],
    siteStructure: "",
    features: [],
    contactMethods: [],
    formCollect: "",
    contactEmail: "",
    previewKind: "",
    previewBeforeBuild: "",
    mustInclude: "",
    mustAvoid: "",
  };
}

export const STEP_LABELS = [
  "Business info",
  "Goal",
  "Target audience",
  "Brand & style",
  "Services / products",
  "Content",
  "Pages",
  "Features",
  "Contact setup",
  "Preview",
  "Final notes",
] as const;
