import { ArrowRight, DoorOpen } from "lucide-react";
import type { ShowCardsBlockConfig } from "@/types/database";
import { EditableText } from "@/components/pwa-runtime/Editable";
import { contactCardHref } from "@/components/pwa-runtime/ContactRows";

const HEADING_FONT = { fontFamily: "var(--font-heading, inherit)" };

const CARD_CLASS = "rounded-2xl border bg-foreground/[0.04] p-5";
const BUTTON_CLASS =
  "group mt-5 flex min-h-12 w-full items-center justify-between gap-3 rounded-[var(--button-radius,0.75rem)] bg-primary py-1.5 pl-5 pr-1.5 text-left text-base font-semibold text-primary-foreground shadow-[0_12px_30px_-14px_var(--primary)] transition hover:brightness-110 active:scale-[0.99]";

/** A page of shows: a title, then one card per show. A show's button only appears on the live site when its link is a web address. */
export function ShowCardsBlockView({ config, live }: { config: ShowCardsBlockConfig; live: boolean }) {
  const shows = config.shows ?? [];

  return (
    <section className={`mx-4 my-6 ${config.compact_title ? "space-y-4" : "space-y-6"} @lg:mx-auto @lg:my-12 @lg:w-full ${config.wide ? "@lg:max-w-6xl @lg:px-6" : "@lg:max-w-4xl @lg:px-8"}`}>
      {config.compact_title ? (
        <EditableText as="h2" path={["title"]} value={config.title} placeholder="Our shows" className="text-3xl uppercase tracking-wide text-[var(--accent)]" style={HEADING_FONT} />
      ) : (
        <div>
          <EditableText as="h2" path={["title"]} value={config.title} placeholder="Our shows" className="text-5xl leading-none @lg:text-6xl" style={HEADING_FONT} />
          <span aria-hidden="true" className="mt-4 block h-1 w-16 rounded-full bg-primary" />
          <EditableText as="p" path={["intro"]} value={config.intro} placeholder="A line about your shows" className="mt-4 text-base text-muted-foreground" />
        </div>
      )}
      <div className={config.wide ? "space-y-4 @lg:grid @lg:grid-cols-2 @lg:gap-5 @lg:space-y-0" : "space-y-4"}>
        {shows.map((show, i) => {
          const href = contactCardHref(show.url);
          const hasLabel = Boolean(show.button_label?.trim());
          const button = (
            <>
              <EditableText as="span" path={["shows", i, "button_label"]} value={show.button_label} placeholder="Button words" className="min-w-0" />
              <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/20 transition group-hover:translate-x-0.5">
                <ArrowRight className="size-5" />
              </span>
            </>
          );
          return (
            <article key={i} className={`${CARD_CLASS} ${config.wide ? "@lg:p-7" : ""} ${href && hasLabel ? "border-primary/40" : "border-foreground/10"}`}>
              <div className="flex items-center justify-between gap-3">
                <EditableText as="span" path={["shows", i, "tag"]} value={show.tag} placeholder="Every Friday" className="rounded-full bg-foreground/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[var(--accent)]" />
                <EditableText as="span" path={["shows", i, "time"]} value={show.time} placeholder="7–9 PM" className="shrink-0 text-sm text-muted-foreground" />
              </div>
              <EditableText as="h3" path={["shows", i, "name"]} value={show.name} placeholder="Show name" className={`mt-3 text-3xl leading-none ${config.wide ? "@lg:text-5xl" : ""}`} style={HEADING_FONT} />
              <EditableText as="p" path={["shows", i, "text"]} value={show.text} placeholder="What happens that night" className={`mt-2 text-base text-muted-foreground ${config.wide ? "@lg:text-lg" : ""}`} />
              {live
                ? href && hasLabel && (
                    <a href={href} target="_blank" rel="noreferrer" className={BUTTON_CLASS}>
                      {button}
                    </a>
                  )
                : hasLabel && <div className={BUTTON_CLASS}>{button}</div>}
              {show.note?.trim() && (
                <div className="mt-4 flex items-center gap-2.5 border-t border-foreground/10 pt-4 text-sm">
                  <DoorOpen aria-hidden="true" className="size-5 shrink-0 text-primary" />
                  <EditableText as="span" path={["shows", i, "note"]} value={show.note} placeholder="A note under the card" className="min-w-0 text-pretty" />
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
