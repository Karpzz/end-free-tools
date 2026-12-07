/**
 * One-time generator: creates data/niches/*.json stubs from the master list.
 * Run: node scripts/generate-niche-json-files.mjs
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const dir = path.join(root, "data", "niches");

/** Exact labels as shown in the brief (dedupe filename conflicts). */
const NICHE_LABELS = [
  // Beauty & personal care
  "Salon",
  "Barber",
  "Nail Salon",
  "Lash Studio",
  "Brow Studio",
  "Med Spa",
  "Aesthetic Clinic",
  "Skincare Clinic",
  "Makeup Artist",
  "Hair Extension Specialist",
  "Tattoo Studio",
  "Piercing Studio",
  "Massage Therapy",
  "Spa / Day Spa",
  "Tanning Salon",
  "Cosmetic Injector (Botox/Fillers)",
  // Home services
  "Plumbing",
  "Electrical",
  "HVAC",
  "Roofing",
  "Landscaping",
  "Lawn Care",
  "Pest Control",
  "Cleaning Service",
  "House Cleaning",
  "Window Cleaning",
  "Pressure Washing",
  "Pool Cleaning",
  "Handyman",
  "Appliance Repair",
  "Garage Door Repair",
  "Locksmith",
  "Home Remodeling",
  "Kitchen Remodeling",
  "Bathroom Remodeling",
  "Flooring Installation",
  "Painting Contractor",
  // Construction & trades
  "General Contractor",
  "Builder",
  "Concrete Contractor",
  "Excavation",
  "Demolition",
  "Framing Contractor",
  "Drywall Contractor",
  "Welding",
  "Metal Fabrication",
  "Solar Installation",
  "Insulation Contractor",
  // Health & wellness
  "Gym / Fitness Center",
  "Personal Trainer",
  "Yoga Studio",
  "Pilates Studio",
  "CrossFit Gym",
  "Nutritionist",
  "Dietitian",
  "Chiropractor",
  "Physical Therapist",
  "Mental Health Clinic",
  "Therapist / Counselor",
  "Wellness Coach",
  "Life Coach",
  // Food & hospitality
  "Restaurant",
  "Cafe",
  "Coffee Shop",
  "Bakery",
  "Catering Business",
  "Food Truck",
  "Bar / Lounge",
  "Juice Bar",
  "Ice Cream Shop",
  "Private Chef",
  // Automotive
  "Car Dealership",
  "Auto Repair Shop",
  "Mobile Mechanic",
  "Car Detailing",
  "Car Wash",
  "Tire Shop",
  "Auto Body Shop",
  "Wrap / Tint Shop",
  "Motorcycle Repair",
  // Real estate & property
  "Real Estate Agent",
  "Real Estate Agency",
  "Property Management",
  "Airbnb Management",
  "Commercial Real Estate",
  "Real Estate Investor",
  "Mortgage Broker",
  "Home Inspector",
  // Business & professional services
  "Marketing Agency",
  "Web Design Agency",
  "App Development Agency",
  "SEO Agency",
  "Branding Agency",
  "Consultant",
  "Business Coach",
  "Accountant",
  "CPA Firm",
  "Bookkeeping Service",
  "Tax Preparation",
  "Lawyer / Law Firm",
  "Notary",
  "Virtual Assistant Agency",
  // Creative & media
  "Photographer",
  "Videographer",
  "Content Creator",
  "Influencer",
  "Podcast Studio",
  "Graphic Designer",
  "Video Editor",
  "Music Producer",
  "Recording Studio",
  // Events & entertainment
  "Event Planner",
  "Wedding Planner",
  "Party Rental",
  "DJ",
  "Live Band",
  "Photographer (Events)",
  "Photo Booth Rental",
  "Venue",
  "Florist",
  // Retail & ecom (local)
  "Clothing Store",
  "Boutique",
  "Jewelry Store",
  "Sneaker Store",
  "Beauty Supply Store",
  "Vape Shop",
  "Smoke Shop",
  "Supplement Store",
  "Pet Store",
  "Gift Shop",
  // Pet services
  "Dog Grooming",
  "Pet Boarding",
  "Dog Training",
  "Pet Sitting",
  "Veterinary Clinic",
  "Mobile Pet Grooming",
  // Education & training
  "Online Course Creator",
  "Tutor",
  "Coaching Business",
  "Driving School",
  "Music Lessons",
  "Dance Studio",
  "Language School",
  // Fitness & sports
  "Boxing Gym",
  "MMA Gym",
  "Sports Academy",
  "Personal Coaching",
  "Athletic Training",
  "Swim School",
  // Tech & digital
  "SaaS Company",
  "AI Tool Startup",
  "Crypto Project",
  "Web3 Platform",
  "App Startup",
  "Tech Consultancy",
  // Finance
  "Financial Advisor",
  "Investment Firm",
  "Insurance Agency",
  "Loan Broker",
  "Credit Repair",
  "Forex Trader",
  "Crypto Trader",
  // Niche local services (high value)
  "Mobile Car Wash",
  "Mobile Detailing",
  "Mobile Barber",
  "Mobile Nail Tech",
  "Mobile Massage",
  "Mobile IV Therapy",
  "Mobile Notary",
  // Luxury / high-end target
  "Luxury Salon",
  "High-End Realtor",
  "Cosmetic Clinic",
  "Plastic Surgeon",
  "Luxury Car Dealer",
  "Interior Designer",
  "Architect",
  "High-End Photographer",
];

function slugify(label) {
  return label
    .toLowerCase()
    .replace(/\s*\/\s*/g, "-")
    .replace(/\s+/g, "-")
    .replace(/[()]/g, "")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

fs.mkdirSync(dir, { recursive: true });

const seen = new Map();
const collisions = [];

for (const label of NICHE_LABELS) {
  const base = slugify(label);
  let file = `${base}.json`;
  if (seen.has(file)) {
    let n = 2;
    while (seen.has(`${base}-${n}.json`)) n++;
    file = `${base}-${n}.json`;
    collisions.push({ label, file, note: "auto-suffix for duplicate slug" });
  }
  seen.set(file, label);
  fs.writeFileSync(path.join(dir, file), "{}\n");
}

console.log(`Wrote ${seen.size} JSON stubs to ${path.relative(root, dir)}/`);
if (collisions.length) {
  console.log("Renamed duplicates:");
  for (const c of collisions) console.log(`  ${c.label} -> ${c.file}`);
}
