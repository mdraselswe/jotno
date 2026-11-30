/**
 * The chat's emoji picker data and pure helpers (no React, unit-tested).
 *
 * A short hand-picked set instead of a full picker library: phones already
 * have an emoji keyboard, so this mostly serves desktops, and a full set would
 * add hundreds of KB. Only emoji from Unicode 12 or older, so older Android
 * phones (common in Bangladesh) draw them instead of empty boxes. Each group
 * is a multiple of the grid's column count, so arrow keys move in straight lines.
 */

/** Columns in the picker grid (the arrow-key maths uses it too). */
export const EMOJI_COLUMNS = 8;

/** How many recently used emoji to keep (one row). */
export const RECENT_EMOJI_MAX = EMOJI_COLUMNS;

/** One row of the grid per line, emoji separated by spaces. */
const rows = (lines: string) => lines.trim().split(/\s+/u);

export const EMOJI_GROUPS = {
  faces: rows(`
    😊 🙂 😀 😂 😍 🥰 😘 😉
    🤔 😮 😟 😢 😭 🥺 😴 😡
    🤒 🤕 😷 🤢 😅 😌 🙄 😇
  `),
  hands: rows(`
    👍 👎 👌 🙏 👏 🤝 💪 👋
    ❤️ 🧡 💛 💚 💙 💜 🤍 💔
    ✅ ❌ ⚠️ ❓ ❗ 💯 ✨ 🎉
  `),
  animals: rows(`
    🐶 🐕 🐩 🐱 🐈 🐾 🐄 🐂
    🐐 🐑 🐓 🐔 🐤 🦆 🐇 🐹
    🐭 🐟 🐠 🦜 🐢 🐎 🐷 🐦
  `),
  care: rows(`
    💊 💉 🩺 🩹 🌡️ 🏥 🦴 🥩
    🥕 🌾 💧 🍼 🛁 🧼 ⏰ 📅
  `),
} satisfies Record<string, string[]>;

export type EmojiGroup = keyof typeof EMOJI_GROUPS;
export const EMOJI_GROUP_ORDER: readonly EmojiGroup[] = ["faces", "hands", "animals", "care"];

/** Every emoji the picker offers (recently used ones must come from here). */
const KNOWN = new Set<string>(Object.values(EMOJI_GROUPS).flat());

/**
 * Puts `emoji` in place of the selection `[start, end)` (or at the caret).
 * Returns null when the result would pass `maxLength` (the text box's limit).
 */
export function insertAt(
  text: string,
  start: number,
  end: number,
  emoji: string,
  maxLength: number,
): { text: string; caret: number } | null {
  const from = clamp(Math.min(start, end), 0, text.length);
  const to = clamp(Math.max(start, end), 0, text.length);
  const next = text.slice(0, from) + emoji + text.slice(to);
  if (next.length > maxLength) return null;
  return { text: next, caret: from + emoji.length };
}

const clamp = (n: number, min: number, max: number) =>
  Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : max;

/** The recently used list with `emoji` moved to the front, at most `max` long. */
export function pushRecent(recent: readonly string[], emoji: string, max = RECENT_EMOJI_MAX): string[] {
  return [emoji, ...recent.filter((e) => e !== emoji)].slice(0, max);
}

/** A stored recent list read back from localStorage: only known emoji, no repeats, never too long. */
export function cleanRecent(value: unknown, max = RECENT_EMOJI_MAX): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const e of value) {
    if (typeof e === "string" && KNOWN.has(e) && !out.includes(e)) out.push(e);
    if (out.length === max) break;
  }
  return out;
}

/**
 * Where focus goes from `index` for a key in a grid of `count` cells and
 * `columns` columns, or null if the key doesn't move it.
 */
export function gridMove(key: string, index: number, count: number, columns = EMOJI_COLUMNS): number | null {
  if (count === 0) return null;
  const last = count - 1;
  switch (key) {
    case "ArrowRight":
      return Math.min(last, index + 1);
    case "ArrowLeft":
      return Math.max(0, index - 1);
    case "ArrowDown":
      return index + columns <= last ? index + columns : index;
    case "ArrowUp":
      return index - columns >= 0 ? index - columns : index;
    case "Home":
      return 0;
    case "End":
      return last;
    default:
      return null;
  }
}
