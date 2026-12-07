import type { StoredLead } from "@/lib/leads-store";
import type { BriefFormState } from "@/lib/brief-types";

/** Sample rows for admin UI / QA. See `adminMockLeadsEnabled()`. */
export function getAdminMockLeads(): StoredLead[] {
  const daysAgo = (n: number) =>
    new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();

  return [
    {
      id: "demo-lead-luxe-salon",
      createdAt: daysAgo(1),
      source: "brief-wizard",
      demo: true,
      payload: {
        initialIdea:
          "Premium boutique salon in Scottsdale — focus on color correction and extensions. Want appointment-first flow and Instagram-worthy hero imagery.",
        businessName: "Velvet Strand Studio",
        industry: "Hair salon / color specialist",
        businessOneSentence:
          "High-end color and extensions studio serving Scottsdale with curated stylist experiences.",
        businessLocation: "Scottsdale, AZ",
        serveAreas: ["local"],
        websiteUrl: "",
        socialLinks: "instagram.com/velvetstrand",
        mainGoal: "appointments",
        visitorAction: "book",
        idealCustomer:
          "Women 28–55 booking $200+ services who discover salons via Instagram and referrals.",
        ageRange: "28-55",
        genderNote: "Mostly women",
        customerType: "Local + regional drive-ins",
        customerProblem:
          "Hard to see pricing clarity and book without calling; competitors look dated online.",
        whyChooseYou:
          "Senior colorists, transparent tiered pricing, and a calm luxury interior.",
        hasLogo: "yes",
        hasBrandColors: "yes",
        websiteFeel: ["luxury", "minimal", "elegant"],
        inspirationSites: "www.thirteenlune.com",
        whatYouLikeAboutSites:
          "Brand colors: Champagne, Espresso, Cream. Editorial photography, generous whitespace.",
        services: [
          {
            id: "svc-demo-1",
            name: "Signature color & gloss",
            description: "Full consultation, formulation, gloss finish.",
            price: "From $185",
          },
          {
            id: "svc-demo-2",
            name: "Hand-tied extensions",
            description: "Install, blend cut, maintenance education.",
            price: "Consultation",
          },
          {
            id: "svc-demo-3",
            name: "Bridal trial",
            description: "Preview style + timeline for wedding day.",
            price: "$120",
          },
        ],
        highlightServiceId: "svc-demo-1",
        hasPhotos: true,
        hasVideos: false,
        hasTestimonials: true,
        hasReviews: true,
        contentPreference: "generate",
        pages: ["home", "services", "gallery", "booking", "contact"],
        siteStructure: "multi-page",
        features: ["booking", "forms", "gallery", "reviews"],
        contactMethods: ["phone", "email", "form"],
        formCollect:
          "Name\nEmail\nPhone\nPreferred stylist\nService interest\nIdeal appointment window\nNotes",
        contactEmail: "hello@velvetstrand.example.com",
        previewKind: "both",
        previewBeforeBuild: "yes",
        mustInclude:
          "Prominent Book button, service menu grid, stylist bios strip, trust badges.",
        mustAvoid: "Cheap stock hair photos, neon accents, cluttered bundles.",
      } satisfies BriefFormState,
    },
    {
      id: "demo-lead-plumbing",
      createdAt: daysAgo(4),
      source: "brief-wizard",
      demo: true,
      payload: {
        initialIdea:
          "Family-owned plumbing company — emergency + remodels. Need click-to-call and clear service area map.",
        businessName: "North Ridge Plumbing Co.",
        industry: "Residential plumbing",
        businessOneSentence:
          "Licensed plumbers for emergencies, repipes, and fixture installs across the north metro.",
        businessLocation: "Portland metro",
        serveAreas: ["local"],
        websiteUrl: "https://northridge-plumbing.example.com",
        socialLinks: "",
        mainGoal: "leads",
        visitorAction: "call",
        idealCustomer:
          "Homeowners dealing with leaks, water heater failures, or remodel schedules.",
        ageRange: "35-70",
        genderNote: "All",
        customerType: "Homeowners",
        customerProblem:
          "Needs someone fast; unsure who is licensed and insured; hates vague pricing.",
        whyChooseYou:
          "Same-day emergency slots, upfront estimates, and licensed journeymans only.",
        hasLogo: "no",
        hasBrandColors: "yes",
        websiteFeel: ["corporate", "friendly", "modern"],
        inspirationSites: "",
        whatYouLikeAboutSites:
          "Brand colors: Navy, White, Safety orange accent. Trust-forward layout.",
        services: [
          {
            id: "svc-demo-p1",
            name: "Emergency leak / burst",
            description: "Rapid dispatch, isolate damage, temporary fixes.",
            price: "",
          },
          {
            id: "svc-demo-p2",
            name: "Water heater replacement",
            description: "Removal, install, disposal, warranty paperwork.",
            price: "",
          },
          {
            id: "svc-demo-p3",
            name: "Whole-home repipe consult",
            description: "Scope, materials options (PEX/copper), timeline.",
            price: "",
          },
        ],
        highlightServiceId: "svc-demo-p1",
        hasPhotos: false,
        hasVideos: false,
        hasTestimonials: true,
        hasReviews: true,
        contentPreference: "generate",
        pages: ["home", "services", "about", "testimonials", "contact"],
        siteStructure: "multi-page",
        features: ["forms", "reviews"],
        contactMethods: ["phone", "email", "form"],
        formCollect: "Name\nPhone\nZIP\nIssue summary\nPhoto upload (optional)",
        contactEmail: "dispatch@northridge.example.com",
        previewKind: "both",
        previewBeforeBuild: "yes",
        mustInclude:
          "Sticky phone CTA, emergency banner, licensed/bonded copy, neighborhoods served.",
        mustAvoid: "Cartoon wrench mascots, fake stock uniforms.",
      } satisfies BriefFormState,
    },
    {
      id: "demo-lead-course-creator",
      createdAt: daysAgo(9),
      source: "brief-wizard",
      demo: true,
      payload: {
        initialIdea:
          "Selling a cohort-based Notion + productivity course to startup operators — needs waitlist and Stripe-ready positioning.",
        businessName: "Deep Work Canvas",
        industry: "Online education / productivity coaching",
        businessOneSentence:
          "A 6-week cohort that installs a Notion operating system for overwhelmed founders.",
        businessLocation: "Remote — US / EU time zones",
        serveAreas: ["national", "local"],
        websiteUrl: "",
        socialLinks: "x.com/deepworkcanvas",
        mainGoal: "sell",
        visitorAction: "buy",
        idealCustomer:
          "Seed–Series A operators juggling fundraising and hiring who live in calendars.",
        ageRange: "26-44",
        genderNote: "All",
        customerType: "B2C founders + small exec teams",
        customerProblem:
          "Tool sprawl; no single source of truth; courses feel generic.",
        whyChooseYou:
          "Templates shipped weekly, office hours, peer accountability pods.",
        hasLogo: "yes",
        hasBrandColors: "yes",
        websiteFeel: ["modern", "minimal", "bold"],
        inspirationSites: "",
        whatYouLikeAboutSites:
          "Brand colors: Ink, Paper white, Electric violet accent. Strong typography.",
        services: [
          {
            id: "svc-demo-c1",
            name: "Cohort seat — Spring",
            description: "6 live sessions, template vault, Slack community.",
            price: "$690",
          },
          {
            id: "svc-demo-c2",
            name: "Team bundle (3 seats)",
            description: "Shared workspace audits + bonus onboarding call.",
            price: "$1,850",
          },
        ],
        highlightServiceId: "svc-demo-c1",
        hasPhotos: false,
        hasVideos: true,
        hasTestimonials: true,
        hasReviews: false,
        contentPreference: "write-all",
        pages: ["home", "services", "pricing", "faq", "contact"],
        siteStructure: "multi-page",
        features: ["payments", "forms", "blog"],
        contactMethods: ["email", "form"],
        formCollect: "Name\nEmail\nCompany\nRole\nTimezone\nHow did you hear about us?",
        contactEmail: "team@deepworkcanvas.example.com",
        previewKind: "desktop",
        previewBeforeBuild: "no",
        mustInclude:
          "Curriculum outline module, instructor credibility, refund policy stub, cohort dates.",
        mustAvoid: "Guaranteed income claims, vague “life-changing” hype.",
      } satisfies BriefFormState,
    },
  ];
}

/** Sample leads: on in development unless `ADMIN_INCLUDE_MOCK_LEADS=false`; off in production unless `...=true`. */
export function adminMockLeadsEnabled(): boolean {
  const v = process.env.ADMIN_INCLUDE_MOCK_LEADS?.trim();
  if (v === "true") return true;
  if (v === "false") return false;
  return process.env.NODE_ENV === "development";
}
