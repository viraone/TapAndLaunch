"use client";

import { notFound, usePathname } from "next/navigation";

/**
 * The pathname the server found missing. The boundary around this component caught the initial notFound().
 * When a tab takes the visitor to another path, that boundary (Next's HTTPAccessFallbackBoundary) resets and
 * renders its children again. Only keep throwing while the browser is still at the missing address; after
 * that, hand the router's normal children through so the tapped page can render.
 */
export function MissingPathGuard({ missingPath, children }: { missingPath: string; children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === missingPath) notFound();
  return children;
}
