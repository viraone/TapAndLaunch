import { ArrowRight, CalendarDays, ChevronRight, Clapperboard, Link2, Mail, Mic, Ticket, type LucideIcon } from "lucide-react";
import type { ContactCardBlockConfig } from "@/types/database";
import { EditableText } from "@/components/pwa-runtime/Editable";

const HEADING_FONT = { fontFamily: "var(--font-heading, inherit)" };

const ROW_CLASS =
  "group flex min-h-[4.5rem] w-full items-center gap-3.5 rounded-2xl border bg-foreground/[0.04] p-3.5 text-left transition hover:bg-foreground/[0.08] active:scale-[0.99]";

const ROW_TITLE_CLASS = "block text-base font-semibold leading-snug";
const ROW_NOTE_CLASS = "block text-sm text-muted-foreground";

/** The icons a quick link can name; anything else gets a plain link icon. */
const LINK_ICONS: Record<string, LucideIcon> = { mic: Mic, tape: Clapperboard, calendar: CalendarDays, ticket: Ticket, mail: Mail };

/** Instagram's own logo: the white camera on its gradient tile, drawn here (the icon library carries no brand icons). */
function InstagramLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="contact-card-ig" cx="0.3" cy="1.07" r="1.3">
          <stop offset="0" stopColor="#fdf497" />
          <stop offset="0.05" stopColor="#fdf497" />
          <stop offset="0.45" stopColor="#fd5949" />
          <stop offset="0.6" stopColor="#d6249f" />
          <stop offset="0.9" stopColor="#285aeb" />
        </radialGradient>
      </defs>
      <rect width="24" height="24" rx="6" fill="url(#contact-card-ig)" />
      <rect x="5" y="5" width="14" height="14" rx="4" fill="none" stroke="#fff" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="3.3" fill="none" stroke="#fff" strokeWidth="1.6" />
      <circle cx="16.1" cy="7.9" r="1" fill="#fff" />
    </svg>
  );
}

/** Only an http or https address ever becomes the message row's link. */
export function contactCardHref(url: string | undefined): string | undefined {
  const trimmed = url?.trim();
  return trimmed && /^https?:\/\//i.test(trimmed) ? trimmed : undefined;
}

/** A quick link's `page` is an app page name, or a full web address that opens in a new tab. */
export function quickLinkTarget(page: string | undefined): { href: string; external: boolean } {
  const trimmed = (page ?? "").trim();
  return /^https?:\/\//i.test(trimmed) ? { href: trimmed, external: true } : { href: `/${trimmed}`, external: false };
}

export function visibleContactLinks(links: ContactCardBlockConfig["links"], live: boolean): NonNullable<ContactCardBlockConfig["links"]> {
  if (!links) return [];
  if (!live) return links;
  return links.filter((link) => link.label?.trim() && link.page?.trim());
}

function LinkGroup({
  titleKey,
  linksKey,
  title,
  placeholder,
  links,
  live,
}: {
  titleKey: "links_title" | "audience_title";
  linksKey: "links" | "audience_links";
  title: string | undefined;
  placeholder: string;
  links: NonNullable<ContactCardBlockConfig["links"]>;
  live: boolean;
}) {
  return (
    <div className="space-y-3">
      <EditableText as="h3" path={[titleKey]} value={title} placeholder={placeholder} className="text-2xl uppercase tracking-wide text-[var(--accent)]" style={HEADING_FONT} />
      <ul className="space-y-2.5">
        {links.map((link, i) => {
          const Icon = LINK_ICONS[link.icon ?? ""] ?? Link2;
          const row = (
            <>
              <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                <Icon className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <EditableText as="span" path={[linksKey, i, "label"]} value={link.label} placeholder="What to do" className={ROW_TITLE_CLASS} />
                <EditableText as="span" path={[linksKey, i, "text"]} value={link.text} placeholder="Who it is for" className={ROW_NOTE_CLASS} />
              </span>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-primary transition group-hover:translate-x-0.5" />
            </>
          );
          return (
            <li key={i}>
              {live ? (
                <a
                  href={quickLinkTarget(link.page).href}
                  {...(quickLinkTarget(link.page).external ? { target: "_blank", rel: "noreferrer" } : {})}
                  className={`${ROW_CLASS} border-foreground/10`}
                >
                  {row}
                </a>
              ) : (
                <div className={`${ROW_CLASS} border-foreground/10`}>{row}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** A contact page in one section: a title, one row that opens a message (the whole row is the link), then quick-link rows to the app's own pages. */
export function ContactCardBlockView({ config, live }: { config: ContactCardBlockConfig; live: boolean }) {
  const href = contactCardHref(config.url);
  const links = visibleContactLinks(config.links, live);
  const audienceLinks = visibleContactLinks(config.audience_links, live);

  const messageRow = (
    <>
      <InstagramLogo className="size-11 shrink-0" />
      <span className="min-w-0 flex-1">
        <EditableText as="span" path={["button_label"]} value={config.button_label} placeholder="Message us" fallback="Message us" className={ROW_TITLE_CLASS} />
        <EditableText as="span" path={["handle"]} value={config.handle} placeholder="@yourname" className={`truncate ${ROW_NOTE_CLASS}`} />
      </span>
      <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition group-hover:translate-x-0.5">
        <ArrowRight className="size-5" />
      </span>
    </>
  );

  return (
    <section className="mx-4 my-6 space-y-6 @lg:mx-auto @lg:mt-12 @lg:mb-4 @lg:w-full @lg:max-w-4xl @lg:px-8">
      <div>
        <EditableText as="h2" path={["title"]} value={config.title} placeholder="Contact" className="text-5xl leading-none @lg:text-6xl" style={HEADING_FONT} />
        <span aria-hidden="true" className="mt-4 block h-1 w-16 rounded-full bg-primary" />
        <EditableText as="p" path={["intro"]} value={config.intro} placeholder="Say the best way to reach you" className="mt-4 text-base text-muted-foreground" />
      </div>
      {live ? (
        href && (
          <a href={href} target="_blank" rel="noreferrer" className={`${ROW_CLASS} border-primary/40`}>
            {messageRow}
          </a>
        )
      ) : (
        <div className={`${ROW_CLASS} border-primary/40`}>{messageRow}</div>
      )}
      {audienceLinks.length > 0 && (
        <LinkGroup titleKey="audience_title" linksKey="audience_links" title={config.audience_title} placeholder="See a show" links={audienceLinks} live={live} />
      )}
      {(links.length > 0 || !live) && (
        <LinkGroup titleKey="links_title" linksKey="links" title={config.links_title} placeholder="Quick links" links={links} live={live} />
      )}
    </section>
  );
}
