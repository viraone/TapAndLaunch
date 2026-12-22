import { Globe, Mail, Music2 } from "lucide-react";
import { FacebookMark, InstagramMark, YoutubeMark, type BrandIconProps } from "@/components/pwa-runtime/BrandIcons";
import type { ThemeConfig } from "@/types/database";

/** The places a site can point to from its footer, with the icon for each: real brand marks where we have one (TikTok gets a note, X its letter). */
export const SOCIAL_KINDS: Record<string, { label: string; icon?: (props: BrandIconProps) => React.ReactNode }> = {
  instagram: { label: "Instagram", icon: InstagramMark },
  tiktok: { label: "TikTok", icon: Music2 },
  youtube: { label: "YouTube", icon: YoutubeMark },
  facebook: { label: "Facebook", icon: FacebookMark },
  x: { label: "X" },
  email: { label: "Email", icon: Mail },
  website: { label: "Website", icon: Globe },
};

const SAFE = /^(https?:\/\/|mailto:)/i;

/** The bottom of every page: a line of text (copyright, where to find you) and the social links. */
export function SiteFooter({ theme }: { theme: ThemeConfig }) {
  const text = theme.footer?.text?.trim();
  const links = (theme.footer?.social ?? []).filter((l) => l.url?.trim());
  if (!text && links.length === 0) return null;
  return (
    <footer className="mt-auto border-t border-border/70 px-5 py-8 text-center @lg:py-12">
      {links.length > 0 && (
        <ul className="flex flex-wrap items-center justify-center gap-2">
          {links.map((link, i) => {
            const kind = SOCIAL_KINDS[link.kind] ?? { label: link.kind };
            const Icon = kind.icon;
            const raw = link.url.trim();
            const href = link.kind === "email" && !SAFE.test(raw) ? `mailto:${raw}` : SAFE.test(raw) ? raw : `https://${raw}`;
            return (
              <li key={i}>
                <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-muted/60 px-4 text-sm font-semibold ring-1 ring-border transition [&:hover]:bg-muted">
                  {Icon ? <Icon className="h-[18px] w-[18px] shrink-0 text-primary" aria-hidden="true" /> : <span className="font-bold text-primary">𝕏</span>}
                  {kind.label}
                </a>
              </li>
            );
          })}
        </ul>
      )}
      {text && <p className={`text-sm text-muted-foreground ${links.length ? "mt-5" : ""}`}>{text}</p>}
    </footer>
  );
}
