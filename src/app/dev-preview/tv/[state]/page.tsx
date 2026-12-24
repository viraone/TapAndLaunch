import { notFound } from "next/navigation";
import { TvScreenFrame, TvTimerPanel } from "@/components/pwa-runtime/OpenMicFlatscreenRuntime";
import { tvPreviewState } from "../states";

/**
 * Dev-only: one TV timer state inside the real TV frame, full screen, with fixed values, so `npm run screens:tv` can
 * screenshot every state at several window sizes and flag anything that sticks out of the timer box. 404 in production.
 */
// Rendered per request, never at build time, so the production build cannot trip on the notFound() below.
export const dynamic = "force-dynamic";

// A stand-in flyer in the real flyer's shape (1184 x 1080), so the flyer column is as wide as it is on the TV.
const FLYER =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1184" height="1080"><rect width="1184" height="1080" fill="#3f3f46"/><text x="592" y="570" font-size="96" fill="#a1a1aa" text-anchor="middle" font-family="sans-serif">FLYER</text></svg>'
  );

export default async function TvPreviewPage({ params }: { params: Promise<{ state: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { state } = await params;
  const s = tvPreviewState(state);
  if (!s) notFound();
  return (
    <TvScreenFrame flyerUrl={FLYER} showName="Preview">
      <TvTimerPanel name={s.name} next={s.next} ms={s.ms} totalMs={s.totalMs} running={s.running} label={s.label} instagram={s.instagram} nextInstagram={s.nextInstagram} />
    </TvScreenFrame>
  );
}
