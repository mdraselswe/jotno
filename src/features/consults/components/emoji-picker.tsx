"use client";

import { Smile } from "lucide-react";
import { useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useT } from "@/i18n/client";
import { readStorage, STORAGE_KEYS, writeStorage } from "@/lib/storage";
import { cn } from "@/lib/utils";
import { cleanRecent, EMOJI_GROUP_ORDER, EMOJI_GROUPS, gridMove, pushRecent } from "../emoji";

/**
 * The smiley button in the message box and its small emoji grid. Picking keeps
 * the grid open (several emoji in a row); Escape or a tap outside closes it.
 * On a keyboard and mouse, focus goes back to the text box; on a phone it
 * doesn't, so the on-screen keyboard doesn't jump up after every emoji.
 */
export function EmojiPicker({
  onPick,
  returnFocus,
}: {
  onPick: (emoji: string) => void;
  /** The text box, to focus again when the grid closes (keyboard and mouse only). */
  returnFocus: RefObject<HTMLTextAreaElement | null>;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        type="button"
        aria-label={t("chatui.emoji.open")}
        className={cn(
          "grid size-10 shrink-0 place-items-center self-end rounded-full text-muted-foreground transition-colors duration-(--motion-fast) hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
          open && "text-primary",
        )}
      >
        <Smile aria-hidden="true" className="size-5.5" />
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={8}
        aria-label={t("chatui.emoji.title")}
        finalFocus={(type) => (type === "touch" ? false : returnFocus.current)}
        className="w-[min(20.5rem,calc(100vw-1rem))] gap-0 p-1.5"
      >
        <EmojiGrid onPick={onPick} />
      </PopoverContent>
    </Popover>
  );
}

/** Mounted only while open, so the stored list is read then (never during server HTML). */
function EmojiGrid({ onPick }: { onPick: (emoji: string) => void }) {
  const t = useT();
  const [recent, setRecent] = useState(() => cleanRecent(readStorage(STORAGE_KEYS.recentEmoji, [])));
  // The list shown stays put while the grid is open: picking doesn't shuffle the row under the finger.
  const [shownRecent] = useState(recent);
  const [active, setActive] = useState(0);
  const grid = useRef<HTMLDivElement>(null);

  const sections = [
    ...(shownRecent.length > 0
      ? [{ key: "recent", label: t("chatui.emoji.recent"), list: shownRecent }]
      : []),
    ...EMOJI_GROUP_ORDER.map((g) => ({ key: g, label: t(`chatui.emoji.${g}`), list: EMOJI_GROUPS[g] })),
  ];
  const count = sections.reduce((n, s) => n + s.list.length, 0);

  function pick(emoji: string) {
    const next = pushRecent(recent, emoji);
    setRecent(next);
    writeStorage(STORAGE_KEYS.recentEmoji, next);
    onPick(emoji);
  }

  // One tab stop for the whole grid; arrows, Home and End move inside it.
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const to = gridMove(e.key, active, count);
    if (to === null) return;
    e.preventDefault();
    setActive(to);
    grid.current?.querySelectorAll<HTMLButtonElement>("button[data-emoji]")[to]?.focus();
  }

  let index = 0;
  return (
    <div
      ref={grid}
      onKeyDown={onKeyDown}
      className="max-h-[min(18rem,45dvh)] overflow-y-auto overscroll-contain"
    >
      {sections.map((s) => (
        <div key={s.key} role="group" aria-label={s.label} className="pb-1">
          <p aria-hidden="true" className="px-1.5 pt-1 pb-0.5 text-xs font-medium text-muted-foreground">
            {s.label}
          </p>
          <div className="grid grid-cols-8">
            {s.list.map((emoji) => {
              const i = index++;
              return (
                <button
                  key={`${s.key}-${emoji}`}
                  type="button"
                  data-emoji={emoji}
                  tabIndex={i === active ? 0 : -1}
                  onFocus={() => setActive(i)}
                  onClick={() => pick(emoji)}
                  className="grid aspect-square place-items-center rounded-(--radius-md) text-[1.375rem] leading-none transition-transform duration-(--motion-fast) ease-(--ease-press) hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:scale-90"
                >
                  {emoji}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
