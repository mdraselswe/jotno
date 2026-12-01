import { ChevronRight, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A's inset grouped list (ADR 0017): white rounded groups on the grey page,
 * rows at least 62px, hairlines that start after the icon tile, a coloured
 * icon tile, a trailing value, tag or chevron. Server-safe.
 */

const TILE = {
  blue: "bg-tile-blue",
  orange: "bg-tile-orange",
  green: "bg-tile-green",
  amber: "bg-tile-amber",
  red: "bg-tile-red",
  violet: "bg-tile-violet",
  pink: "bg-tile-pink",
  teal: "bg-tile-teal",
  gray: "bg-tile-gray",
} as const;
export type TileTone = keyof typeof TILE;

const TILE_SIZE = {
  sm: "size-7 rounded-[0.5rem] [&_svg]:size-4",
  md: "size-[2.125rem] rounded-[0.625rem] [&_svg]:size-[1.125rem]",
  lg: "size-11 rounded-[0.8rem] [&_svg]:size-5.5",
} as const;

/** A coloured square with a white glyph: what the row is about, at a glance. */
export function IconTile({
  icon: Icon,
  tone = "blue",
  size = "md",
  className,
}: {
  icon: LucideIcon;
  tone?: TileTone;
  size?: keyof typeof TILE_SIZE;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("grid shrink-0 place-items-center text-white", TILE[tone], TILE_SIZE[size], className)}
    >
      <Icon strokeWidth={2.2} />
    </span>
  );
}

/** A caption above a group ("এখন অনলাইন"), with an optional action on the end. */
export function GroupCaption({
  children,
  action,
  id,
  className,
}: {
  children: ReactNode;
  action?: ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex items-end justify-between gap-3 px-1 pb-2", className)}>
      <h2 id={id} className="flex items-center gap-2 text-[0.8125rem] font-semibold text-muted-foreground">
        {children}
      </h2>
      {action ? <div className="shrink-0 text-sm font-semibold">{action}</div> : null}
    </div>
  );
}

/**
 * The group: a white rounded list. `inset` is where hairlines start (the
 * width of the row's leading tile plus padding); 0 for full-width lines.
 */
export function GroupedList({
  children,
  label,
  labelledBy,
  inset,
  className,
}: {
  children: ReactNode;
  label?: string;
  labelledBy?: string;
  inset?: string;
  className?: string;
}) {
  return (
    <ul
      aria-label={label}
      aria-labelledby={labelledBy}
      style={inset ? ({ "--inset": inset } as CSSProperties) : undefined}
      className={cn("grouped shadow-(--shadow-card)", className)}
    >
      {children}
    </ul>
  );
}

/** A caption and its group, as one section. */
export function GroupedSection({
  title,
  action,
  id,
  inset,
  children,
  className,
}: {
  title: ReactNode;
  action?: ReactNode;
  id: string;
  inset?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={cn("grid min-w-0", className)}>
      <GroupCaption id={id} action={action}>
        {title}
      </GroupCaption>
      <GroupedList inset={inset}>{children}</GroupedList>
    </section>
  );
}

/**
 * One row. `lead` is an IconTile, an avatar or nothing; `trail` a value, a
 * StatusBadge or a button. With `href` the whole row is a link (press dip,
 * hover fill, chevron).
 */
export function GroupedRow({
  lead,
  title,
  sub,
  trail,
  href,
  chevron = Boolean(href),
  wrap = false,
  className,
  style,
}: {
  lead?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  trail?: ReactNode;
  href?: Route;
  chevron?: boolean;
  /** Let the title and sub wrap instead of cutting them off (narrow rails, Bangla). */
  wrap?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const fit = wrap ? "text-pretty" : "truncate";
  const body = (
    <>
      {lead}
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className={cn(fit, "text-[0.9375rem] leading-snug font-semibold")}>{title}</span>
        {sub ? (
          <span className={cn(fit, "text-[0.8125rem] leading-snug text-muted-foreground")}>{sub}</span>
        ) : null}
      </span>
      {trail ? (
        <span className="flex shrink-0 items-center gap-2 text-sm text-muted-foreground">{trail}</span>
      ) : null}
      {chevron ? (
        <ChevronRight
          aria-hidden="true"
          className="size-4.5 shrink-0 text-muted-foreground/70 rtl:rotate-180"
        />
      ) : null}
    </>
  );
  const row = "flex min-h-[3.875rem] items-center gap-3 px-3.5 py-2.5";
  return (
    <li style={style} className={className}>
      {href ? (
        <Link
          href={href}
          className={cn(
            row,
            "press outline-none hover:bg-muted/60 focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset",
          )}
        >
          {body}
        </Link>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  );
}

/** Key → value rows (an info panel, an order summary). */
export function InfoRows({
  rows,
  className,
}: {
  rows: readonly { label: ReactNode; value: ReactNode; key?: string }[];
  className?: string;
}) {
  return (
    <dl className={cn("grouped shadow-(--shadow-card) [--inset:0.875rem]", className)}>
      {rows.map((r, i) => (
        <div
          key={r.key ?? i}
          data-row
          className="flex min-h-12 items-center justify-between gap-4 px-3.5 py-2.5 text-sm"
        >
          <dt className="text-muted-foreground">{r.label}</dt>
          <dd className="min-w-0 text-end font-semibold">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}
