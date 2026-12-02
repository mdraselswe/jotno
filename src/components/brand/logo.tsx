import { useId, type CSSProperties } from "react";
import { MARK_CROSS, MARK_PAD, MARK_TOES, MARK_VIEWBOX } from "@/config/brand-mark";
import { cn } from "@/lib/utils";

/**
 * How the mark moves (globals.css → "the logo's motion"). Still with reduced motion.
 * - `intro`: once, on mount: the toes pop up one by one, then the cross opens.
 * - `header`: the intro, then a quiet toe tap every few seconds.
 * - `loader`: the toes light up in turn, for "we're checking, please wait" screens.
 */
export type LogoMotion = "intro" | "header" | "loader";

const MOTION: Record<LogoMotion, string> = {
  intro: "logo-intro",
  header: "logo-header",
  loader: "logo-loader",
};

/**
 * The Jotno mark: a paw in the brand colour with a rounded medical cross cut
 * out of its pad. On a brand-coloured panel pass `text-primary-foreground`.
 */
export function LogoMark({ className, motion }: { className?: string; motion?: LogoMotion }) {
  const mask = `jotno-cross-${useId().replace(/:/g, "")}`;
  return (
    <svg
      viewBox={MARK_VIEWBOX}
      aria-hidden="true"
      className={cn("size-8 shrink-0 text-primary", motion && MOTION[motion], className)}
    >
      <defs>
        <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
          <rect width="100" height="100" fill="white" />
          <g className="logo-cross" fill="black">
            {MARK_CROSS.map(([x, y, w, h, rx]) => (
              <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx={rx} />
            ))}
          </g>
        </mask>
      </defs>
      <g fill="currentColor">
        {MARK_TOES.map(([cx, cy, rx, ry, r], i) => (
          <g key={`${cx}-${cy}`} className="logo-toe" style={{ "--i": i } as CSSProperties}>
            <ellipse
              cx={cx}
              cy={cy}
              rx={rx}
              ry={ry}
              transform={`rotate(${r} ${cx} ${cy})`}
              className="transition-[translate] duration-(--motion-base) ease-out-expo group-hover:-translate-y-1"
              style={{ transitionDelay: `${i * 40}ms` }}
            />
          </g>
        ))}
        <g className="logo-pad">
          <path d={MARK_PAD} mask={`url(#${mask})`} />
        </g>
      </g>
    </svg>
  );
}

/**
 * Mark + wordmark ("Jotno" in Latin, "যত্ন" in Bangla). `motion`: see
 * `LogoMotion` (the header uses "header"; print and footers stay still).
 */
export function Logo({
  locale,
  className,
  motion,
}: {
  locale: string;
  className?: string;
  motion?: LogoMotion;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark motion={motion} />
      <span className="font-heading text-xl leading-none font-bold tracking-tight">
        {locale === "bn" ? "যত্ন" : "Jotno"}
      </span>
    </span>
  );
}
