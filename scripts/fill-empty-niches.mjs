/**
 * Fills `data/niches/*.json` files that are `{}` with a sensible prefilled template.
 * Run: node scripts/fill-empty-niches.mjs
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(__dirname, "..", "data", "niches");

function humanize(slug) {
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ")
    .replace(/\bSaas\b/i, "SaaS")
    .replace(/\bApi\b/i, "API")
    .replace(/\bSeo\b/i, "SEO")
    .replace(/\bCpa\b/i, "CPA")
    .replace(/\bMma\b/i, "MMA")
    .replace(/\bHvac\b/i, "HVAC")
    .replace(/\bIv\b/i, "IV");
}

function bucket(slug) {
  if (
    /salon|barber|lash|brow|nail|spa|tanning|makeup|hair-extension|tattoo|piercing|massage|cosmetic|aesthetic|skincare|med-spa|beauty-supply|injector|wax/.test(
      slug,
    )
  )
    return "beauty";
  if (
    /plumb|electric|hvac|roof|landscape|lawn|pest|clean|wash|pressure|pool|handyman|appliance|garage|locksmith|remodel|flooring|painting|window|house-clean/.test(
      slug,
    )
  )
    return "home_trade";
  if (
    /contractor|builder|concrete|excavat|demolit|fram|drywall|weld|metal-fabric|solar|insulation/.test(
      slug,
    )
  )
    return "construction";
  if (
    /gym|fitness|trainer|yoga|pilates|crossfit|nutrition|dietitian|chiropract|physical-therap|mental-health|therapist|wellness-coach|life-coach|boxing|mma|sports-academy|swim|athletic/.test(
      slug,
    )
  )
    return "health";
  if (
    /restaurant|cafe|coffee|bakery|cater|food-truck|bar-lounge|juice|ice-cream|private-chef/.test(
      slug,
    )
  )
    return "food";
  if (
    /car-|auto-|motorcycle|mechanic|detail|tire|wrap-tint|dealership|wash/.test(
      slug,
    )
  )
    return "auto";
  if (
    /real-estate|realtor|property|airbnb|mortgage|inspector|investor/.test(slug)
  )
    return "realestate";
  if (
    /marketing|web-design|app-development|seo|branding|consultant|business-coach|accountant|cpa|bookkeeping|tax|lawyer|notary|virtual-assistant/.test(
      slug,
    )
  )
    return "professional";
  if (
    /photograph|videograph|content-creator|influencer|podcast|graphic-design|video-editor|music-producer|recording-studio/.test(
      slug,
    )
  )
    return "creative";
  if (
    /event|wedding|party-rental|^dj$|live-band|photo-booth|venue|florist/.test(
      slug,
    )
  )
    return "events";
  if (
    /clothing|boutique|jewelry|sneaker|vape|smoke|supplement|^pet-store$|gift-shop/.test(
      slug,
    )
  )
    return "retail";
  if (/dog-|pet-|veterinary|mobile-pet/.test(slug)) return "pet";
  if (
    /course|tutor|coaching-business|driving-school|music-lessons|dance|language-school/.test(
      slug,
    )
  )
    return "education";
  if (/saas|ai-tool|crypto-project|web3|app-startup|tech-consultancy/.test(slug))
    return "tech";
  if (/financial|investment|insurance|loan-broker|credit-repair|forex|crypto-trader/.test(slug))
    return "finance";
  if (/mobile-/.test(slug)) return "mobile";
  if (
    /luxury|high-end|plastic-surgeon|architect|interior-design/.test(slug)
  )
    return "luxury";
  return "default";
}

function servicesFor(slug, b) {
  const label = humanize(slug.replace(/\.json$/, ""));
  const templates = {
    beauty: [
      ["Consultation", "Personalized assessment and recommendations."],
      ["Signature service", "Core treatment clients book most often."],
      ["Premium package", "Bundled experience for repeat guests."],
      ["Aftercare / Add-on", "Maintenance and enhancement options."],
    ],
    home_trade: [
      ["Emergency service", "Fast response when problems can't wait."],
      ["Repairs & fixes", "Diagnose and solve common issues."],
      ["Installation", "Professional installs with warranty-minded work."],
      ["Maintenance plans", "Scheduled care to prevent costly surprises."],
    ],
    construction: [
      ["Project estimate", "Clear scope and pricing conversation."],
      ["Core build / repair", "Primary trade work delivered on schedule."],
      ["Specialty work", "Focused expertise for complex areas."],
      ["Inspection / walkthrough", "Quality check and handoff."],
    ],
    health: [
      ["Intro session", "Goals, history, and plan overview."],
      ["Core program", "Main coaching or training package."],
      ["Drop-in / class", "Flexible attendance option."],
      ["Recovery / follow-up", "Check-ins and adjustments."],
    ],
    food: [
      ["Dine-in experience", "Ambiance-forward service and menu highlights."],
      ["Takeout / pickup", "Fast, accurate orders for busy guests."],
      ["Catering / events", "Scaled menus for groups."],
      ["Signature menu item", "Hero dish or drink that defines the brand."],
    ],
    auto: [
      ["Diagnostics", "Identify issues before major work."],
      ["Repair service", "Dependable fixes using quality parts."],
      ["Maintenance", "Oil, brakes, tires, and seasonal checks."],
      ["Detailing / finish", "Appearance and protection packages."],
    ],
    realestate: [
      ["Buyer consultation", "Budget, neighborhoods, and timeline."],
      ["Listing presentation", "Pricing strategy and marketing plan."],
      ["Transaction support", "Offers, inspections, and closing help."],
      ["Portfolio / investing", "Optional advisory for investors."],
    ],
    professional: [
      ["Discovery call", "Align goals, scope, and fit."],
      ["Core engagement", "Primary retainer or project delivery."],
      ["Audit / assessment", "Baseline analysis and recommendations."],
      ["Ongoing support", "Retainer or advisory check-ins."],
    ],
    creative: [
      ["Creative consultation", "Align vision, references, and deliverables."],
      ["Half / full day shoot", "Production block with clear outputs."],
      ["Editing package", "Post-production and revisions."],
      ["Rush / premium tier", "Tighter turnaround when needed."],
    ],
    events: [
      ["Planning consult", "Budget, vendors, and timeline."],
      ["Day-of coordination", "Flawless execution when it counts."],
      ["Package rental", "Equipment or inventory add-ons."],
      ["Custom quote", "Tailored setups for unique venues."],
    ],
    retail: [
      ["In-store shopping", "Try-on friendly experience."],
      ["Online pickup", "Fast fulfillment for local buyers."],
      ["Gift / bundle", "Curated sets for seasonal moments."],
      ["Membership / loyalty", "Rewards for repeat customers."],
    ],
    pet: [
      ["Wellness visit", "Assessment and routine care."],
      ["Grooming / treatment", "Hands-on service with gentle handling."],
      ["Training session", "Behavior coaching for pets and owners."],
      ["Boarding / daycare", "Safe stays with structured routines."],
    ],
    education: [
      ["Intro lesson", "Skill baseline and goal setting."],
      ["Course package", "Structured progression over weeks."],
      ["Drop-in class", "Flexible scheduling."],
      ["Certification prep", "Focused drills before milestones."],
    ],
    tech: [
      ["Product demo", "Guided tour of core workflows."],
      ["Starter plan", "Self-serve onboarding path."],
      ["Business plan", "Advanced seats and support."],
      ["Implementation help", "Migration or integration assistance."],
    ],
    finance: [
      ["Intro strategy session", "Goals, risk, and constraints."],
      ["Portfolio review", "Positions and recommendations."],
      ["Planning engagement", "Tax, estate, or retirement alignment."],
      ["Ongoing advisory", "Quarterly reviews and updates."],
    ],
    mobile: [
      ["On-site visit", "We come to you at scheduled times."],
      ["Express service", "Quick turnaround option."],
      ["Premium detail", "Extended appointment with extras."],
      ["Membership / bundle", "Recurring visits at better value."],
    ],
    luxury: [
      ["Private consultation", "White-glove intake and preferences."],
      ["Signature experience", "Flagship offering with elevated touches."],
      ["Membership / retainer", "Priority access for VIP clients."],
      ["Bespoke add-on", "Customizations or rush availability."],
    ],
    default: [
      ["Consultation", "Understand needs and recommend next steps."],
      ["Core service", "Primary value you deliver day to day."],
      ["Extended engagement", "Deeper work or bundled packages."],
      ["Support / follow-up", "Check-ins and satisfaction-focused care."],
    ],
  };
  const rows = templates[b] ?? templates.default;
  return rows.map(([name, description]) => ({ name, description, price: null }));
}

function payload(slug, b) {
  const label = humanize(slug.replace(/\.json$/, ""));
  const biz = `${label} Pros`;

  const presets = {
    beauty: {
      colors: ["Black", "White", "Gold"],
      feels: ["Luxury", "Modern", "Minimal", "Premium"],
      mainGoal: "Book appointments",
      primaryAction: "Book now",
      ctaText: `Book ${label}`,
      content:
        "Generate all content and use premium, editorial-quality imagery.",
      pages: ["Home", "Services", "Gallery", "Testimonials", "Booking", "Contact"],
      features: [
        "Booking flow",
        "Contact form",
        "Gallery",
        "Testimonials",
        "Google Maps",
      ],
      mustInclude: ["Luxury tone", "Clear booking CTA", "Service highlights"],
      mustAvoid: ["Cheap stock look", "Cluttered layout"],
    },
    home_trade: {
      colors: ["Blue", "White", "Gray"],
      feels: ["Trustworthy", "Clean", "Professional", "Local"],
      mainGoal: "Get service calls",
      primaryAction: "Call now",
      ctaText: `Request ${label} Service`,
      content:
        "Generate all content and use clean professional contractor imagery.",
      pages: [
        "Home",
        "Services",
        "Emergency",
        "About",
        "Reviews",
        "Contact",
      ],
      features: [
        "Click-to-call",
        "Contact form",
        "Google Maps",
        "Reviews section",
        "SEO setup",
      ],
      mustInclude: ["Emergency CTA", "Service area", "Trust badges"],
      mustAvoid: ["Flashy unrelated imagery", "Weak phone CTA"],
    },
    construction: {
      colors: ["Charcoal", "White", "Safety Orange accent"],
      feels: ["Bold", "Professional", "Modern"],
      mainGoal: "Get project leads",
      primaryAction: "Request quote",
      ctaText: "Get a Quote",
      content:
        "Generate content with jobsite and structural photography style.",
      pages: ["Home", "Services", "Projects", "About", "Safety", "Contact"],
      features: ["Lead form", "Project gallery", "Google Maps", "Reviews"],
      mustInclude: ["Portfolio strip", "Licensing/trust", "Clear quote CTA"],
      mustAvoid: ["Generic builder clipart"],
    },
    health: {
      colors: ["Sage", "White", "Charcoal"],
      feels: ["Clean", "Trustworthy", "Natural", "Modern"],
      mainGoal: "Book consultations",
      primaryAction: "Book consultation",
      ctaText: "Book a Session",
      content: "Generate supportive wellness-focused copy and imagery.",
      pages: ["Home", "Programs", "About", "Testimonials", "Contact"],
      features: ["Booking", "Contact form", "Testimonials", "FAQ"],
      mustInclude: ["Credentials", "Clear schedule CTA"],
      mustAvoid: ["Medical claims without compliance review"],
    },
    food: {
      colors: ["Warm neutrals", "White", "Accent tone"],
      feels: ["Friendly", "Modern", "Premium"],
      mainGoal: "Drive reservations and orders",
      primaryAction: "Book table",
      ctaText: "Reserve / Order",
      content: "Generate appetite-forward descriptions and food photography style.",
      pages: ["Home", "Menu", "About", "Gallery", "Contact"],
      features: ["Menu highlights", "Map", "Contact form", "Reviews"],
      mustInclude: ["Menu hero", "Hours & location"],
      mustAvoid: ["Illegible menu typography"],
    },
    auto: {
      colors: ["Black", "Silver", "Red accent"],
      feels: ["Bold", "Professional", "Modern"],
      mainGoal: "Book service appointments",
      primaryAction: "Schedule service",
      ctaText: "Schedule Service",
      content: "Generate automotive service imagery and concise specs.",
      pages: ["Home", "Services", "Fleet / specials", "About", "Contact"],
      features: ["Booking", "Click-to-call", "Map", "Reviews"],
      mustInclude: ["Service specials", "Trust certifications"],
      mustAvoid: ["Stock car chaos backgrounds"],
    },
    realestate: {
      colors: ["Navy", "White", "Gold accent"],
      feels: ["Premium", "Trustworthy", "Modern"],
      mainGoal: "Capture seller/buyer leads",
      primaryAction: "Book consultation",
      ctaText: "Talk With an Agent",
      content: "Generate MLS-style polish without showing fake listings.",
      pages: ["Home", "Listings style layout", "About", "Testimonials", "Contact"],
      features: ["Lead forms", "Map", "Testimonials", "IDX-ready sections"],
      mustInclude: ["Hero search CTA", "Neighborhood expertise"],
      mustAvoid: ["Fake listing addresses"],
    },
    professional: {
      colors: ["Navy", "White", "Sky accent"],
      feels: ["Corporate", "Clean", "Premium"],
      mainGoal: "Book discovery calls",
      primaryAction: "Book call",
      ctaText: "Book Discovery Call",
      content: "Generate case-study friendly copy.",
      pages: ["Home", "Services", "Case studies", "About", "Contact"],
      features: ["Lead forms", "Calendly-friendly blocks", "Blog-ready"],
      mustInclude: ["Outcome-focused headline", "Process steps"],
      mustAvoid: ["Buzzword soup"],
    },
    creative: {
      colors: ["Black", "White", "Accent"],
      feels: ["Bold", "Modern", "Premium"],
      mainGoal: "Book bookings",
      primaryAction: "Book session",
      ctaText: "Check Availability",
      content: "Portfolio-led layouts with cinematic imagery.",
      pages: ["Home", "Portfolio", "Packages", "About", "Contact"],
      features: ["Gallery", "Contact form", "Reviews"],
      mustInclude: ["Portfolio grid", "Packages/pricing hints"],
      mustAvoid: ["Tiny thumbnails"],
    },
    events: {
      colors: ["Blush", "White", "Charcoal"],
      feels: ["Elegant", "Warm", "Premium"],
      mainGoal: "Book consultations",
      primaryAction: "Request quote",
      ctaText: "Plan Your Event",
      content: "Romantic editorial photography tone.",
      pages: ["Home", "Packages", "Gallery", "About", "Contact"],
      features: ["Lead form", "Gallery", "Testimonials"],
      mustInclude: ["Package tiers", "Gallery strip"],
      mustAvoid: ["Overcrowded layouts"],
    },
    retail: {
      colors: ["Neutral", "White", "Brand accent"],
      feels: ["Modern", "Clean", "Premium"],
      mainGoal: "Drive visits and purchases",
      primaryAction: "Shop / visit",
      ctaText: "Shop New Arrivals",
      content: "Editorial product grids.",
      pages: ["Home", "Collections", "About", "Contact"],
      features: ["Product highlights", "Map", "Newsletter"],
      mustInclude: ["Featured collection", "Store hours"],
      mustAvoid: ["Cluttered mega menus"],
    },
    pet: {
      colors: ["Teal", "White", "Warm gray"],
      feels: ["Friendly", "Trustworthy", "Clean"],
      mainGoal: "Book appointments",
      primaryAction: "Book visit",
      ctaText: "Book Appointment",
      content: "Warm pet-forward photography.",
      pages: ["Home", "Services", "About", "Reviews", "Contact"],
      features: ["Booking", "Forms", "Map", "Reviews"],
      mustInclude: ["Safety reassurance", "Clear pricing hints"],
      mustAvoid: ["Clinical cold tone"],
    },
    education: {
      colors: ["Indigo", "White", "Soft yellow"],
      feels: ["Friendly", "Modern", "Trustworthy"],
      mainGoal: "Book trials / enrollments",
      primaryAction: "Book intro",
      ctaText: "Book Intro Session",
      content: "Clear curriculum storytelling.",
      pages: ["Home", "Programs", "Schedule", "About", "Contact"],
      features: ["Booking", "FAQ", "Contact form"],
      mustInclude: ["Outcome promises", "Schedule clarity"],
      mustAvoid: ["Wall of text"],
    },
    tech: {
      colors: ["Slate", "White", "Electric accent"],
      feels: ["Modern", "Bold", "Premium"],
      mainGoal: "Drive signups / demos",
      primaryAction: "Start trial",
      ctaText: "Start Free Trial",
      content: "Product UI-forward storytelling.",
      pages: ["Home", "Product", "Pricing", "Docs teaser", "Contact"],
      features: ["Signup CTAs", "FAQ", "Integrations strip"],
      mustInclude: ["Social proof", "Feature grid"],
      mustAvoid: ["Vaporware promises"],
    },
    finance: {
      colors: ["Navy", "White", "Muted gold"],
      feels: ["Trustworthy", "Corporate", "Premium"],
      mainGoal: "Book consultations",
      primaryAction: "Book review",
      ctaText: "Schedule Review",
      content: "Compliance-aware conservative tone.",
      pages: ["Home", "Services", "About", "Resources", "Contact"],
      features: ["Secure forms", "Disclosures area", "Calendar"],
      mustInclude: ["Compliance disclaimers placeholder", "Trust badges"],
      mustAvoid: ["Guaranteed returns language"],
    },
    mobile: {
      colors: ["Black", "White", "Accent"],
      feels: ["Modern", "Premium", "Friendly"],
      mainGoal: "Book on-site visits",
      primaryAction: "Book visit",
      ctaText: "Book Mobile Service",
      content: "On-location hero imagery.",
      pages: ["Home", "Service areas", "Pricing hints", "About", "Contact"],
      features: ["Booking", "Map radius", "SMS CTA"],
      mustInclude: ["Coverage map", "Response-time promise"],
      mustAvoid: ["Ambiguous service area"],
    },
    luxury: {
      colors: ["Black", "White", "Gold"],
      feels: ["Luxury", "Elegant", "Minimal", "Premium"],
      mainGoal: "Book private consultations",
      primaryAction: "Book consultation",
      ctaText: "Request Private Consultation",
      content: "Ultra-premium editorial imagery.",
      pages: ["Home", "Experience", "Portfolio", "Press", "Contact"],
      features: ["Concierge form", "Gallery", "Discreet CTAs"],
      mustInclude: ["White-glove tone", "Sparse layout"],
      mustAvoid: ["Discount aesthetics"],
    },
    default: {
      colors: ["Charcoal", "White", "Accent"],
      feels: ["Modern", "Professional", "Clean"],
      mainGoal: "Generate qualified leads",
      primaryAction: "Contact us",
      ctaText: "Get Started",
      content: "Generate professional copy and imagery suggestions.",
      pages: ["Home", "Services", "About", "Testimonials", "Contact"],
      features: ["Contact form", "Google Maps", "Reviews", "SEO setup"],
      mustInclude: ["Clear CTA", "Trust signals"],
      mustAvoid: ["Generic filler sections"],
    },
  };

  const p = presets[b] ?? presets.default;
  const svc = servicesFor(slug, b);
  const highlight = svc[0]?.name ?? "Core service";

  return {
    businessInfo: {
      businessName: biz,
      industry: label,
      businessDescription: `${biz} delivers professional ${label.toLowerCase()} services with responsive communication and clear pricing.`,
      location: "Local Area",
      serviceArea: /tech|saas|online-course|crypto|web3|forex/.test(slug)
        ? "National / Online"
        : "Local",
      website: null,
      socialMedia: [],
    },
    websiteGoal: {
      mainGoal: p.mainGoal,
      secondaryGoal: "Build trust and convert visitors into booked conversations.",
      primaryAction: p.primaryAction,
      ctaText: p.ctaText,
    },
    targetAudience: {
      idealCustomer: `Buyers comparing ${label.toLowerCase()} providers who want clarity, proof, and easy next steps.`,
      ageRange: "25–65",
      gender: "All",
      customerType: "Local and regional clients prioritizing quality",
      problem: `They struggle to compare options quickly and want a partner who communicates clearly.`,
      whyChooseYou:
        "Transparent process, responsive team, and outcomes-focused delivery backed by strong reviews.",
    },
    brandStyle: {
      hasLogo: false,
      brandColors: p.colors,
      websiteFeel: p.feels,
    },
    services: svc,
    highlightedService: highlight,
    content: {
      photos: false,
      videos: false,
      testimonials: false,
      reviews: false,
      contentSupport: p.content,
    },
    pages: {
      type: "Multi-page",
      recommendedPages: p.pages,
    },
    features: p.features,
    contactSetup: {
      methods: ["Phone", "Email", "Form"],
      formFields: [
        "Name",
        "Email",
        "Phone",
        "Service interest",
        "Timeline",
        "Message",
      ],
    },
    preview: {
      mockupType: "Both desktop and mobile",
      previewBeforeBuild: true,
    },
    finalNotes: {
      mustInclude: p.mustInclude,
      mustAvoid: p.mustAvoid,
    },
  };
}

let filled = 0;
for (const file of fs.readdirSync(DIR).filter((f) => f.endsWith(".json"))) {
  const fp = path.join(DIR, file);
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(fp, "utf8"));
  } catch {
    console.warn("Skip invalid JSON:", file);
    continue;
  }
  if (raw && typeof raw === "object" && Object.keys(raw).length > 0) continue;

  const slug = file.replace(/\.json$/i, "");
  const b = bucket(slug);
  const json = payload(slug, b);
  fs.writeFileSync(fp, `${JSON.stringify(json, null, 2)}\n`);
  filled++;
}

console.log(`Filled ${filled} empty niche JSON files.`);
