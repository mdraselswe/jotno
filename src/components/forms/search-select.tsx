"use client";

import { Combobox } from "@base-ui/react/combobox";
import { CheckIcon, ChevronDownIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

export interface SearchOption {
  value: string;
  label: string;
  /** Other words that find it (the English name on a Bangla page, a code). */
  keywords?: string;
}

/** Case- and accent-loose text for matching ("Dhaka" ~ "dhaka"). */
const fold = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/\p{M}/gu, (m) => (/[ঀ-৿]/.test(m) ? m : ""))
    .toLowerCase()
    .trim();

/** Whether an option matches what was typed: every typed word in its label or keywords. */
export function optionMatches(option: SearchOption, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const hay = fold(`${option.label} ${option.keywords ?? ""}`);
  return words.every((w) => hay.includes(w));
}

/**
 * A dropdown you can type into, for long lists (64 districts, an area list,
 * breeds, vets): type to narrow, arrows and Enter to pick. Looks like the
 * other fields (design-knob tokens) in light and dark.
 */
export function SearchSelect({
  id,
  options,
  value,
  defaultValue = null,
  onChange,
  placeholder,
  name,
  required,
  disabled,
  invalid,
  clearable = false,
  describedBy,
  className,
}: {
  id: string;
  options: readonly SearchOption[];
  /** Controlled value; leave out (with `defaultValue` and `name`) for a plain form. */
  value?: string | null;
  defaultValue?: string | null;
  onChange?: (value: string | null) => void;
  placeholder?: string;
  /** Submits the chosen value in a plain form. */
  name?: string;
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  /** Show a clear (×) button once something is chosen. */
  clearable?: boolean;
  describedBy?: string;
  className?: string;
}) {
  const t = useT();
  const [own, setOwn] = useState(defaultValue);
  const current = value === undefined ? own : value;
  const selected = options.find((o) => o.value === current) ?? null;
  return (
    <Combobox.Root
      items={options}
      value={selected}
      onValueChange={(o: SearchOption | null) => {
        setOwn(o?.value ?? null);
        onChange?.(o?.value ?? null);
      }}
      itemToStringLabel={(o: SearchOption) => o.label}
      itemToStringValue={(o: SearchOption) => o.value}
      isItemEqualToValue={(a: SearchOption, b: SearchOption) => a.value === b.value}
      filter={(o: SearchOption, query: string) => optionMatches(o, query)}
      autoHighlight
      name={name}
      required={required}
      disabled={disabled}
    >
      <div className={cn("relative w-full min-w-0", className)}>
        <Combobox.Input
          id={id}
          placeholder={placeholder ?? t("search.typeToFind")}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          autoComplete="off"
          className={cn(
            "h-(--control-h) w-full min-w-0 rounded-(--control-radius) border-(length:--border-w) border-(--field-line) bg-(--field-bg) ps-(--control-px) text-base shadow-(--shadow-field) transition-[color,background-color,border-color,box-shadow] duration-(--motion-fast) outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:shadow-(--shadow-field-focus) focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:disabled:bg-input/80",
            clearable && selected ? "pe-16" : "pe-9",
          )}
        />
        <div className="absolute inset-y-0 end-1 flex items-center">
          {clearable && selected ? (
            <Combobox.Clear
              aria-label={t("search.clear")}
              className="grid size-7 place-items-center rounded-(--radius-md) text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <XIcon aria-hidden="true" className="size-4" />
            </Combobox.Clear>
          ) : null}
          <Combobox.Trigger
            aria-label={t("search.showAll")}
            className="grid size-7 place-items-center rounded-(--radius-md) text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ChevronDownIcon aria-hidden="true" className="size-4" />
          </Combobox.Trigger>
        </div>
      </div>
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={6} align="start" className="isolate z-50">
          <Combobox.Popup className="max-h-(--available-height) w-(--anchor-width) max-w-(--available-width) min-w-48 origin-(--transform-origin) overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-(--shadow-overlay) ring-(length:--border-w) ring-(--line) duration-(--motion-base) ease-(--ease-ui) motion-reduce:animate-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:duration-(--motion-fast) data-closed:fade-out-0 data-closed:zoom-out-95">
            <Combobox.Empty className="px-3 py-2.5 text-sm text-muted-foreground empty:p-0">
              {t("search.noMatch")}
            </Combobox.Empty>
            <Combobox.List className="max-h-[min(18rem,calc(var(--available-height)-0.5rem))] scroll-py-1 overflow-y-auto overscroll-contain p-1 data-empty:p-0">
              {(o: SearchOption) => (
                <Combobox.Item
                  key={o.value}
                  value={o}
                  className="relative flex min-h-9 w-full cursor-default items-center rounded-md py-1.5 ps-2 pe-8 text-sm outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50"
                >
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  <Combobox.ItemIndicator className="pointer-events-none absolute end-2 flex size-4 items-center justify-center">
                    <CheckIcon aria-hidden="true" className="size-4" />
                  </Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
