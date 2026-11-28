"use client";

import { cn } from "@/lib/utils";

/**
 * A pledge someone must accept (adopter or poster): the whole text is the
 * label, so tapping anywhere on it ticks the box, and a screen reader reads it all.
 */
export function PledgeCheckbox({
  id,
  checked,
  onChange,
  children,
  className,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        "flex cursor-pointer gap-3 rounded-(--radius-xl) p-4 text-sm leading-relaxed text-pretty ring-2 transition-colors duration-(--motion-fast) has-focus-visible:ring-ring/60",
        checked ? "bg-success/10 ring-success/50" : "bg-warning/12 ring-warning/50",
        className,
      )}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-5 shrink-0 cursor-pointer accent-primary"
      />
      <span>{children}</span>
    </label>
  );
}
