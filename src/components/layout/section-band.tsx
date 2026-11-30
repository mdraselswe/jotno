import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

// In dark mode a large soft tint reads muddy (brown amber, brick red), so it
// is used half-strength over the card colour there.
const TONES = {
  canvas: "bg-background",
  card: "bg-card",
  blue: "bg-soft-blue dark:bg-[color-mix(in_oklab,var(--soft-blue)_55%,var(--card))]",
  amber: "bg-soft-amber dark:bg-[color-mix(in_oklab,var(--soft-amber)_55%,var(--card))]",
  green: "bg-soft-green dark:bg-[color-mix(in_oklab,var(--soft-green)_55%,var(--card))]",
  red: "bg-soft-red dark:bg-[color-mix(in_oklab,var(--soft-red)_55%,var(--card))]",
  violet: "bg-soft-violet dark:bg-[color-mix(in_oklab,var(--soft-violet)_55%,var(--card))]",
  sun: "surface-sun",
  primary: "bg-primary text-primary-foreground",
} as const;

export type BandTone = keyof typeof TONES;

/** The band colour alone, for a page hero that keeps its own layout (listing pages). */
export function bandTone(tone: BandTone) {
  return TONES[tone];
}

const PAD = { lg: "py-20 sm:py-24 md:py-28", md: "py-12 md:py-16" } as const;

/** On a white band, inner cards become canvas-coloured wells (white on white reads as nothing). */
const WELLS = "contents [--card:var(--background)] [--shadow-card:0_0_#0000]";

/**
 * A full-width colour band for a marketing section, like the header and the
 * footer (A+C, ADR 0017): the colour runs edge to edge, so phones lose no
 * width to side gutters, and neighbouring bands alternate tones so sections
 * read apart. `className` lays out the content inside the page container.
 *
 * Large bands are tall enough at the bottom (5–7rem) for a peeking pet from
 * the next band to sit in (`size="md"` for quieter sections without one).
 * Bands never animate as a whole (inner headings and
 * photos rise in through ScrollScenes).
 */
export function SectionBand({
  tone = "card",
  size = "lg",
  className,
  children,
  hideEmpty = false,
  ...props
}: ComponentProps<"section"> & {
  tone?: BandTone;
  size?: keyof typeof PAD;
  /** For content that may render nothing (link lists from live counts): no heading, no band. */
  hideEmpty?: boolean;
}) {
  return (
    <section
      className={cn("relative", PAD[size], TONES[tone], hideEmpty && "[&:not(:has(h2))]:hidden")}
      {...props}
    >
      <div className={cn("relative container-page", className)}>
        {tone === "card" ? <div className={WELLS}>{children}</div> : children}
      </div>
    </section>
  );
}

/**
 * A call-out on its own rounded card, for the one or two sections that should
 * stand apart from the bands (emergency, joining as a vet). From `sm` up it
 * floats on the `band` tone; on phones it runs edge to edge like a band, so
 * no width is lost to double gutters. It rises in as it scrolls into view.
 */
export function SectionCallout({
  tone,
  band = "canvas",
  className,
  outerClassName,
  children,
  ...props
}: ComponentProps<"section"> & { tone: BandTone; band?: BandTone; outerClassName?: string }) {
  return (
    <section className={cn("relative sm:py-16", TONES[band], outerClassName)} {...props}>
      <div className="container-page max-sm:px-0">
        <div
          className={cn(
            "relative px-5 py-12 reveal sm:rounded-[2rem] sm:px-8 md:rounded-[2.25rem] md:px-12 md:py-14 lg:px-16",
            TONES[tone],
            className,
          )}
        >
          {children}
        </div>
      </div>
    </section>
  );
}
