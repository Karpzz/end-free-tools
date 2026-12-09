import type { BriefFormState } from "@/lib/brief-types";
import { cn } from "@/lib/utils";

function dash(s: string | undefined | null): string {
  const t = typeof s === "string" ? s.trim() : "";
  return t.length ? t : "—";
}

function BoolLine({ label, value }: { label: string; value: boolean }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[minmax(10rem,14rem)_1fr] sm:items-start">
      <div className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
        {label}
      </div>
      <div className="text-sm">{value ? "Yes" : "No"}</div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1 sm:grid-cols-[minmax(10rem,14rem)_1fr] sm:items-start">
      <div className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
        {label}
      </div>
      <div className="min-w-0 text-sm text-foreground">{children}</div>
    </div>
  );
}

function Chips({ items }: { items: string[] }) {
  if (!items.length) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((x) => (
        <li
          key={x}
          className="rounded-full border border-border bg-muted/60 px-2.5 py-0.5 font-mono text-[11px] text-foreground"
        >
          {x}
        </li>
      ))}
    </ul>
  );
}

function goalLabel(v: BriefFormState["mainGoal"]): string {
  if (!v) return "—";
  const m: Record<string, string> = {
    leads: "Leads / inquiries",
    appointments: "Book appointments",
    sell: "Sell products or services",
    showcase: "Showcase portfolio / work",
    brand: "Brand presence / credibility",
  };
  return m[v] ?? v;
}

function actionLabel(v: BriefFormState["visitorAction"]): string {
  if (!v) return "—";
  const m: Record<string, string> = {
    call: "Call",
    book: "Book online",
    form: "Contact form",
    buy: "Buy / checkout",
    message: "Message (chat / DM)",
  };
  return m[v] ?? v;
}

function contentPrefLabel(v: BriefFormState["contentPreference"]): string {
  if (!v) return "—";
  const m: Record<string, string> = {
    "write-all": "Client provides copy",
    stock: "Stock imagery preferred",
    generate: "Generate copy & imagery guidance",
  };
  return m[v] ?? v;
}

function previewLabel(v: BriefFormState["previewKind"]): string {
  if (!v) return "—";
  const m: Record<string, string> = {
    desktop: "Desktop mockups",
    mobile: "Mobile mockups",
    both: "Desktop & mobile",
  };
  return m[v] ?? v;
}

function yn(v: "" | "yes" | "no"): string {
  if (v === "yes") return "Yes";
  if (v === "no") return "No";
  return "—";
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-border bg-background/60 p-4 shadow-sm">
      <h3 className="mb-3 border-b border-border pb-2 font-medium text-foreground text-sm">
        {title}
      </h3>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

export function AdminLeadBreakdown({
  payload: p,
}: {
  payload: BriefFormState;
}) {
  return (
    <div className="space-y-4">
      <Section title="Initial idea">
        <Field label="Raw notes">
          <p className="whitespace-pre-wrap leading-relaxed">{dash(p.initialIdea)}</p>
        </Field>
      </Section>

      <Section title="Business info">
        <Field label="Business name">{dash(p.businessName)}</Field>
        <Field label="Industry">{dash(p.industry)}</Field>
        <Field label="One-sentence pitch">
          <p className="whitespace-pre-wrap leading-relaxed">
            {dash(p.businessOneSentence)}
          </p>
        </Field>
        <Field label="Location">{dash(p.businessLocation)}</Field>
        <Field label="Serve areas">
          <Chips items={p.serveAreas} />
        </Field>
        <Field label="Existing website">{dash(p.websiteUrl)}</Field>
        <Field label="Social links">
          <p className="whitespace-pre-wrap">{dash(p.socialLinks)}</p>
        </Field>
      </Section>

      <Section title="Website goal">
        <Field label="Primary goal">{goalLabel(p.mainGoal)}</Field>
        <Field label="Primary visitor action">{actionLabel(p.visitorAction)}</Field>
      </Section>

      <Section title="Target audience">
        <Field label="Ideal customer">
          <p className="whitespace-pre-wrap leading-relaxed">
            {dash(p.idealCustomer)}
          </p>
        </Field>
        <Field label="Age range">{dash(p.ageRange)}</Field>
        <Field label="Gender note">{dash(p.genderNote)}</Field>
        <Field label="Customer type">{dash(p.customerType)}</Field>
        <Field label="Problem / pain">
          <p className="whitespace-pre-wrap leading-relaxed">
            {dash(p.customerProblem)}
          </p>
        </Field>
        <Field label="Why choose them">
          <p className="whitespace-pre-wrap leading-relaxed">
            {dash(p.whyChooseYou)}
          </p>
        </Field>
      </Section>

      <Section title="Brand & style">
        <Field label="Has logo">{yn(p.hasLogo)}</Field>
        <Field label="Brand colors defined">{yn(p.hasBrandColors)}</Field>
        <Field label="Website feel / vibe">
          <Chips items={p.websiteFeel} />
        </Field>
        <Field label="Inspiration sites">
          <p className="whitespace-pre-wrap">{dash(p.inspirationSites)}</p>
        </Field>
        <Field label="What they like (colors, refs, notes)">
          <p className="whitespace-pre-wrap leading-relaxed">
            {dash(p.whatYouLikeAboutSites)}
          </p>
        </Field>
      </Section>

      <Section title="Services / products">
        <Field label="Highlighted service">
          {p.services.find((s) => s.id === p.highlightServiceId)?.name ?? "—"}
        </Field>
        <div className="space-y-2 pt-1">
          <div className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
            All offerings
          </div>
          <div className="space-y-3">
            {p.services.map((s) => {
              const highlighted = s.id === p.highlightServiceId;
              return (
                <div
                  key={s.id}
                  className={cn(
                    "rounded-lg border p-3 text-sm",
                    highlighted
                      ? "border-primary/40 bg-muted/40"
                      : "border-border bg-background/80",
                  )}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">{dash(s.name)}</span>
                    {highlighted ? (
                      <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] text-primary-foreground uppercase tracking-wide">
                        Highlighted
                      </span>
                    ) : null}
                  </div>
                  {s.price?.trim() ? (
                    <p className="mt-1 text-muted-foreground text-xs">
                      Price: {s.price.trim()}
                    </p>
                  ) : null}
                  <p className="mt-2 whitespace-pre-wrap text-muted-foreground text-sm leading-relaxed">
                    {dash(s.description)}
                  </p>
                  <p className="mt-2 font-mono text-[10px] text-muted-foreground">
                    Row id: {s.id}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </Section>

      <Section title="Content">
        <BoolLine label="Has photos" value={p.hasPhotos} />
        <BoolLine label="Has videos" value={p.hasVideos} />
        <BoolLine label="Has testimonials" value={p.hasTestimonials} />
        <BoolLine label="Has reviews" value={p.hasReviews} />
        <Field label="Content preference">{contentPrefLabel(p.contentPreference)}</Field>
      </Section>

      <Section title="Pages & structure">
        <Field label="Site structure">
          {p.siteStructure === "one-page"
            ? "One-page"
            : p.siteStructure === "multi-page"
              ? "Multi-page"
              : "—"}
        </Field>
        <Field label="Pages to include">
          <Chips items={p.pages} />
        </Field>
      </Section>

      <Section title="Features">
        <Field label="Requested features">
          <Chips items={p.features} />
        </Field>
      </Section>

      <Section title="Contact setup">
        <Field label="Contact methods">
          <Chips items={p.contactMethods} />
        </Field>
        <Field label="Contact email">{dash(p.contactEmail)}</Field>
        <Field label="Form fields to collect">
          <pre className="whitespace-pre-wrap rounded-md border border-border bg-muted/30 p-3 font-mono text-[12px] leading-relaxed">
            {dash(p.formCollect)}
          </pre>
        </Field>
      </Section>

      <Section title="Preview / mockups">
        <Field label="Preview format">{previewLabel(p.previewKind)}</Field>
        <Field label="Preview before full build">
          {p.previewBeforeBuild === "yes"
            ? "Yes"
            : p.previewBeforeBuild === "no"
              ? "No"
              : "—"}
        </Field>
      </Section>

      <Section title="Final notes">
        <Field label="Must include">
          <p className="whitespace-pre-wrap leading-relaxed">{dash(p.mustInclude)}</p>
        </Field>
        <Field label="Must avoid">
          <p className="whitespace-pre-wrap leading-relaxed">{dash(p.mustAvoid)}</p>
        </Field>
      </Section>

      <details className="rounded-lg border border-border bg-muted/15 px-4 py-3">
        <summary className="cursor-pointer text-muted-foreground text-xs underline-offset-4 hover:text-foreground hover:underline">
          Raw JSON (export / debug)
        </summary>
        <pre className="mt-3 max-h-[min(45vh,360px)] overflow-auto rounded-lg border border-border bg-background p-3 font-mono text-[11px] leading-relaxed">
          {JSON.stringify(p, null, 2)}
        </pre>
      </details>
    </div>
  );
}
