"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import type { CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { THEME_MODES } from "@/config";
import { useTheme } from "@/hooks/use-theme";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

const ICONS = { system: Monitor, light: Sun, dark: Moon } as const;
const LABELS = { light: "theme.optLight", dark: "theme.optDark", system: "theme.optSystem" } as const;

/** Cycles system → light → dark. */
export function ThemeToggle() {
  const { mode, cycle } = useTheme();
  const t = useT();
  const Icon = ICONS[mode];
  const label = t(`theme.${mode}`);
  return (
    <Button variant="ghost" size="icon" onClick={cycle} aria-label={label} title={label}>
      <Icon aria-hidden="true" />
    </Button>
  );
}

/**
 * Light / dark / system as one A segmented control with words (settings):
 * a white thumb slides to the chosen mode (snap curve). The mode is the
 * browser's, so the server renders "system" and the thumb moves after mount.
 */
export function ThemeChoice() {
  const { mode, setMode } = useTheme();
  const t = useT();
  const index = THEME_MODES.indexOf(mode);
  return (
    <div
      role="radiogroup"
      aria-label={t("menu.theme")}
      style={{ "--n": THEME_MODES.length, "--seg": Math.max(index, 0) } as CSSProperties}
      className="relative grid auto-cols-fr grid-flow-col rounded-full bg-foreground/[0.06] p-[3px] dark:bg-foreground/10"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-[3px] start-[3px] w-[calc((100%-6px)/var(--n))] translate-x-[calc(var(--seg)*100%)] rounded-full bg-card shadow-[0_1px_2px_var(--shade-1),0_3px_8px_-2px_var(--shade-2)] transition-[translate] duration-(--motion-slow) ease-snap rtl:-translate-x-[calc(var(--seg)*100%)] dark:bg-popover"
      />
      {THEME_MODES.map((m) => {
        const Icon = ICONS[m];
        const on = m === mode;
        return (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setMode(m)}
            className={cn(
              "relative flex h-10 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors duration-(--motion-fast) outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
              on ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon aria-hidden="true" className="size-4" />
            <span className="truncate">{t(LABELS[m])}</span>
          </button>
        );
      })}
    </div>
  );
}
