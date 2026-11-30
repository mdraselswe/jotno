import type { Route } from "next";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A's segmented control (ADR 0017) for filters that are pages (?status=…,
 * a sort): equal segments on a tinted track, a white thumb under the current
 * one. The thumb slides (snap curve) when the next page renders the same
 * control with another index, so it needs no client JavaScript. With no
 * current item the thumb hides. For 2–5 short labels; use FilterPills beyond.
 */
export function Segmented({
  label,
  items,
  className,
  size = "md",
}: {
  label: string;
  items: readonly { href: Route; label: ReactNode; active: boolean; count?: ReactNode }[];
  className?: string;
  size?: "sm" | "md";
}) {
  const index = items.findIndex((i) => i.active);
  return (
    <nav aria-label={label} className={cn("min-w-0", className)}>
      <ul
        style={{ "--n": items.length, "--seg": Math.max(index, 0) } as CSSProperties}
        className="relative grid auto-cols-fr grid-flow-col rounded-full bg-foreground/[0.06] p-[3px] dark:bg-foreground/10"
      >
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-y-[3px] start-[3px] w-[calc((100%-6px)/var(--n))] translate-x-[calc(var(--seg)*100%)] rounded-full bg-card shadow-[0_1px_2px_var(--shade-1),0_3px_8px_-2px_var(--shade-2)] transition-[translate,opacity] duration-(--motion-slow) ease-snap rtl:-translate-x-[calc(var(--seg)*100%)] dark:bg-popover",
            index < 0 && "opacity-0",
          )}
        />
        {items.map((item) => (
          <li key={item.href} className="relative min-w-0">
            <Link
              href={item.href}
              scroll={false}
              aria-current={item.active ? "true" : undefined}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-full px-3 font-semibold whitespace-nowrap transition-colors duration-(--motion-fast) outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                size === "sm" ? "h-8 text-[0.8125rem]" : "h-9 text-sm",
                item.active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="truncate">{item.label}</span>
              {item.count !== undefined ? (
                <span className="rounded-full bg-foreground/8 px-1.5 text-xs tabular-nums">{item.count}</span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
