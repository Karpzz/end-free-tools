/** Shape of `data/niches/*.json` prefills (may omit optional blocks). */
export interface NichePrefillBusinessInfo {
  businessName: string;
  industry: string;
  businessDescription: string;
  location?: string;
  serviceArea?: string;
  website?: string | null;
  socialMedia?: string[];
}

export interface NichePrefillWebsiteGoal {
  mainGoal?: string;
  secondaryGoal?: string;
  primaryAction?: string;
  ctaText?: string;
}

export interface NichePrefillTargetAudience {
  idealCustomer?: string;
  ageRange?: string;
  gender?: string;
  customerType?: string;
  problem?: string;
  whyChooseYou?: string;
}

export interface NichePrefillBrandStyle {
  hasLogo?: boolean;
  brandColors?: string[];
  websiteFeel?: string[];
}

export interface NichePrefillService {
  name: string;
  description?: string;
  price?: string | null;
}

export interface NichePrefillContent {
  photos?: boolean;
  videos?: boolean;
  testimonials?: boolean;
  reviews?: boolean;
  contentSupport?: string;
}

export interface NichePrefillPages {
  type?: string;
  recommendedPages?: string[];
}

export interface NichePrefillPreview {
  mockupType?: string;
  previewBeforeBuild?: boolean;
}

export interface NichePrefillFinalNotes {
  mustInclude?: string[];
  mustAvoid?: string[];
}

export interface NichePrefillJSON {
  businessInfo?: NichePrefillBusinessInfo;
  websiteGoal?: NichePrefillWebsiteGoal;
  targetAudience?: NichePrefillTargetAudience;
  brandStyle?: NichePrefillBrandStyle;
  services?: NichePrefillService[];
  highlightedService?: string;
  content?: NichePrefillContent;
  pages?: NichePrefillPages;
  features?: string[];
  contactSetup?: {
    methods?: string[];
    formFields?: string[];
  };
  preview?: NichePrefillPreview;
  finalNotes?: NichePrefillFinalNotes;
}
