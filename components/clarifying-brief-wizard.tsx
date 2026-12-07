"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { NichePickerModal } from "@/components/niche-picker-modal";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { nichePrefillToBriefForm } from "@/lib/niche-json-to-brief";
import {
  BRIEF_IDEA_STORAGE_KEY,
  BRIEF_PAYLOAD_STORAGE_KEY,
  type BriefFormState,
  type ContactMethod,
  type FeatureKey,
  type MainGoal,
  type PageOption,
  type PreviewKind,
  type ServeArea,
  type VisitorAction,
  type WebsiteFeel,
  createInitialBriefForm,
  STEP_LABELS,
  type ServiceRow,
} from "@/lib/brief-types";

const TOTAL_STEPS = STEP_LABELS.length;

function fieldClass() {
  return cn(
    "mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none",
    "placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40",
  );
}

function Label({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn("block text-sm font-medium text-foreground", className)}
    >
      {children}
    </span>
  );
}

function ToggleChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1.5 text-xs transition-colors md:text-[13px]",
        active
          ? "border-foreground bg-foreground text-background"
          : "border-border bg-card text-foreground hover:bg-muted/60",
      )}
    >
      {children}
    </button>
  );
}

function YesNo({
  value,
  onChange,
}: {
  value: "" | "yes" | "no";
  onChange: (v: "" | "yes" | "no") => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {(
        [
          ["yes", "Yes"],
          ["no", "No"],
        ] as const
      ).map(([v, label]) => (
        <ToggleChip
          key={v}
          active={value === v}
          onClick={() => onChange(value === v ? "" : v)}
        >
          {label}
        </ToggleChip>
      ))}
    </div>
  );
}

export function ClarifyingBriefWizard() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [data, setData] = useState<BriefFormState>(() =>
    createInitialBriefForm(),
  );
  const [hydrated, setHydrated] = useState(false);
  const [nichePickerOpen, setNichePickerOpen] = useState(false);
  const [nicheLoadingSlug, setNicheLoadingSlug] = useState<string | null>(null);
  const [nicheApplyError, setNicheApplyError] = useState<string | null>(null);

  async function applyNicheSlug(slug: string) {
    setNicheApplyError(null);
    setNicheLoadingSlug(slug);
    try {
      const r = await fetch(`/api/niches/${encodeURIComponent(slug)}`);
      if (!r.ok) throw new Error("bad response");
      const json: unknown = await r.json();
      setData((prev) => nichePrefillToBriefForm(json, prev.initialIdea.trim()));
      setNichePickerOpen(false);
    } catch {
      setNicheApplyError("Could not load that niche. Try again.");
    } finally {
      setNicheLoadingSlug(null);
    }
  }

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(BRIEF_IDEA_STORAGE_KEY);
      if (raw?.trim()) {
        setData((d) => ({ ...d, initialIdea: raw.trim() }));
      }
    } catch {
      /* ignore */
    }
    setHydrated(true);
  }, []);

  const patch = (p: Partial<BriefFormState>) =>
    setData((d) => ({ ...d, ...p }));

  const toggleServe = (a: ServeArea) => {
    setData((d) => ({
      ...d,
      serveAreas: d.serveAreas.includes(a)
        ? d.serveAreas.filter((x) => x !== a)
        : [...d.serveAreas, a],
    }));
  };

  const toggleFeel = (f: WebsiteFeel) => {
    setData((d) => ({
      ...d,
      websiteFeel: d.websiteFeel.includes(f)
        ? d.websiteFeel.filter((x) => x !== f)
        : [...d.websiteFeel, f],
    }));
  };

  const togglePage = (p: PageOption) => {
    setData((d) => ({
      ...d,
      pages: d.pages.includes(p)
        ? d.pages.filter((x) => x !== p)
        : [...d.pages, p],
    }));
  };

  const toggleFeature = (f: FeatureKey) => {
    setData((d) => ({
      ...d,
      features: d.features.includes(f)
        ? d.features.filter((x) => x !== f)
        : [...d.features, f],
    }));
  };

  const toggleContact = (c: ContactMethod) => {
    setData((d) => ({
      ...d,
      contactMethods: d.contactMethods.includes(c)
        ? d.contactMethods.filter((x) => x !== c)
        : [...d.contactMethods, c],
    }));
  };

  const addService = () => {
    setData((d) => {
      const row: ServiceRow = {
        id:
          typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : `s-${Date.now()}`,
        name: "",
        description: "",
        price: "",
      };
      return {
        ...d,
        services: [...d.services, row],
        highlightServiceId: d.highlightServiceId || row.id,
      };
    });
  };

  const updateService = (
    id: string,
    field: keyof Omit<ServiceRow, "id">,
    value: string,
  ) => {
    setData((d) => ({
      ...d,
      services: d.services.map((s) =>
        s.id === id ? { ...s, [field]: value } : s,
      ),
    }));
  };

  const removeService = (id: string) => {
    setData((d) => {
      if (d.services.length <= 1) return d;
      const next = d.services.filter((s) => s.id !== id);
      let highlight = d.highlightServiceId;
      if (highlight === id) highlight = next[0]?.id ?? "";
      return { ...d, services: next, highlightServiceId: highlight };
    });
  };

  const stepBody = (() => {
    switch (step) {
      case 0:
        return (
          <div className="space-y-5">
            <div>
              <Label>Your idea (from the brief)</Label>
              <textarea
                className={cn(fieldClass(), "mt-1.5 min-h-[100px] resize-y")}
                value={data.initialIdea}
                onChange={(e) => patch({ initialIdea: e.target.value })}
                placeholder="What you want to build…"
              />
            </div>
            <div>
              <Label>What is your business name?</Label>
              <input
                className={fieldClass()}
                value={data.businessName}
                onChange={(e) => patch({ businessName: e.target.value })}
              />
            </div>
            <div>
              <Label>What industry are you in?</Label>
              <input
                className={fieldClass()}
                value={data.industry}
                onChange={(e) => patch({ industry: e.target.value })}
              />
            </div>
            <div>
              <Label>What does your business do in one sentence?</Label>
              <input
                className={fieldClass()}
                value={data.businessOneSentence}
                onChange={(e) =>
                  patch({ businessOneSentence: e.target.value })
                }
              />
            </div>
            <div>
              <Label>Where is your business located?</Label>
              <input
                className={fieldClass()}
                value={data.businessLocation}
                onChange={(e) => patch({ businessLocation: e.target.value })}
              />
            </div>
            <div>
              <Label>Do you serve</Label>
              <div className="mt-2 flex flex-wrap gap-2">
                {(
                  [
                    ["local", "Local"],
                    ["national", "National"],
                    ["international", "International"],
                  ] as const
                ).map(([v, label]) => (
                  <ToggleChip
                    key={v}
                    active={data.serveAreas.includes(v)}
                    onClick={() => toggleServe(v)}
                  >
                    {label}
                  </ToggleChip>
                ))}
              </div>
            </div>
            <div>
              <Label>Website (URL)</Label>
              <input
                className={fieldClass()}
                type="url"
                placeholder="https://"
                value={data.websiteUrl}
                onChange={(e) => patch({ websiteUrl: e.target.value })}
              />
            </div>
            <div>
              <Label>Social media (links)</Label>
              <textarea
                className={cn(fieldClass(), "min-h-[72px] resize-y")}
                placeholder="One per line"
                value={data.socialLinks}
                onChange={(e) => patch({ socialLinks: e.target.value })}
              />
            </div>
          </div>
        );
      case 1:
        return (
          <div className="space-y-6">
            <div>
              <Label>What is the main goal of your website?</Label>
              <div className="mt-2 flex flex-col gap-2">
                {(
                  [
                    ["leads", "Get leads"],
                    ["appointments", "Book appointments"],
                    ["sell", "Sell products"],
                    ["showcase", "Showcase work"],
                    ["brand", "Build brand presence"],
                  ] as const
                ).map(([v, label]) => (
                  <label
                    key={v}
                    className="flex cursor-pointer items-center gap-2 text-sm"
                  >
                    <input
                      type="radio"
                      name="mainGoal"
                      checked={data.mainGoal === v}
                      onChange={() => patch({ mainGoal: v as MainGoal })}
                      className="size-4 accent-foreground"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <Label>What action do you want visitors to take?</Label>
              <div className="mt-2 flex flex-col gap-2">
                {(
                  [
                    ["call", "Call"],
                    ["book", "Book appointment"],
                    ["form", "Fill form"],
                    ["buy", "Buy now"],
                    ["message", "Message"],
                  ] as const
                ).map(([v, label]) => (
                  <label
                    key={v}
                    className="flex cursor-pointer items-center gap-2 text-sm"
                  >
                    <input
                      type="radio"
                      name="visitorAction"
                      checked={data.visitorAction === v}
                      onChange={() =>
                        patch({ visitorAction: v as VisitorAction })
                      }
                      className="size-4 accent-foreground"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
          </div>
        );
      case 2:
        return (
          <div className="space-y-5">
            <div>
              <Label>Who is your ideal customer?</Label>
              <textarea
                className={cn(fieldClass(), "min-h-[80px] resize-y")}
                value={data.idealCustomer}
                onChange={(e) => patch({ idealCustomer: e.target.value })}
              />
            </div>
            <div>
              <Label>Age range</Label>
              <input
                className={fieldClass()}
                value={data.ageRange}
                onChange={(e) => patch({ ageRange: e.target.value })}
                placeholder="e.g. 25–45"
              />
            </div>
            <div>
              <Label>Gender (if relevant)</Label>
              <input
                className={fieldClass()}
                value={data.genderNote}
                onChange={(e) => patch({ genderNote: e.target.value })}
              />
            </div>
            <div>
              <Label>Type</Label>
              <input
                className={fieldClass()}
                placeholder="e.g. local clients, luxury buyers, B2B…"
                value={data.customerType}
                onChange={(e) => patch({ customerType: e.target.value })}
              />
            </div>
            <div>
              <Label>What problem are they trying to solve?</Label>
              <textarea
                className={cn(fieldClass(), "min-h-[80px] resize-y")}
                value={data.customerProblem}
                onChange={(e) => patch({ customerProblem: e.target.value })}
              />
            </div>
            <div>
              <Label>Why should they choose you?</Label>
              <textarea
                className={cn(fieldClass(), "min-h-[80px] resize-y")}
                value={data.whyChooseYou}
                onChange={(e) => patch({ whyChooseYou: e.target.value })}
              />
            </div>
          </div>
        );
      case 3:
        return (
          <div className="space-y-6">
            <div>
              <Label>Do you have a logo?</Label>
              <div className="mt-2">
                <YesNo value={data.hasLogo} onChange={(v) => patch({ hasLogo: v })} />
              </div>
            </div>
            <div>
              <Label>Do you have brand colors?</Label>
              <div className="mt-2">
                <YesNo
                  value={data.hasBrandColors}
                  onChange={(v) => patch({ hasBrandColors: v })}
                />
              </div>
            </div>
            <div>
              <Label>How should your website feel? (pick any)</Label>
              <div className="mt-2 flex flex-wrap gap-2">
                {(
                  [
                    ["luxury", "Luxury"],
                    ["modern", "Modern"],
                    ["minimal", "Minimal"],
                    ["bold", "Bold"],
                    ["corporate", "Corporate"],
                    ["friendly", "Friendly"],
                    ["premium", "Premium"],
                    ["elegant", "Elegant"],
                  ] as const
                ).map(([v, label]) => (
                  <ToggleChip
                    key={v}
                    active={data.websiteFeel.includes(v)}
                    onClick={() => toggleFeel(v)}
                  >
                    {label}
                  </ToggleChip>
                ))}
              </div>
            </div>
            <div>
              <Label>Drop 1–3 websites you like</Label>
              <textarea
                className={cn(fieldClass(), "min-h-[88px] resize-y")}
                placeholder="URLs, one per line"
                value={data.inspirationSites}
                onChange={(e) => patch({ inspirationSites: e.target.value })}
              />
            </div>
            <div>
              <Label>What do you like about them?</Label>
              <textarea
                className={cn(fieldClass(), "min-h-[88px] resize-y")}
                value={data.whatYouLikeAboutSites}
                onChange={(e) =>
                  patch({ whatYouLikeAboutSites: e.target.value })
                }
              />
            </div>
          </div>
        );
      case 4:
        return (
          <div className="space-y-6">
            <p className="text-sm text-muted-foreground">
              List your main services or products. Add more rows as needed.
            </p>
            {data.services.map((s, idx) => (
              <div
                key={s.id}
                className="space-y-3 rounded-lg border border-border/80 bg-card/30 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground uppercase">
                    Item {idx + 1}
                  </span>
                  {data.services.length > 1 && (
                    <button
                      type="button"
                      className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                      onClick={() => removeService(s.id)}
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div>
                  <Label className="text-xs">Name</Label>
                  <input
                    className={fieldClass()}
                    value={s.name}
                    onChange={(e) =>
                      updateService(s.id, "name", e.target.value)
                    }
                  />
                </div>
                <div>
                  <Label className="text-xs">Short description</Label>
                  <textarea
                    className={cn(fieldClass(), "min-h-[64px] resize-y")}
                    value={s.description}
                    onChange={(e) =>
                      updateService(s.id, "description", e.target.value)
                    }
                  />
                </div>
                <div>
                  <Label className="text-xs">Price (optional)</Label>
                  <input
                    className={fieldClass()}
                    value={s.price}
                    onChange={(e) =>
                      updateService(s.id, "price", e.target.value)
                    }
                  />
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="highlightService"
                    checked={data.highlightServiceId === s.id}
                    onChange={() => patch({ highlightServiceId: s.id })}
                    className="size-4 accent-foreground"
                  />
                  Highlight this one the most
                </label>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addService}
            >
              Add another
            </Button>
          </div>
        );
      case 5:
        return (
          <div className="space-y-6">
            <div>
              <Label>Do you have:</Label>
              <div className="mt-2 flex flex-col gap-2">
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={data.hasPhotos}
                    onChange={(e) => patch({ hasPhotos: e.target.checked })}
                    className="size-4 rounded border-border accent-foreground"
                  />
                  Photos
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={data.hasVideos}
                    onChange={(e) => patch({ hasVideos: e.target.checked })}
                    className="size-4 rounded border-border accent-foreground"
                  />
                  Videos
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={data.hasTestimonials}
                    onChange={(e) => patch({ hasTestimonials: e.target.checked })}
                    className="size-4 rounded border-border accent-foreground"
                  />
                  Testimonials
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={data.hasReviews}
                    onChange={(e) => patch({ hasReviews: e.target.checked })}
                    className="size-4 rounded border-border accent-foreground"
                  />
                  Reviews
                </label>
              </div>
            </div>
            <div>
              <Label>Do you want us to:</Label>
              <div className="mt-2 flex flex-col gap-2">
                {(
                  [
                    ["write-all", "Write all content"],
                    ["stock", "Use stock images"],
                    ["generate", "Generate everything for you"],
                  ] as const
                ).map(([v, label]) => (
                  <label
                    key={v}
                    className="flex cursor-pointer items-center gap-2 text-sm"
                  >
                    <input
                      type="radio"
                      name="contentPref"
                      checked={data.contentPreference === v}
                      onChange={() => patch({ contentPreference: v })}
                      className="size-4 accent-foreground"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
          </div>
        );
      case 6:
        return (
          <div className="space-y-6">
            <div>
              <Label>Which pages do you want?</Label>
              <div className="mt-2 flex flex-wrap gap-2">
                {(
                  [
                    ["home", "Home"],
                    ["about", "About"],
                    ["services", "Services"],
                    ["gallery", "Gallery"],
                    ["testimonials", "Testimonials"],
                    ["contact", "Contact"],
                    ["booking", "Booking"],
                    ["pricing", "Pricing"],
                    ["faq", "FAQ"],
                  ] as const
                ).map(([v, label]) => (
                  <ToggleChip
                    key={v}
                    active={data.pages.includes(v)}
                    onClick={() => togglePage(v)}
                  >
                    {label}
                  </ToggleChip>
                ))}
              </div>
            </div>
            <div>
              <Label>One-page or multi-page?</Label>
              <div className="mt-2 flex flex-col gap-2">
                {(
                  [
                    ["one-page", "One-page"],
                    ["multi-page", "Multi-page"],
                  ] as const
                ).map(([v, label]) => (
                  <label
                    key={v}
                    className="flex cursor-pointer items-center gap-2 text-sm"
                  >
                    <input
                      type="radio"
                      name="siteStructure"
                      checked={data.siteStructure === v}
                      onChange={() => patch({ siteStructure: v })}
                      className="size-4 accent-foreground"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
          </div>
        );
      case 7:
        return (
          <div className="space-y-3">
            <Label>Do you need:</Label>
            <div className="flex flex-col gap-2 pt-1">
              {(
                [
                  ["booking", "Booking system"],
                  ["payments", "Payments"],
                  ["ecommerce", "Ecommerce"],
                  ["live-chat", "Live chat"],
                  ["whatsapp", "WhatsApp"],
                  ["forms", "Forms"],
                  ["blog", "Blog"],
                  ["gallery", "Gallery"],
                  ["reviews", "Reviews"],
                ] as const
              ).map(([v, label]) => (
                <label
                  key={v}
                  className="flex cursor-pointer items-center gap-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={data.features.includes(v)}
                    onChange={() => toggleFeature(v)}
                    className="size-4 rounded border-border accent-foreground"
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>
        );
      case 8:
        return (
          <div className="space-y-6">
            <div>
              <Label>What contact methods?</Label>
              <div className="mt-2 flex flex-wrap gap-2">
                {(
                  [
                    ["phone", "Phone"],
                    ["email", "Email"],
                    ["form", "Form"],
                    ["whatsapp", "WhatsApp"],
                    ["address", "Address"],
                  ] as const
                ).map(([v, label]) => (
                  <ToggleChip
                    key={v}
                    active={data.contactMethods.includes(v)}
                    onClick={() => toggleContact(v)}
                  >
                    {label}
                  </ToggleChip>
                ))}
              </div>
            </div>
            <div>
              <Label>What should the form collect?</Label>
              <textarea
                className={cn(fieldClass(), "min-h-[80px] resize-y")}
                placeholder="e.g. name, email, project type…"
                value={data.formCollect}
                onChange={(e) => patch({ formCollect: e.target.value })}
              />
            </div>
            <div>
              <Label>Your email (for follow-up)</Label>
              <input
                className={fieldClass()}
                type="email"
                autoComplete="email"
                value={data.contactEmail}
                onChange={(e) => patch({ contactEmail: e.target.value })}
              />
            </div>
          </div>
        );
      case 9:
        return (
          <div className="space-y-6">
            <div>
              <Label>Do you want:</Label>
              <div className="mt-2 flex flex-col gap-2">
                {(
                  [
                    ["desktop", "Desktop mockup"],
                    ["mobile", "Mobile mockup"],
                    ["both", "Both"],
                  ] as const
                ).map(([v, label]) => (
                  <label
                    key={v}
                    className="flex cursor-pointer items-center gap-2 text-sm"
                  >
                    <input
                      type="radio"
                      name="previewKind"
                      checked={data.previewKind === v}
                      onChange={() => patch({ previewKind: v as PreviewKind })}
                      className="size-4 accent-foreground"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <Label>Do you want the preview before we build?</Label>
              <div className="mt-2">
                <YesNo
                  value={data.previewBeforeBuild}
                  onChange={(v) => patch({ previewBeforeBuild: v })}
                />
              </div>
            </div>
          </div>
        );
      case 10:
        return (
          <div className="space-y-5">
            <div>
              <Label>Anything you definitely want included?</Label>
              <textarea
                className={cn(fieldClass(), "min-h-[100px] resize-y")}
                value={data.mustInclude}
                onChange={(e) => patch({ mustInclude: e.target.value })}
              />
            </div>
            <div>
              <Label>Anything you want avoided?</Label>
              <textarea
                className={cn(fieldClass(), "min-h-[100px] resize-y")}
                value={data.mustAvoid}
                onChange={(e) => patch({ mustAvoid: e.target.value })}
              />
            </div>
          </div>
        );
      default:
        return null;
    }
  })();

  const handleSubmit = () => {
    try {
      sessionStorage.removeItem(BRIEF_IDEA_STORAGE_KEY);
      sessionStorage.setItem(BRIEF_PAYLOAD_STORAGE_KEY, JSON.stringify(data));
    } catch {
      /* ignore private mode */
    }
    void fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      keepalive: true,
    }).catch(() => {
      /* non-blocking */
    });
    const go = () => router.push("/brief/mockups");
    if (
      typeof document !== "undefined" &&
      typeof document.startViewTransition === "function"
    ) {
      document.startViewTransition(go);
    } else {
      go();
    }
  };

  if (!hydrated) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
        Loading…
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card shadow">
      <div className="border-b border-border px-5 py-4 md:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Clarifying brief
            </p>
            <h1 className="mt-1 font-light text-xl tracking-tight md:text-2xl">
              Part 1 — questions
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Step {step + 1} of {TOTAL_STEPS}: {STEP_LABELS[step]}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="font-normal"
              onClick={() => {
                setNicheApplyError(null);
                setNichePickerOpen(true);
              }}
            >
              Autofill (Choose Niche)
            </Button>
            <Link
              href="/#brief"
              className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              Back to idea
            </Link>
          </div>
        </div>
        <div
          className="mt-4 h-1 w-full overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuenow={step + 1}
          aria-valuemin={1}
          aria-valuemax={TOTAL_STEPS}
        >
          <div
            className="h-full bg-foreground transition-[width] duration-300 ease-out"
            style={{
              width: `${((step + 1) / TOTAL_STEPS) * 100}%`,
            }}
          />
        </div>
      </div>

      <div className="px-5 py-6 md:px-6 md:py-8">{stepBody}</div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4 md:px-6">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
        >
          Back
        </Button>
        {step < TOTAL_STEPS - 1 ? (
          <Button type="button" size="sm" onClick={() => setStep((s) => s + 1)}>
            Continue
          </Button>
        ) : (
          <Button type="button" size="sm" onClick={handleSubmit}>
            Submit brief
          </Button>
        )}
      </div>

      <NichePickerModal
        open={nichePickerOpen}
        onClose={() => {
          if (!nicheLoadingSlug) setNichePickerOpen(false);
        }}
        onPick={(slug) => {
          void applyNicheSlug(slug);
        }}
        loadingSlug={nicheLoadingSlug}
        applyError={nicheApplyError}
      />
    </div>
  );
}
