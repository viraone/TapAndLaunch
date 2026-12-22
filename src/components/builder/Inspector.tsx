import { TextBlockEditor } from "@/components/builder/blocks/TextBlockEditor";
import { ImageBlockEditor } from "@/components/builder/blocks/ImageBlockEditor";
import { VideoBlockEditor } from "@/components/builder/blocks/VideoBlockEditor";
import { ContactFormBlockEditor } from "@/components/builder/blocks/ContactFormBlockEditor";
import { TapeSubmissionBlockEditor } from "@/components/builder/blocks/TapeSubmissionBlockEditor";
import { ContactCardBlockEditor } from "@/components/builder/blocks/ContactCardBlockEditor";
import { ShowCardsBlockEditor } from "@/components/builder/blocks/ShowCardsBlockEditor";
import { ProductListBlockEditor } from "@/components/builder/blocks/ProductListBlockEditor";
import { EventCalendarBlockEditor } from "@/components/builder/blocks/EventCalendarBlockEditor";
import { ZoomMeetingBlockEditor } from "@/components/builder/blocks/ZoomMeetingBlockEditor";
import { CanvaEmbedBlockEditor } from "@/components/builder/blocks/CanvaEmbedBlockEditor";
import { ListingDirectoryBlockEditor } from "@/components/builder/blocks/ListingDirectoryBlockEditor";
import { GasDirectoryBlockEditor } from "@/components/builder/blocks/GasDirectoryBlockEditor";
import { FoodDirectoryBlockEditor } from "@/components/builder/blocks/FoodDirectoryBlockEditor";
import { OpenMicSignupBlockEditor } from "@/components/builder/blocks/OpenMicSignupBlockEditor";
import { ClassFinderBlockEditor } from "@/components/builder/blocks/ClassFinderBlockEditor";
import { GroupChatBlockEditor } from "@/components/builder/blocks/GroupChatBlockEditor";
import { GalleryBlockEditor, HeroBlockEditor, HoursBlockEditor, PriceListBlockEditor, ReviewsBlockEditor, StatsBlockEditor } from "@/components/builder/blocks/ShowcaseEditors";
import { FilesBlockEditor } from "@/components/builder/blocks/FilesBlockEditor";
import { VoiceChatBlockEditor } from "@/components/builder/blocks/VoiceChatBlockEditor";
import { WebPageBlockEditor } from "@/components/builder/blocks/WebPageBlockEditor";
import { ButtonBlockEditor, FaqBlockEditor, QuoteBlockEditor } from "@/components/builder/blocks/ExtraEditors";
import { AudioBlockEditor, ImageTextBlockEditor, MapBlockEditor, NewsletterBlockEditor, ShareBlockEditor } from "@/components/builder/blocks/MoreEditors";
import { BlockAccessControl } from "@/components/builder/BlockAccessControl";
import { SectionOptionsControl } from "@/components/builder/SectionOptionsControl";
import { AdminPortalCard } from "@/components/builder/AdminPortalCard";
import { GetLiveChecklist } from "@/components/builder/GetLiveChecklist";
import { NextUpCard } from "@/components/builder/NextUpCard";
import type { Suggestion } from "@/lib/apps/suggestions";
import type { Checklist, ChecklistStepId } from "@/lib/apps/checklist";
import { MousePointerClick, Pencil, X } from "lucide-react";
import { BLOCK_ACCENTS, BLOCK_ICONS } from "@/components/builder/blockMeta";
import { BLOCK_TYPE_LABELS } from "@/lib/builder/block-defaults";
import type { BlockConfig } from "@/types/database";
import type { BuilderBlock } from "@/components/builder/types";

export function Inspector({
  block,
  appId,
  organizationId,
  onChange,
  onMinTierChange,
  pageName,
  blocks,
  onSelect,
  onClose,
  checklist,
  publishing,
  onChecklistAction,
  pages,
  suggestions,
  busySuggestion,
  onSuggestion,
  schedulingOn,
}: {
  block: BuilderBlock | null;
  pageName: string;
  /** This page's blocks, for the outline shown when nothing is selected. */
  blocks: BuilderBlock[];
  onSelect: (blockId: string) => void;
  onClose: () => void;
  checklist: Checklist;
  publishing: boolean;
  /** The app's pages, for pickers like "the banner's button opens page…". */
  pages: Array<{ path: string; name: string }>;
  onChecklistAction: (step: ChecklistStepId) => void;
  appId: string;
  organizationId: string;
  onChange: (config: BlockConfig) => void;
  onMinTierChange: (minTier: string | null) => void;
  /** "Next up": what is worth fixing on this page, one tap each. */
  suggestions: Suggestion[];
  /** The suggestion the AI is working on right now, or null. */
  busySuggestion: string | null;
  onSuggestion: (s: Suggestion) => void;
  /** A Scheduling app's public page is optional: the idle panel points at the Admin portal instead of the nudges. */
  schedulingOn: boolean;
}) {
  if (!block) {
    // Hovering a row outlines that section on the page and brings it into view, so "Banner" means the big photo at the
    // top, not a mystery. The outline is a data attribute the page's sections style (globals.css).
    const pointAt = (id: string | null) => {
      document.querySelectorAll<HTMLElement>("[data-block-pointed]").forEach((el) => el.removeAttribute("data-block-pointed"));
      if (!id) return;
      const el = document.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(id)}"]`);
      if (!el) return;
      el.setAttribute("data-block-pointed", "true");
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    };
    return (
      // Extra room at the bottom so the floating "Build with AI" button never covers the last item or the tip.
      <div className="flex flex-col gap-5 p-4 pb-24">
        {schedulingOn ? (
          <AdminPortalCard appId={appId} />
        ) : (
          <>
            <GetLiveChecklist checklist={checklist} busy={publishing} onAction={onChecklistAction} />
            <NextUpCard suggestions={suggestions} busy={busySuggestion} onAction={onSuggestion} />
          </>
        )}
        <div>
          <p className="text-base font-semibold text-neutral-100">{pageName}</p>
          <p className="mt-1 text-sm leading-relaxed text-neutral-300">
            {blocks.length ? `${blocks.length} section${blocks.length === 1 ? "" : "s"} on this page. Click its words on the page to change them, or pick one here for photos and settings.` : "No sections yet."}
          </p>
        </div>
        {blocks.length ? (
          <ol className="space-y-1.5">
            {blocks.map((b, i) => {
              const Icon = BLOCK_ICONS[b.type];
              return (
                <li key={b.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(b.id)}
                    onMouseEnter={() => pointAt(b.id)}
                    onMouseLeave={() => pointAt(null)}
                    onFocus={() => pointAt(b.id)}
                    onBlur={() => pointAt(null)}
                    className="group flex w-full items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.03] p-2.5 text-left transition hover:border-white/15 hover:bg-white/[0.06]"
                  >
                    <span className="w-4 text-center text-sm font-semibold tabular-nums text-neutral-400">{i + 1}</span>
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br ${BLOCK_ACCENTS[b.type]}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-neutral-100">
                      {BLOCK_TYPE_LABELS[b.type]}
                      <span className="block truncate text-sm font-normal text-neutral-300">{blockSummary(b)}</span>
                    </span>
                    {/* A word, not a grip icon: what a tap on this row does. */}
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-neutral-100 transition group-hover:bg-white group-hover:text-neutral-950">
                      <Pencil className="h-3 w-3" /> Edit
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-white/10 p-6 text-center">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/5 text-neutral-400">
              <MousePointerClick className="h-5 w-5" />
            </span>
            <p className="text-sm leading-relaxed text-neutral-300">Use the + Add section button on the page to start it.</p>
          </div>
        )}
        <p className="rounded-2xl bg-white/[0.03] p-3 text-sm leading-relaxed text-neutral-300">
          Tip: drag a section on the page to move it up or down, or use the + between sections to add one. Your changes save on their own.
        </p>
      </div>
    );
  }

  const Icon = BLOCK_ICONS[block.type];
  // The fields inside use the shared Input/Textarea/Select, whose focus ring is a faint grey; inside this panel it is the indigo of the hot-field glow (globals.css), so a tapped field is unmistakable.
  return (
    <div className="space-y-5 p-4 [--ring:#6366f1] [--color-ring:#6366f1]">
      <div className="flex items-center gap-3 border-b border-white/[0.06] pb-4">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br shadow-md ${BLOCK_ACCENTS[block.type]}`}>
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-neutral-300">Editing</p>
          <p className="truncate text-base font-semibold text-neutral-100">{BLOCK_TYPE_LABELS[block.type]}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="grid h-8 w-8 place-items-center rounded-full text-neutral-200 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      {block.type === "text" && (
        <TextBlockEditor config={block.config} onChange={onChange} />
      )}
      {block.type === "image" && (
        <ImageBlockEditor config={block.config} organizationId={organizationId} onChange={onChange} />
      )}
      {block.type === "video" && (
        <VideoBlockEditor config={block.config} onChange={onChange} />
      )}
      {block.type === "contact_form" && (
        <ContactFormBlockEditor config={block.config} onChange={onChange} />
      )}
      {block.type === "tape_submission" && (
        <TapeSubmissionBlockEditor config={block.config} onChange={onChange} />
      )}
      {block.type === "contact_card" && (
        <ContactCardBlockEditor config={block.config} onChange={onChange} />
      )}
      {block.type === "show_cards" && (
        <ShowCardsBlockEditor config={block.config} onChange={onChange} />
      )}
      {block.type === "product_list" && (
        <ProductListBlockEditor config={block.config} appId={appId} onChange={onChange} />
      )}
      {block.type === "event_calendar" && (
        <EventCalendarBlockEditor config={block.config} appId={appId} onChange={onChange} />
      )}
      {block.type === "zoom_meeting" && (
        <ZoomMeetingBlockEditor config={block.config} onChange={onChange} />
      )}
      {block.type === "canva_embed" && (
        <CanvaEmbedBlockEditor config={block.config} onChange={onChange} />
      )}
      {block.type === "listing_directory" && (
        <ListingDirectoryBlockEditor config={block.config} onChange={onChange} />
      )}
      {block.type === "gas_directory" && (
        <GasDirectoryBlockEditor config={block.config} onChange={onChange} />
      )}
      {block.type === "food_directory" && (
        <FoodDirectoryBlockEditor config={block.config} onChange={onChange} />
      )}
      {block.type === "open_mic_signup" && (
        <OpenMicSignupBlockEditor config={block.config} onChange={onChange} />
      )}
      {block.type === "class_finder" && (
        <ClassFinderBlockEditor config={block.config} onChange={onChange} />
      )}
      {block.type === "group_chat" && (
        <GroupChatBlockEditor config={block.config} onChange={onChange} />
      )}
      {block.type === "hero" && <HeroBlockEditor config={block.config} organizationId={organizationId} pages={pages} onChange={onChange} />}
      {block.type === "price_list" && <PriceListBlockEditor config={block.config} onChange={onChange} />}
      {block.type === "hours" && <HoursBlockEditor config={block.config} onChange={onChange} />}
      {block.type === "reviews" && <ReviewsBlockEditor config={block.config} onChange={onChange} />}
      {block.type === "stats" && <StatsBlockEditor config={block.config} onChange={onChange} />}
      {block.type === "gallery" && <GalleryBlockEditor config={block.config} organizationId={organizationId} onChange={onChange} />}
      {block.type === "files" && <FilesBlockEditor config={block.config} organizationId={organizationId} onChange={onChange} />}
      {block.type === "voice_chat" && <VoiceChatBlockEditor config={block.config} onChange={onChange} />}
      {block.type === "web_page" && <WebPageBlockEditor config={block.config} organizationId={organizationId} onChange={onChange} />}
      {block.type === "button" && <ButtonBlockEditor config={block.config} pages={pages} onChange={onChange} />}
      {block.type === "quote" && <QuoteBlockEditor config={block.config} onChange={onChange} />}
      {block.type === "faq" && <FaqBlockEditor config={block.config} onChange={onChange} />}
      {block.type === "image_text" && <ImageTextBlockEditor config={block.config} organizationId={organizationId} pages={pages} onChange={onChange} />}
      {block.type === "newsletter" && <NewsletterBlockEditor config={block.config} onChange={onChange} />}
      {block.type === "share" && <ShareBlockEditor config={block.config} onChange={onChange} />}
      {block.type === "map" && <MapBlockEditor config={block.config} onChange={onChange} />}
      {block.type === "audio" && <AudioBlockEditor config={block.config} organizationId={organizationId} onChange={onChange} />}
      <div className="space-y-3 border-t pt-3">
        <SectionOptionsControl config={block.config as Record<string, unknown>} onChange={(next) => onChange(next as BlockConfig)} />
        <BlockAccessControl key={block.id} minTier={block.minTier} onChange={onMinTierChange} />
      </div>
    </div>
  );
}

/** A few words from the section, so its row in the list says which one it is ("Come laugh with me", "Upcoming shows"). */
function blockSummary(block: BuilderBlock): string {
  const c = block.config as Record<string, unknown>;
  const first = (...keys: string[]) => keys.map((k) => c[k]).find((v): v is string => typeof v === "string" && v.trim().length > 0)?.trim();
  const items = Array.isArray(c.items) ? (c.items as Array<Record<string, unknown>>) : [];
  const words =
    first("headline", "heading", "title") ??
    (items.length ? items.map((i) => [i.value, i.label].filter((v) => typeof v === "string" && v).join(" ")).filter(Boolean).slice(0, 3).join(" · ") : undefined) ??
    (Array.isArray(c.images) && (c.images as unknown[]).length ? `${(c.images as unknown[]).length} photos` : undefined) ??
    first("body", "subtext", "alt", "meeting_url", "url") ??
    "";
  return words.length > 60 ? `${words.slice(0, 57)}…` : words;
}
