import type { LucideIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Companion } from "@/components/brand/companion";
import { cn } from "@/lib/utils";
import { IconTile, type TileTone } from "./grouped-list";

/**
 * Shared building blocks for app screens (account, vet dashboard, admin,
 * shop, checkout). Server-safe (no hooks), tokens only, so every page reads
 * the same: a big round title, stat tiles, white cards on the grey page,
 * tables that become one grouped list on phones, honest empty states (with
 * the companion) and soft status pills. The A+C look: ADR 0017.
 */

/** Page title row: optional icon tile, title, one line of help, actions on the right (below on phones). */
export function PageHeader({
  title,
  sub,
  icon: Icon,
  eyebrow,
  actions,
  className,
}: {
  title: ReactNode;
  sub?: ReactNode;
  icon?: LucideIcon;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-end justify-between gap-x-6 gap-y-4", className)}>
      <div className="flex min-w-0 items-start gap-3.5">
        {Icon ? <IconTile icon={Icon} size="lg" className="mt-1 max-sm:hidden" /> : null}
        <div className="grid min-w-0 gap-1">
          {eyebrow ? <p className="text-[0.8125rem] font-semibold text-primary">{eyebrow}</p> : null}
          <h1 className="title-display text-[1.875rem] md:text-[2.375rem]">{title}</h1>
          {sub ? (
            <p className="max-w-2xl text-sm text-pretty text-muted-foreground md:text-base">{sub}</p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2 max-sm:w-full">{actions}</div> : null}
    </header>
  );
}

/** White tiles; only "needs attention" tints the whole tile. */
const TONES = {
  default: "bg-card",
  primary: "bg-card",
  success: "bg-card",
  warning: "bg-soft-amber",
  danger: "bg-soft-red",
} as const;
const ICON_TONES: Record<keyof typeof TONES, TileTone> = {
  default: "gray",
  primary: "blue",
  success: "green",
  warning: "amber",
  danger: "red",
};
export type Tone = keyof typeof TONES;

/** One number with a label (and an optional link, hint and tone for "needs attention"). */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  href,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  href?: Route;
  tone?: Tone;
}) {
  const body = (
    <>
      {/* A narrow tile (four across in a column) puts the icon above the label, so a long
          Bangla word never runs into it; a roomy one keeps them on one row. */}
      <div className="flex flex-col-reverse items-start gap-2 @[11rem]:flex-row @[11rem]:justify-between">
        <p className="min-w-0 text-xs font-medium text-pretty text-muted-foreground sm:text-sm">{label}</p>
        {Icon ? <IconTile icon={Icon} tone={ICON_TONES[tone]} size="sm" /> : null}
      </div>
      <p className="font-heading text-[1.75rem] leading-none font-bold tabular-nums sm:text-[2rem]">
        {value}
      </p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </>
  );
  const cls = cn(
    "@container grid content-between gap-3 rounded-(--radius-2xl) p-4 shadow-(--shadow-card) sm:p-5",
    TONES[tone],
  );
  return href ? (
    <Link
      href={href}
      className={cn(
        cls,
        "press transition-[box-shadow,scale] duration-(--motion-base) ease-(--ease-ui) hover:shadow-(--shadow-card-hover) focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** A responsive grid of StatCards. */
export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return (
    // On phones an odd last tile spans the row instead of standing alone in half of it.
    <div
      className={cn(
        "grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4 max-md:[&>:last-child:nth-child(odd)]:col-span-2",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** A card with a title row (title, optional description, actions) and a body. */
export function SectionCard({
  title,
  description,
  icon: Icon,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  description?: ReactNode;
  icon?: LucideIcon;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      className={cn(
        "grid content-start overflow-hidden rounded-(--radius-2xl) bg-card shadow-(--shadow-card)",
        className,
      )}
    >
      {title ? (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            {Icon ? <IconTile icon={Icon} size="sm" /> : null}
            <div className="grid min-w-0">
              <h2 className="truncate font-heading text-[1.0625rem] leading-snug font-bold">{title}</h2>
              {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
            </div>
          </div>
          {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div className={cn("p-4 sm:p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

/**
 * Nothing to show yet: the companion (or a quieter icon), one sentence, and
 * the next step.
 */
export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: ReactNode;
  body?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid justify-items-center gap-3 rounded-(--radius-3xl) px-6 py-10 text-center shadow-(--shadow-card) companion-glow",
        className,
      )}
    >
      {Icon ? (
        <span className="grid size-14 place-items-center rounded-full bg-soft-blue text-ink-blue">
          <Icon aria-hidden="true" className="size-6" />
        </span>
      ) : (
        <Companion size="4.5rem" live />
      )}
      <p className="font-heading text-lg font-semibold text-balance">{title}</p>
      {body ? <p className="max-w-sm text-sm text-pretty text-muted-foreground">{body}</p> : null}
      {action ? <div className="mt-1 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}

const BADGE_TONES = {
  neutral: "bg-muted text-foreground/75",
  primary: "bg-soft-blue text-ink-blue",
  success: "bg-soft-green text-ink-green",
  warning: "bg-soft-amber text-ink-amber",
  danger: "bg-soft-red text-ink-red",
  info: "bg-soft-violet text-ink-violet",
} as const;
export type BadgeTone = keyof typeof BADGE_TONES;

/** A soft status pill (paid, pending, cancelled…), like A's "শিগগির" / "ঠিক আছে" / "আজ" tags. */
export function StatusBadge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 w-fit shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs leading-none font-bold whitespace-nowrap",
        BADGE_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Classes for the desktop cell (alignment, width). */
  className?: string;
  /** On phones: the card's title, a labelled line (default), or hidden. */
  mobile?: "title" | "line" | "hide";
}

/**
 * A table on desktop, a list of cards on phones (each card: the "title"
 * column on top, the other columns as label/value lines). Rows can link.
 */
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  rowHref,
  caption,
  empty,
}: {
  rows: readonly T[];
  columns: readonly Column<T>[];
  rowKey: (row: T) => string | number;
  rowHref?: (row: T) => Route | undefined;
  caption?: string;
  empty?: ReactNode;
}) {
  if (rows.length === 0 && empty) return <>{empty}</>;
  const titleCol = columns.find((c) => c.mobile === "title");
  const lineCols = columns.filter((c) => c !== titleCol && c.mobile !== "hide");
  return (
    <>
      {/* Phones and tablets: one grouped list, full-width hairlines between rows */}
      <ul className="grouped shadow-(--shadow-card) [--inset:0px] md:hidden" aria-label={caption}>
        {rows.map((row) => {
          const href = rowHref?.(row);
          const inner = (
            <>
              {titleCol ? <div className="font-semibold">{titleCol.cell(row)}</div> : null}
              <dl className="grid gap-1.5 text-sm">
                {lineCols.map((c) => (
                  <div key={c.key} className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">{c.header}</dt>
                    <dd className="min-w-0 text-end">{c.cell(row)}</dd>
                  </div>
                ))}
              </dl>
            </>
          );
          return (
            <li key={rowKey(row)}>
              {href ? (
                <Link href={href} className="grid press gap-2.5 p-4 hover:bg-muted/50">
                  {inner}
                </Link>
              ) : (
                <div className="grid gap-2.5 p-4">{inner}</div>
              )}
            </li>
          );
        })}
      </ul>
      {/* Desktop: table */}
      <div className="overflow-x-auto rounded-(--radius-2xl) bg-card shadow-(--shadow-card) max-md:hidden">
        <table className="w-full text-sm">
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead>
            <tr className="border-b border-border/70 text-start">
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={cn(
                    "px-4 py-3.5 text-start text-[0.8125rem] font-semibold whitespace-nowrap text-muted-foreground",
                    c.className,
                  )}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row) => {
              const href = rowHref?.(row);
              return (
                <tr
                  key={rowKey(row)}
                  className={cn(
                    "transition-colors duration-(--motion-fast)",
                    href && "relative hover:bg-muted/40",
                  )}
                >
                  {columns.map((c, i) => (
                    <td key={c.key} className={cn("px-4 py-3.5 align-middle", c.className)}>
                      {href && i === 0 ? (
                        <Link
                          href={href}
                          className="font-medium after:absolute after:inset-0 hover:underline"
                        >
                          {c.cell(row)}
                        </Link>
                      ) : (
                        c.cell(row)
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** A row of filter links (pills) that marks the active one. */
export function FilterPills({
  label,
  items,
}: {
  label: string;
  items: readonly { href: Route; label: ReactNode; active: boolean; count?: number | string }[];
}) {
  return (
    <nav aria-label={label} className="-mx-1 -my-1 [scrollbar-width:none] overflow-x-auto px-1 py-1">
      <ul className="flex w-max gap-1.5">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={item.active ? "true" : undefined}
              className={cn(
                "inline-flex h-9 press items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold whitespace-nowrap transition-[background-color,color,scale] duration-(--motion-fast)",
                item.active
                  ? "bg-foreground text-background"
                  : "bg-card text-foreground/75 shadow-(--shadow-control) hover:text-foreground",
              )}
            >
              {item.label}
              {item.count !== undefined ? (
                <span
                  className={cn(
                    "rounded-full px-1.5 text-xs tabular-nums",
                    item.active ? "bg-background/20" : "bg-muted",
                  )}
                >
                  {item.count}
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
