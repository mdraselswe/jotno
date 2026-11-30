import { cn } from "@/lib/utils";

const TONE = {
  green: "text-tile-green",
  amber: "text-tile-amber",
  red: "text-tile-red",
  blue: "text-tile-blue",
} as const;

/**
 * A's mini ring (ADR 0017): how far along something is (0–100), in the
 * status colour. The arc draws in on mount (CSS @starting-style). Purely
 * visual: the label next to it says the same thing in words.
 */
export function HealthRing({
  value,
  tone = "green",
  size = 30,
  className,
}: {
  value: number;
  tone?: keyof typeof TONE;
  size?: number;
  className?: string;
}) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 36 36"
      width={size}
      height={size}
      className={cn("shrink-0 -rotate-90", TONE[tone], className)}
    >
      <circle
        cx="18"
        cy="18"
        r="15"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.16"
        strokeWidth="4.5"
      />
      <circle
        cx="18"
        cy="18"
        r="15"
        fill="none"
        stroke="currentColor"
        strokeWidth="4.5"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray="100"
        strokeDashoffset={100 - v}
        className="ring-arc"
      />
    </svg>
  );
}
