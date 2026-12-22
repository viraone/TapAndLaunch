/** Widths Next's optimizer accepts by default (its imageSizes + deviceSizes). */
export const OPTIMIZER_WIDTHS: readonly number[] = [32, 48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920];

/** true when `src` is a public file in this project's Supabase storage on an https host */
export function canOptimize(src: string | null | undefined): boolean {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl || !supabaseUrl.startsWith("https://")) {
    return false;
  }
  if (!src) {
    return false;
  }
  return src.startsWith(`${supabaseUrl}/storage/v1/object/public/`);
}

function snapWidth(width: number): number {
  for (const w of OPTIMIZER_WIDTHS) {
    if (w >= width) {
      return w;
    }
  }
  return OPTIMIZER_WIDTHS[OPTIMIZER_WIDTHS.length - 1];
}

export function optimizedUrl(src: string, width: number): string {
  const snapped = snapWidth(width);
  return `/_next/image?url=${encodeURIComponent(src)}&w=${snapped}&q=75`;
}

export function imageSources(src: string, widths: number[], sizes: string): { src: string; srcSet?: string; sizes?: string } {
  if (!canOptimize(src)) {
    return { src };
  }
  const snapped = Array.from(new Set(widths.map(snapWidth))).sort((a, b) => a - b);
  const largest = snapped[snapped.length - 1];
  const srcSet = snapped.map((w) => `${optimizedUrl(src, w)} ${w}w`).join(", ");
  return {
    src: optimizedUrl(src, largest),
    srcSet,
    sizes,
  };
}
