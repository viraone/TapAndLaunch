import { ArrowRight } from "lucide-react";
import type { ContactCardBlockConfig } from "@/types/database";
import { EditableText } from "@/components/pwa-runtime/Editable";

const HEADING_FONT = { fontFamily: "var(--font-heading, inherit)" };

const BUTTON_CLASS =
  "group mt-5 flex min-h-16 w-full items-center justify-center gap-3 rounded-[var(--button-radius,0.75rem)] bg-primary px-4 py-3 text-center text-xl uppercase leading-tight @lg:text-2xl tracking-wide text-primary-foreground shadow-[0_14px_36px_-14px_var(--primary)] transition hover:brightness-110 active:scale-[0.99]";

const LINK_CLASS = "inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap text-lg font-semibold text-primary";

/** Instagram's mark, drawn here (the icon library carries no brand icons). */
function InstagramMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
    </svg>
  );
}

/** Only an http or https address ever becomes the button's link. */
export function contactCardHref(url: string | undefined): string | undefined {
  const trimmed = url?.trim();
  return trimmed && /^https?:\/\//i.test(trimmed) ? trimmed : undefined;
}

/** A contact page in one section: a title, a card with a handle and one big message button, then quick links to the app's own pages. */
export function ContactCardBlockView({ config, live }: { config: ContactCardBlockConfig; live: boolean }) {
  const href = contactCardHref(config.url);
  const links = (config.links ?? []).filter((link) => !live || (link.label?.trim() && link.page?.trim()));

  return (
    <section className="mx-4 my-6 space-y-8 @lg:mx-auto @lg:my-12 @lg:w-full @lg:max-w-2xl">
      <div>
        <EditableText as="h2" path={["title"]} value={config.title} placeholder="Contact" className="text-5xl leading-none @lg:text-6xl" style={HEADING_FONT} />
        <span aria-hidden="true" className="mt-4 block h-1 w-16 rounded-full bg-primary" />
        <EditableText as="p" path={["intro"]} value={config.intro} placeholder="Say the best way to reach you" className="mt-4 text-lg text-muted-foreground" />
      </div>
      <div className="rounded-2xl border border-foreground/10 bg-foreground/[0.04] p-5 @lg:p-7">
        <div className="flex items-center gap-4">
          <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
            <InstagramMark className="size-6" />
          </span>
          <div className="min-w-0">
            <EditableText as="p" path={["handle"]} value={config.handle} placeholder="@yourname" className="truncate text-xl font-semibold" />
            <EditableText as="p" path={["note"]} value={config.note} placeholder="What the button does" className="text-sm text-muted-foreground" />
          </div>
        </div>
        {live ? (
          href && (
            <a href={href} target="_blank" rel="noreferrer" className={BUTTON_CLASS} style={HEADING_FONT}>
              {config.button_label?.trim() || "Message us"}
              <ArrowRight aria-hidden="true" className="size-6 shrink-0 transition group-hover:translate-x-1" />
            </a>
          )
        ) : (
          <div className={BUTTON_CLASS} style={HEADING_FONT}>
            <EditableText path={["button_label"]} value={config.button_label} placeholder="Message us" />
            <ArrowRight aria-hidden="true" className="size-6 shrink-0" />
          </div>
        )}
      </div>
      {(links.length > 0 || !live) && (
        <div className="space-y-4 border-t border-foreground/10 pt-7">
          <EditableText as="h3" path={["links_title"]} value={config.links_title} placeholder="Quick links" className="text-3xl uppercase tracking-wide text-[var(--accent)]" style={HEADING_FONT} />
          <ul className="space-y-3">
            {links.map((link, i) => (
              <li key={i} className="flex items-center justify-between gap-4">
                <EditableText as="p" path={["links", i, "text"]} value={link.text} placeholder="What this link is for" className="min-w-0 text-lg" />
                {live ? (
                  <a href={`/${link.page?.trim()}`} className={LINK_CLASS}>
                    {link.label}
                    <ArrowRight aria-hidden="true" className="size-5" />
                  </a>
                ) : (
                  <span className={LINK_CLASS}>
                    <EditableText path={["links", i, "label"]} value={link.label} placeholder="Link" />
                    <ArrowRight aria-hidden="true" className="size-5" />
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
