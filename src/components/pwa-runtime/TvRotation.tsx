"use client";

import type { ReactNode } from "react";
import type { TvSlide } from "@/lib/openmic/tv-rotate";

/** The board underneath, the promo picture fading in over it. Both stay mounted so the board never reloads. */
export function TvRotation({ slide, promoUrl, children }: { slide: TvSlide; promoUrl: string; children: ReactNode }) {
  const promo = slide === "promo";
  return (
    <div className="relative h-full w-full">
      <div className="absolute inset-0">{children}</div>
      <div aria-hidden={!promo} className={`absolute inset-0 bg-black transition-opacity duration-1000 ${promo ? "opacity-100" : "opacity-0"}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- tenant-provided storage URL */}
        <img src={promoUrl} alt="Upcoming show" className="h-full w-full object-contain" />
      </div>
    </div>
  );
}
