"use client";

import {
  Building2,
  Globe,
  MapPin,
  Megaphone,
  Tags,
  UserRound,
  Wand2,
  type LucideIcon,
} from "lucide-react";
import {
  FaAward,
  FaCalendarCheck,
  FaComments,
  FaRobot,
  FaCartShopping,
  FaUsers,
} from "react-icons/fa6";
import type { IconType } from "react-icons";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  isValidElement,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ComponentType,
} from "react";

import { MockupGenerationAgentPanel } from "@/components/mockup-generation-agent-panel";
import { NichePickerModal } from "@/components/niche-picker-modal";
import { consumeGenerationStream } from "@/lib/generation-stream";
import { Button } from "@/components/ui/button";
import {
  COMPETITOR_RESEARCH_RESULT_KEY,
  CONTENT_GOAL_AI,
  normalizeCompetitorResearchEvidence,
  POSTING_CAPACITY_AI,
  type CompetitorResearchEvidence,
  type CompetitorResearchIntakeDraft,
  type CompetitorResearchInput,
  type CompetitorResearchResult,
} from "@/lib/competitor-research";
import { nichePrefillToCompetitorResearchForm } from "@/lib/niche-json-to-tool-forms";
import { cn } from "@/lib/utils";

const RESEARCH_STEPS = [
  { title: "Load niche context" },
  { title: "Map likely competitors" },
  { title: "Extract content patterns" },
  { title: "Build pillars & weekly plan" },
  { title: "Draft publish angles" },
] as const;

const INTAKE_STEPS = [
  { title: "Read business brief" },
  { title: "Scan public pages" },
  { title: "Draft offer & audience" },
  { title: "Fill editable fields" },
] as const;

const FINAL_HOLD_MS = 700;
const INTAKE_HOLD_MS = 650;

const FORM_STEPS = [
  { id: "business", label: "Business" },
  { id: "content", label: "Content ops" },
  { id: "offer", label: "Offer & audience" },
] as const;

const GOAL_OPTIONS: {
  id: string;
  label: string;
  Icon: IconType;
}[] = [
  { id: CONTENT_GOAL_AI, label: "AI picks goal", Icon: FaRobot },
  { id: "leads", label: "Leads / DMs", Icon: FaComments },
  { id: "bookings", label: "Bookings", Icon: FaCalendarCheck },
  { id: "sales", label: "Sales", Icon: FaCartShopping },
  { id: "authority", label: "Authority", Icon: FaAward },
  { id: "recruiting", label: "Recruiting", Icon: FaUsers },
];

const CAPACITY_OPTIONS = [
  {
    id: POSTING_CAPACITY_AI,
    label: "AI picks optimal",
  },
  { id: "2–3 videos / week", label: "2–3 / week" },
  { id: "4–5 videos / week", label: "4–5 / week" },
  { id: "1 video / day", label: "1 / day" },
  { id: "3+ videos / day", label: "3+ / day" },
] as const;

function BrandIcon({
  className,
  children,
  viewBox = "0 0 24 24",
}: {
  className?: string;
  children: React.ReactNode;
  viewBox?: string;
}) {
  return (
    <svg
      viewBox={viewBox}
      fill="currentColor"
      aria-hidden
      className={cn("size-3.5 shrink-0", className)}
    >
      {children}
    </svg>
  );
}

function InstagramBrandIcon({ className }: { className?: string }) {
  return (
    <BrandIcon className={className}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zm5 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm4.75-2.25a1.05 1.05 0 1 0 0 2.1 1.05 1.05 0 0 0 0-2.1z"
      />
    </BrandIcon>
  );
}

function TikTokBrandIcon({ className }: { className?: string }) {
  return (
    <BrandIcon className={className}>
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15.3a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.83a8.18 8.18 0 0 0 4.76 1.52V6.9a4.85 4.85 0 0 1-1-.21z" />
    </BrandIcon>
  );
}

function YouTubeBrandIcon({ className }: { className?: string }) {
  return (
    <BrandIcon className={className}>
      <path d="M23.5 6.19a3.02 3.02 0 0 0-2.12-2.14C19.54 3.55 12 3.55 12 3.55s-7.54 0-9.38.5A3.02 3.02 0 0 0 .5 6.19 31.6 31.6 0 0 0 0 12a31.6 31.6 0 0 0 .5 5.81 3.02 3.02 0 0 0 2.12 2.14c1.84.5 9.38.5 9.38.5s7.54 0 9.38-.5a3.02 3.02 0 0 0 2.12-2.14A31.6 31.6 0 0 0 24 12a31.6 31.6 0 0 0-.5-5.81zM9.75 15.02V8.98L15.5 12l-5.75 3.02z" />
    </BrandIcon>
  );
}

function XBrandIcon({ className }: { className?: string }) {
  return (
    <BrandIcon className={className}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.727-8.835L1.254 2.25H8.08l4.253 5.622L18.244 2.25zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77z" />
    </BrandIcon>
  );
}

function LinkedInBrandIcon({ className }: { className?: string }) {
  return (
    <BrandIcon className={className}>
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.125 2.062 2.062 0 0 1 0 4.125zM7.119 20.452H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </BrandIcon>
  );
}

function TelegramBrandIcon({ className }: { className?: string }) {
  return (
    <BrandIcon className={className}>
      <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
    </BrandIcon>
  );
}

const PLATFORM_OPTIONS = [
  {
    id: "Instagram",
    label: "Instagram",
    Icon: InstagramBrandIcon,
    iconOnly: false,
  },
  { id: "TikTok", label: "TikTok", Icon: TikTokBrandIcon, iconOnly: false },
  { id: "YouTube", label: "YouTube", Icon: YouTubeBrandIcon, iconOnly: false },
  {
    id: "LinkedIn",
    label: "LinkedIn",
    Icon: LinkedInBrandIcon,
    iconOnly: false,
  },
  { id: "X", label: "X", Icon: XBrandIcon, iconOnly: true },
  {
    id: "Telegram",
    label: "Telegram",
    Icon: TelegramBrandIcon,
    iconOnly: false,
  },
] as const;

const emptyForm: CompetitorResearchInput = {
  businessName: "",
  niche: "",
  nicheSlug: "",
  location: "",
  website: "",
  knownCompetitors: "",
  platforms: "Instagram, TikTok, YouTube",
  primaryOffer: "",
  idealCustomer: "",
  customerProblem: "",
  uniqueAdvantage: "",
  contentGoal: CONTENT_GOAL_AI,
  postingCapacity: POSTING_CAPACITY_AI,
  brandVoice: "",
  socialLinks: {
    instagram: "",
    tiktok: "",
    youtube: "",
    x: "",
    linkedin: "",
    telegram: "",
  },
};

const SOCIAL_URL_FIELDS = [
  {
    platformId: "Instagram",
    key: "instagram",
    label: "Instagram profile URL",
    placeholder: "https://instagram.com/yourbrand",
    Icon: InstagramBrandIcon,
  },
  {
    platformId: "TikTok",
    key: "tiktok",
    label: "TikTok profile URL",
    placeholder: "https://tiktok.com/@yourbrand",
    Icon: TikTokBrandIcon,
  },
  {
    platformId: "YouTube",
    key: "youtube",
    label: "YouTube channel URL",
    placeholder: "https://youtube.com/@yourbrand",
    Icon: YouTubeBrandIcon,
  },
  {
    platformId: "LinkedIn",
    key: "linkedin",
    label: "LinkedIn page URL",
    placeholder: "https://linkedin.com/company/yourbrand",
    Icon: LinkedInBrandIcon,
  },
  {
    platformId: "X",
    key: "x",
    label: "X profile URL",
    placeholder: "https://x.com/yourbrand",
    Icon: XBrandIcon,
  },
  {
    platformId: "Telegram",
    key: "telegram",
    label: "Telegram channel / community URL",
    placeholder: "https://t.me/yourchannel",
    Icon: TelegramBrandIcon,
  },
] as const;

function parsePlatforms(value: string | undefined) {
  return (value ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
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

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="mt-1 text-xs text-muted-foreground">{children}</p>;
}

function IconFieldShell({
  icon,
  disabled,
  children,
}: {
  icon: LucideIcon | ComponentType<{ className?: string }> | React.ReactNode;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  let iconNode: React.ReactNode;
  if (isValidElement(icon)) {
    iconNode = icon;
  } else {
    const Icon = icon as ComponentType<{
      className?: string;
      strokeWidth?: number;
    }>;
    iconNode = <Icon className="size-4" strokeWidth={2} />;
  }

  return (
    <div
      className={cn(
        "mt-1.5 flex items-center rounded-lg border border-border bg-background transition-[border-color,box-shadow]",
        "focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/40",
        disabled && "opacity-50",
      )}
    >
      <span
        className="flex shrink-0 items-center justify-center self-stretch border-r border-border px-3 text-muted-foreground"
        aria-hidden
      >
        {iconNode}
      </span>
      {children}
    </div>
  );
}

function IconInput({
  icon,
  className,
  disabled,
  ...props
}: ComponentProps<"input"> & {
  icon: LucideIcon | ComponentType<{ className?: string }> | React.ReactNode;
}) {
  return (
    <IconFieldShell icon={icon} disabled={disabled}>
      <input
        className={cn(
          "min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-foreground outline-none",
          "placeholder:text-muted-foreground disabled:cursor-not-allowed",
          className,
        )}
        disabled={disabled}
        {...props}
      />
    </IconFieldShell>
  );
}

function TextArea({
  className,
  ...props
}: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "mt-1.5 min-h-[88px] w-full resize-y rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none",
        "placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40",
        "disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

function ToggleChip({
  active,
  onClick,
  disabled,
  className,
  children,
  ...props
}: {
  active: boolean;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
} & Omit<ComponentProps<"button">, "onClick" | "disabled" | "children" | "type">) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors md:text-[13px]",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-foreground hover:bg-muted/60",
        disabled && "pointer-events-none opacity-50",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function CompetitorResearchTool() {
  const router = useRouter();
  const [form, setForm] = useState<CompetitorResearchInput>(emptyForm);
  const [step, setStep] = useState(0);
  const [niches, setNiches] = useState<{ slug: string; label: string }[]>([]);
  const [nicheQuery, setNicheQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [intakeLoading, setIntakeLoading] = useState(false);
  const [intakeJustFilled, setIntakeJustFilled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completedCount, setCompletedCount] = useState(0);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [apiDone, setApiDone] = useState(false);
  const [progressPercent, setProgressPercent] = useState<number | null>(null);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);
  const [nichePickerOpen, setNichePickerOpen] = useState(false);
  const [nicheLoadingSlug, setNicheLoadingSlug] = useState<string | null>(null);
  const [nicheApplyError, setNicheApplyError] = useState<string | null>(null);
  const resultRef = useRef<CompetitorResearchResult | null>(null);
  const evidenceRef = useRef<CompetitorResearchEvidence | null>(null);
  const navigatedRef = useRef(false);
  const formSnapshotRef = useRef(form);

  async function applyNicheSlug(slug: string, label?: string) {
    setNicheApplyError(null);
    setNicheLoadingSlug(slug);
    try {
      const r = await fetch(`/api/niches/${encodeURIComponent(slug)}`);
      if (!r.ok) throw new Error("bad response");
      const json: unknown = await r.json();
      const next = nichePrefillToCompetitorResearchForm(
        json,
        formSnapshotRef.current,
        slug,
      );
      setForm(next);
      setNicheQuery(next.niche || label?.trim() || "");
      setError(null);
      setStep(0);
      setNichePickerOpen(false);
    } catch {
      setNicheApplyError("Could not load that niche. Try again.");
    } finally {
      setNicheLoadingSlug(null);
    }
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/niches");
        const data = (await res.json()) as {
          niches?: { slug: string; label: string }[];
        };
        if (!cancelled && data.niches) setNiches(data.niches);
      } catch {
        /* optional */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!intakeJustFilled) return;
    const t = window.setTimeout(() => setIntakeJustFilled(false), 2800);
    return () => window.clearTimeout(t);
  }, [intakeJustFilled]);

  const selectedPlatforms = useMemo(
    () => new Set(parsePlatforms(form.platforms)),
    [form.platforms],
  );

  const nicheSuggestions = useMemo(() => {
    const q = nicheQuery.trim().toLowerCase() || form.niche.trim().toLowerCase();
    if (!q || q.length < 2) return [];
    return niches
      .filter(
        (n) =>
          n.label.toLowerCase().includes(q) ||
          n.slug.includes(q.replace(/\s+/g, "-")),
      )
      .slice(0, 8);
  }, [niches, nicheQuery, form.niche]);

  const offerFilled =
    (form.primaryOffer ?? "").trim().length > 3 &&
    (form.idealCustomer ?? "").trim().length > 3 &&
    (form.customerProblem ?? "").trim().length > 3;

  const stepValid = (() => {
    if (step === 0) {
      return (
        form.businessName.trim().length > 1 &&
        form.niche.trim().length > 1 &&
        form.location.trim().length > 1
      );
    }
    if (step === 1) {
      return selectedPlatforms.size > 0;
    }
    return offerFilled;
  })();

  const canSubmit =
    form.businessName.trim().length > 1 &&
    form.niche.trim().length > 1 &&
    form.location.trim().length > 1 &&
    offerFilled &&
    selectedPlatforms.size > 0 &&
    !loading &&
    !intakeLoading;

  const update = <K extends keyof CompetitorResearchInput>(
    key: K,
    value: CompetitorResearchInput[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const updateSocialLink = (
    key: keyof NonNullable<CompetitorResearchInput["socialLinks"]>,
    value: string,
  ) => {
    setForm((prev) => ({
      ...prev,
      socialLinks: { ...prev.socialLinks, [key]: value },
    }));
  };

  const togglePlatform = (platform: string) => {
    const next = new Set(selectedPlatforms);
    if (next.has(platform)) next.delete(platform);
    else next.add(platform);
    update(
      "platforms",
      PLATFORM_OPTIONS.filter((p) => next.has(p.id))
        .map((p) => p.id)
        .join(", "),
    );
  };

  const fillOfferWithAi = async () => {
    setError(null);
    setIntakeJustFilled(false);
    setIntakeLoading(true);
    setCompletedCount(0);
    setActiveStepIndex(0);
    setProgressPercent(0);
    setProgressLabel("Starting…");
    try {
      const res = await fetch("/api/competitor-research/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("text/event-stream")) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(data?.error || "Could not draft offer & audience.");
      }

      const { result: draft } =
        await consumeGenerationStream<CompetitorResearchIntakeDraft>(res, {
          onProgress: (p) => {
            setProgressPercent(p.percent);
            setProgressLabel(p.label);
            setActiveStepIndex(p.stepIndex);
            setCompletedCount(p.completedCount);
          },
        });

      setForm((prev) => ({
        ...prev,
        primaryOffer: draft.primaryOffer,
        idealCustomer: draft.idealCustomer,
        customerProblem: draft.customerProblem,
        uniqueAdvantage: draft.uniqueAdvantage,
        contentGoal: draft.contentGoal,
        brandVoice: draft.brandVoice,
      }));
      setProgressPercent(100);
      setProgressLabel("Draft ready");
      setCompletedCount(INTAKE_STEPS.length);
      setActiveStepIndex(INTAKE_STEPS.length - 1);
      setIntakeJustFilled(true);
      window.setTimeout(() => {
        setIntakeLoading(false);
        setProgressPercent(null);
        setProgressLabel(null);
      }, INTAKE_HOLD_MS);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setIntakeLoading(false);
      setProgressPercent(null);
      setProgressLabel(null);
      setCompletedCount(0);
      setActiveStepIndex(0);
    }
  };

  const goToResults = () => {
    const result = resultRef.current;
    if (!result || navigatedRef.current) return;
    navigatedRef.current = true;
    try {
      sessionStorage.setItem(
        COMPETITOR_RESEARCH_RESULT_KEY,
        JSON.stringify({
          form: formSnapshotRef.current,
          result,
          evidence: evidenceRef.current,
        }),
      );
    } catch {
      /* ignore */
    }
    const go = () => router.push("/tools/competitor-research/results");
    if (
      typeof document !== "undefined" &&
      typeof document.startViewTransition === "function"
    ) {
      document.startViewTransition(go);
    } else {
      go();
    }
  };

  useEffect(() => {
    if (!loading || !apiDone) return;
    if (!resultRef.current) return;
    const t = window.setTimeout(() => {
      goToResults();
    }, FINAL_HOLD_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- navigate once when stream completes
  }, [apiDone, loading]);

  const run = async () => {
    if (!canSubmit) return;
    formSnapshotRef.current = form;
    resultRef.current = null;
    evidenceRef.current = null;
    navigatedRef.current = false;
    setApiDone(false);
    setCompletedCount(0);
    setActiveStepIndex(0);
    setProgressPercent(0);
    setProgressLabel("Starting…");
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/competitor-research", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify(form),
      });

      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("text/event-stream")) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          data?.error || "Could not run competitor research.",
        );
      }

      const { result, meta } =
        await consumeGenerationStream<CompetitorResearchResult>(res, {
          onProgress: (p) => {
            setProgressPercent(p.percent);
            setProgressLabel(p.label);
            setActiveStepIndex(p.stepIndex);
            setCompletedCount(p.completedCount);
          },
        });

      const evidence = normalizeCompetitorResearchEvidence(
        (meta as { evidence?: unknown } | undefined)?.evidence,
      );

      resultRef.current = result;
      evidenceRef.current = evidence;
      setProgressPercent(100);
      setProgressLabel("Complete");
      setCompletedCount(RESEARCH_STEPS.length);
      setActiveStepIndex(RESEARCH_STEPS.length - 1);
      setApiDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setLoading(false);
      setCompletedCount(0);
      setActiveStepIndex(0);
      setProgressPercent(null);
      setProgressLabel(null);
      setApiDone(false);
      resultRef.current = null;
      evidenceRef.current = null;
    }
  };

  if (loading) {
    return (
      <div
        className={cn(
          "mx-auto flex w-full max-w-2xl flex-col",
          "animate-in fade-in slide-in-from-bottom-8 fill-mode-both duration-500 ease-out",
          "motion-reduce:animate-none motion-reduce:opacity-100 motion-reduce:[transform:none]",
        )}
      >
        <div className="mb-6">
          <Link
            href="/tools"
            className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            ← All tools
          </Link>
        </div>
        <div className="flex min-h-[min(520px,calc(100dvh-8rem))] flex-col items-center justify-center gap-6 py-8">
          <MockupGenerationAgentPanel
            mode="generating"
            steps={RESEARCH_STEPS}
            jobHeadline="Build content strategy"
            statusBusyLabel="Researching"
            agentTitle="Research Agent"
            previewFile={`${form.businessName.trim().toLowerCase().replace(/\s+/g, "-") || "brief"}.strategy.json`}
            modelLabel="Claude Opus 5.5"
            providerLabel="Anthropic"
            framesLabel={`${RESEARCH_STEPS.length} passes`}
            qualityLabel="structured"
            navTabs={[
              { id: "intake", label: "Intake" },
              { id: "scan", label: "Scan" },
              { id: "report", label: "Report", active: true },
            ]}
            closeHref="/tools"
            activeStepIndex={activeStepIndex}
            completedCount={completedCount}
            progressPercent={progressPercent}
            progressLabel={progressLabel}
          />
          <p className="max-w-sm text-center text-xs text-muted-foreground">
            Building a printable strategy for{" "}
            <span className="text-foreground">
              {form.businessName.trim() || "your business"}
            </span>
            . Progress only moves when a real step finishes.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-8">
      <div className="space-y-2">
        <Link
          href="/tools"
          className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          ← All tools
        </Link>
      </div>

      <form
        className="rounded-xl border border-border bg-card shadow"
        onSubmit={(e) => {
          e.preventDefault();
          if (step < FORM_STEPS.length - 1) {
            if (stepValid) setStep((s) => s + 1);
            return;
          }
          void run();
        }}
      >
        <div className="border-b border-border px-5 py-4 md:px-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Free tool
              </p>
              <h1 className="mt-1 text-xl font-light tracking-tight md:text-2xl">
                Competitor Research
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="font-normal"
                disabled={loading || intakeLoading}
                onClick={() => {
                  setNicheApplyError(null);
                  setNichePickerOpen(true);
                }}
              >
                Autofill (Choose Niche)
              </Button>
              <span className="rounded-full border border-border bg-card px-3 py-1 text-[11px] tracking-wide text-muted-foreground uppercase">
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  Live
                </span>
                {" · ~1 min"}
              </span>
            </div>
          </div>

          <nav aria-label="Intake steps" className="mt-7">
            <ol className="grid grid-cols-3 gap-0 border-b border-border">
              {FORM_STEPS.map((s, i) => {
                const active = i === step;
                const done = i < step;
                const locked = i > step;
                return (
                  <li key={s.id} className="min-w-0">
                    <button
                      type="button"
                      disabled={locked}
                      aria-current={active ? "step" : undefined}
                      onClick={() => {
                        if (i <= step) setStep(i);
                      }}
                      className={cn(
                        "relative flex w-full flex-col items-start gap-1 pb-3 pr-3 text-left transition-colors",
                        locked && "cursor-not-allowed",
                        !locked && !active && "hover:text-foreground",
                      )}
                    >
                      <span
                        className={cn(
                          "font-mono text-[10px] tracking-[0.2em] transition-colors",
                          active
                            ? "text-foreground"
                            : done
                              ? "text-muted-foreground"
                              : "text-muted-foreground/50",
                        )}
                      >
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span
                        className={cn(
                          "truncate text-[13px] tracking-tight transition-colors md:text-sm",
                          active
                            ? "text-foreground"
                            : done
                              ? "text-muted-foreground"
                              : "text-muted-foreground/50",
                        )}
                      >
                        {s.label}
                      </span>
                      <span
                        aria-hidden
                        className={cn(
                          "absolute inset-x-0 bottom-0 h-px transition-all duration-300",
                          active
                            ? "bg-primary"
                            : done
                              ? "bg-border"
                              : "bg-transparent",
                        )}
                      />
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        </div>

        <div className="space-y-5 px-5 py-6 md:px-6 md:py-8">
          {step === 0 ? (
            <>
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <Label>What is your business name?</Label>
                  <IconInput
                    icon={Building2}
                    value={form.businessName}
                    onChange={(e) => update("businessName", e.target.value)}
                    placeholder="Maison Aurelle"
                    disabled={loading}
                    autoComplete="organization"
                    required
                  />
                </div>

                <div>
                  <Label>Where is your market located?</Label>
                  <IconInput
                    icon={MapPin}
                    value={form.location}
                    onChange={(e) => update("location", e.target.value)}
                    placeholder="Dubai, UAE"
                    disabled={loading}
                    required
                  />
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label>What industry / niche are you in?</Label>
                  {form.nicheSlug ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium tracking-wide text-emerald-700 uppercase dark:text-emerald-400">
                      Pack linked
                      <button
                        type="button"
                        className="rounded-full text-emerald-700/70 hover:text-emerald-800 dark:text-emerald-400/70 dark:hover:text-emerald-300"
                        aria-label="Unlink niche pack"
                        onClick={() => {
                          update("nicheSlug", "");
                        }}
                      >
                        ×
                      </button>
                    </span>
                  ) : null}
                </div>
                <IconInput
                  icon={Tags}
                  value={form.niche}
                  onChange={(e) => {
                    update("niche", e.target.value);
                    update("nicheSlug", "");
                    setNicheQuery(e.target.value);
                  }}
                  placeholder="Luxury watch dealer"
                  disabled={loading}
                  required
                />
                <Hint>
                  Pick a niche pack when possible - keeps strategy consistent
                  across thousands of businesses.
                </Hint>
                {nicheSuggestions.length && !form.nicheSlug ? (
                  <ul className="mt-2 max-h-40 overflow-auto rounded-lg border border-border bg-background">
                    {nicheSuggestions.map((n) => (
                      <li key={n.slug}>
                        <button
                          type="button"
                          className="flex w-full items-center px-3 py-2 text-left text-sm hover:bg-muted/60"
                          onClick={() => {
                            update("niche", n.label);
                            update("nicheSlug", n.slug);
                            setNicheQuery(n.label);
                          }}
                        >
                          <span>{n.label}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>

              <div>
                <Label>Website (URL)</Label>
                <Hint>
                  Public site, landing page, or link-in-bio. We fetch it to
                  ground the brief in real copy.
                </Hint>
                <IconInput
                  icon={Globe}
                  type="url"
                  value={form.website ?? ""}
                  onChange={(e) => update("website", e.target.value)}
                  placeholder="https://"
                  disabled={loading}
                />
              </div>
            </>
          ) : null}

          {step === 1 ? (
            <>
              <div>
                <Label>Priority platforms</Label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {PLATFORM_OPTIONS.map((platform) => {
                    const active = selectedPlatforms.has(platform.id);
                    const Icon = platform.Icon;
                    return (
                      <ToggleChip
                        key={platform.id}
                        active={active}
                        onClick={() => togglePlatform(platform.id)}
                        disabled={loading || intakeLoading}
                        aria-label={platform.label}
                        className={cn(
                          platform.iconOnly && "justify-center px-2.5",
                        )}
                      >
                        <Icon
                          className={
                            active
                              ? "text-background/80"
                              : "text-muted-foreground"
                          }
                        />
                        {platform.iconOnly ? null : (
                          <span>{platform.label}</span>
                        )}
                      </ToggleChip>
                    );
                  })}
                </div>
              </div>

              <div>
                <Label>Posting capacity</Label>
                <Hint>
                  Fix a volume you can sustain, or let AI recommend the optimal
                  cadence later in the strategy.
                </Hint>
                <div className="mt-2 flex flex-wrap gap-2">
                  {CAPACITY_OPTIONS.map((c) => (
                    <ToggleChip
                      key={c.id}
                      active={form.postingCapacity === c.id}
                      onClick={() => update("postingCapacity", c.id)}
                      disabled={loading || intakeLoading}
                    >
                      {c.label}
                    </ToggleChip>
                  ))}
                </div>
              </div>

              {SOCIAL_URL_FIELDS.some((f) =>
                selectedPlatforms.has(f.platformId),
              ) ? (
                <div className="space-y-4">
                  <div>
                    <Label>Your pages (optional)</Label>
                    <Hint>
                      Paste public profile / channel URLs. We pull YouTube RSS,
                      Telegram previews, site copy, and Instagram posts + reels
                      (metrics, captions). Top IG videos with downloadable
                      media get transcribed + frame-read so strategy isn’t
                      metrics-only.
                    </Hint>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {SOCIAL_URL_FIELDS.filter((f) =>
                      selectedPlatforms.has(f.platformId),
                    ).map((f) => {
                      const Brand = f.Icon;
                      return (
                        <div key={f.key}>
                          <Label className="text-muted-foreground">
                            {f.label}
                          </Label>
                          <IconInput
                            icon={<Brand className="size-4" />}
                            type="url"
                            value={form.socialLinks?.[f.key] ?? ""}
                            onChange={(e) =>
                              updateSocialLink(f.key, e.target.value)
                            }
                            placeholder={f.placeholder}
                            disabled={loading || intakeLoading}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div>
                <Label>Known competitors (optional)</Label>
                <TextArea
                  value={form.knownCompetitors ?? ""}
                  onChange={(e) => update("knownCompetitors", e.target.value)}
                  placeholder="Accounts, brands, or local shops you already watch"
                  disabled={loading || intakeLoading}
                />
              </div>
            </>
          ) : null}

          {step === 2 ? (
            <>
              {intakeLoading ? (
                <div
                  className={cn(
                    "overflow-hidden rounded-lg border border-border bg-muted/20",
                    "animate-in fade-in zoom-in-95 duration-300",
                  )}
                >
                  <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">
                        Drafting offer & audience
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {progressLabel || "Working…"}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-sm tabular-nums text-foreground">
                      {typeof progressPercent === "number"
                        ? `${Math.round(progressPercent)}%`
                        : "-"}
                    </span>
                  </div>
                  <div className="h-1 bg-muted">
                    <div
                      className="h-full bg-emerald-500 transition-[width] duration-500 ease-out"
                      style={{
                        width: `${typeof progressPercent === "number" ? progressPercent : 4}%`,
                      }}
                    />
                  </div>
                  <ol className="divide-y divide-border">
                    {INTAKE_STEPS.map((s, i) => {
                      const done = i < completedCount;
                      const active =
                        !done &&
                        i === Math.min(activeStepIndex, INTAKE_STEPS.length - 1);
                      return (
                        <li
                          key={s.title}
                          className={cn(
                            "flex items-center gap-3 px-4 py-2.5 text-sm",
                            done && "text-foreground",
                            active && "text-foreground",
                            !done && !active && "text-muted-foreground",
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-mono",
                              done &&
                                "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
                              active &&
                                "border-primary/30 bg-primary/5 motion-safe:animate-pulse",
                              !done &&
                                !active &&
                                "border-border text-muted-foreground",
                            )}
                          >
                            {done ? "✓" : String(i + 1)}
                          </span>
                          <span className={cn(active && "font-medium")}>
                            {s.title}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              ) : (
                <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border bg-muted/20 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">
                      Draft offer & audience with AI
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Uses your business + content ops (and niche pack if
                      linked). Edit anything before generating the PDF.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="shrink-0 gap-1.5 font-normal"
                    disabled={
                      loading || intakeLoading || !form.businessName.trim()
                    }
                    onClick={() => void fillOfferWithAi()}
                  >
                    <Wand2 className="size-3.5" aria-hidden />
                    Generate with AI
                  </Button>
                </div>
              )}

              {intakeJustFilled ? (
                <p
                  className={cn(
                    "rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300",
                    "animate-in fade-in slide-in-from-top-2 duration-300",
                  )}
                >
                  Draft loaded - edit anything before you generate the PDF.
                </p>
              ) : null}

              <div
                className={cn(
                  "space-y-5 transition-shadow duration-500",
                  intakeJustFilled &&
                    "rounded-xl ring-1 ring-emerald-500/40 ring-offset-2 ring-offset-background",
                )}
              >
                <div>
                  <Label>Primary offer / services</Label>
                  <TextArea
                    value={form.primaryOffer ?? ""}
                    onChange={(e) => update("primaryOffer", e.target.value)}
                    placeholder="What you sell, package, or book people into"
                    disabled={loading || intakeLoading}
                    required
                  />
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <Label>Who is the ideal customer?</Label>
                    <IconInput
                      icon={UserRound}
                      value={form.idealCustomer ?? ""}
                      onChange={(e) => update("idealCustomer", e.target.value)}
                      placeholder="Who buys, and what situation are they in?"
                      disabled={loading || intakeLoading}
                      required
                    />
                  </div>

                  <div>
                    <Label>Brand voice</Label>
                    <IconInput
                      icon={Megaphone}
                      value={form.brandVoice ?? ""}
                      onChange={(e) => update("brandVoice", e.target.value)}
                      placeholder="Quiet luxury, punchy, technical…"
                      disabled={loading || intakeLoading}
                    />
                  </div>
                </div>

                <div>
                  <Label>What problem are they trying to solve?</Label>
                  <TextArea
                    value={form.customerProblem ?? ""}
                    onChange={(e) => update("customerProblem", e.target.value)}
                    placeholder="The pain that makes them search / scroll / DM"
                    disabled={loading || intakeLoading}
                    required
                  />
                </div>

                <div>
                  <Label>Why should they choose you?</Label>
                  <TextArea
                    value={form.uniqueAdvantage ?? ""}
                    onChange={(e) => update("uniqueAdvantage", e.target.value)}
                    placeholder="Proof, process, niche specialty, speed, trust…"
                    disabled={loading || intakeLoading}
                  />
                </div>

                <div>
                  <Label>Primary content goal</Label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {GOAL_OPTIONS.map((g) => {
                      const Icon = g.Icon;
                      const active = form.contentGoal === g.id;
                      return (
                        <ToggleChip
                          key={g.id}
                          active={active}
                          onClick={() => update("contentGoal", g.id)}
                          disabled={loading || intakeLoading}
                        >
                          <Icon
                            className={cn(
                              "size-3.5 shrink-0",
                              active
                                ? "text-primary-foreground/90"
                                : "text-muted-foreground",
                            )}
                            aria-hidden
                          />
                          {g.label}
                        </ToggleChip>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          ) : null}

          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4 md:px-6">
          <p className="text-sm text-muted-foreground dark:text-white">
            <span className="font-medium text-emerald-600 dark:text-emerald-400">
              Free
            </span>
            {" · no account required"}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {step > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loading || intakeLoading}
                onClick={() => setStep((s) => Math.max(0, s - 1))}
              >
                Back
              </Button>
            ) : null}
            {step < FORM_STEPS.length - 1 ? (
              <Button
                type="submit"
                size="sm"
                disabled={!stepValid || intakeLoading}
              >
                Continue
              </Button>
            ) : (
              <Button type="submit" size="sm" disabled={!canSubmit}>
                {loading ? "Researching…" : "Generate strategy PDF"}
              </Button>
            )}
          </div>
        </div>
      </form>

      <NichePickerModal
        open={nichePickerOpen}
        onClose={() => {
          if (!nicheLoadingSlug) setNichePickerOpen(false);
        }}
        onPick={(slug, item) => {
          void applyNicheSlug(slug, item.label);
        }}
        loadingSlug={nicheLoadingSlug}
        applyError={nicheApplyError}
        description="Prefills the intake from our niche library and links the matching niche pack for research."
      />
    </div>
  );
}
