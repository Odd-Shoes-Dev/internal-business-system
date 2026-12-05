'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronRightIcon } from '@heroicons/react/24/outline';
import type { Crumb } from '@/lib/breadcrumbs';

// A breadcrumb trail that collapses from the front when it doesn't fit, like a folder path:
// "Inventory > Products & Services > Web design services" becomes "... > Web design services"
// rather than cutting a word in half or spilling past its box. The current page (the last
// crumb - often a record's own name) always renders in full; only when that alone doesn't fit
// does it fall back to truncating with an ellipsis mid-word, as a last resort.
export function BreadcrumbTrail({ crumbs }: { crumbs: Crumb[] }) {
  const containerRef = useRef<HTMLElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const [visibleFrom, setVisibleFrom] = useState(0);

  useLayoutEffect(() => {
    const recalc = () => {
      const container = containerRef.current;
      if (!container) return;
      const available = container.clientWidth;
      const widths = itemRefs.current.map((el) => el?.getBoundingClientRect().width ?? 0);
      if (!widths.length) return;

      const ellipsisWidth = 32; // "…" token plus its chevron, roughly - recomputed as "good enough"

      // The current page and the level right above it are mandatory - that parent crumb is
      // the page's "up one level" link, always kept so there's always a plain way back further
      // out than that collapses into "…" first, before this pair ever gets touched.
      const mandatory = Math.min(2, widths.length);
      let from = widths.length - mandatory;
      let total = widths.slice(from).reduce((sum, w) => sum + w, 0);
      for (let i = from - 1; i >= 0; i--) {
        const next = total + widths[i];
        const stoppingBeforeStart = i > 0; // anything still hidden needs room for the "…" too
        const budget = stoppingBeforeStart ? available - ellipsisWidth : available;
        if (next > budget) break;
        total = next;
        from = i;
      }
      setVisibleFrom(from);
    };

    recalc();
    const ro = new ResizeObserver(recalc);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [crumbs]);

  const visible = crumbs.slice(visibleFrom);
  const collapsedCount = visibleFrom;

  return (
    <nav aria-label="Breadcrumb" ref={containerRef} className="relative min-w-0 flex-1 flex items-center gap-1.5 text-sm overflow-hidden">
      {/* Off-screen clone, full natural width per crumb, used only to measure */}
      <div ref={measureRef} className="absolute -top-[200%] left-0 flex items-center gap-1.5 text-sm invisible pointer-events-none" aria-hidden="true">
        {crumbs.map((crumb, i) => (
          <span
            key={i}
            ref={(el) => { itemRefs.current[i] = el; }}
            className="flex items-center gap-1.5 whitespace-nowrap"
          >
            {i > 0 && <ChevronRightIcon className="w-3.5 h-3.5" />}
            <span className="font-semibold text-base">{crumb.label}</span>
          </span>
        ))}
      </div>

      {collapsedCount > 0 && (
        <span className="flex items-center gap-1.5 flex-shrink-0 text-blueox-primary/50">
          <span>…</span>
          <ChevronRightIcon className="w-3.5 h-3.5 text-blueox-primary/40 flex-shrink-0" />
        </span>
      )}
      {visible.map((crumb, i) => {
        const last = visibleFrom + i === crumbs.length - 1;
        return (
          <span key={visibleFrom + i} className="flex items-center gap-1.5 min-w-0">
            {i > 0 && <ChevronRightIcon className="w-3.5 h-3.5 text-blueox-primary/40 flex-shrink-0" />}
            {last ? (
              <h1 className="font-semibold text-blueox-primary-dark truncate text-base min-w-0" title={crumb.label}>{crumb.label}</h1>
            ) : crumb.href ? (
              <Link href={crumb.href} className="text-blueox-primary/70 hover:text-blueox-primary truncate min-w-0" title={crumb.label}>{crumb.label}</Link>
            ) : (
              <span className="text-blueox-primary/50 truncate min-w-0" title={crumb.label}>{crumb.label}</span>
            )}
          </span>
        );
      })}
    </nav>
  );
}
