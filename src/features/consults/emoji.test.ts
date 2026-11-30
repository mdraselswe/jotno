import { describe, expect, it } from "vitest";
import { isEmojiOnly } from "./components/chat-thread";
import {
  cleanRecent,
  EMOJI_COLUMNS,
  EMOJI_GROUPS,
  gridMove,
  insertAt,
  pushRecent,
  RECENT_EMOJI_MAX,
} from "./emoji";

describe("EMOJI_GROUPS", () => {
  const all = Object.values(EMOJI_GROUPS).flat();

  it("fills whole grid rows, so arrow keys move in straight lines", () => {
    for (const list of Object.values(EMOJI_GROUPS)) expect(list.length % EMOJI_COLUMNS).toBe(0);
  });

  it("has no repeats", () => {
    expect(new Set(all).size).toBe(all.length);
  });

  it("is all emoji (each one shows large on its own in a bubble)", () => {
    for (const e of all) expect(isEmojiOnly(e), e).toBe(true);
  });
});

describe("insertAt", () => {
  it("puts the emoji at the caret", () => {
    expect(insertAt("hi there", 2, 2, "👍", 100)).toEqual({ text: "hi👍 there", caret: 4 });
  });

  it("replaces a selection, whichever way it was made", () => {
    expect(insertAt("hello world", 6, 11, "🐶", 100)).toEqual({ text: "hello 🐶", caret: 8 });
    expect(insertAt("hello world", 11, 6, "🐶", 100)).toEqual({ text: "hello 🐶", caret: 8 });
  });

  it("adds to an empty box or the end", () => {
    expect(insertAt("", 0, 0, "❤️", 100)).toEqual({ text: "❤️", caret: 2 });
    expect(insertAt("ok", 99, 99, "🙏", 100)).toEqual({ text: "ok🙏", caret: 4 });
    expect(insertAt("ok", Number.NaN, Number.NaN, "🙏", 100)).toEqual({ text: "ok🙏", caret: 4 });
  });

  it("refuses to pass the length limit", () => {
    expect(insertAt("abc", 3, 3, "👍", 4)).toBeNull();
    expect(insertAt("abc", 1, 3, "👍", 4)).toEqual({ text: "a👍", caret: 3 });
  });
});

describe("pushRecent", () => {
  it("moves the emoji to the front without repeating it", () => {
    expect(pushRecent(["😊", "👍", "🐶"], "👍")).toEqual(["👍", "😊", "🐶"]);
  });

  it("keeps at most one row", () => {
    const full = EMOJI_GROUPS.faces.slice(0, RECENT_EMOJI_MAX);
    const next = pushRecent(full, "🐶");
    expect(next).toHaveLength(RECENT_EMOJI_MAX);
    expect(next[0]).toBe("🐶");
  });
});

describe("cleanRecent", () => {
  it("drops anything that isn't a known emoji, repeats and extras", () => {
    expect(cleanRecent(["👍", "👍", "x", 3, "<script>", "🐶"])).toEqual(["👍", "🐶"]);
    expect(cleanRecent(EMOJI_GROUPS.animals)).toHaveLength(RECENT_EMOJI_MAX);
  });

  it("is empty for anything that isn't a list", () => {
    expect(cleanRecent(null)).toEqual([]);
    expect(cleanRecent("👍")).toEqual([]);
    expect(cleanRecent({ 0: "👍" })).toEqual([]);
  });
});

describe("gridMove", () => {
  it("moves by one sideways and by a row up and down", () => {
    expect(gridMove("ArrowRight", 0, 24)).toBe(1);
    expect(gridMove("ArrowLeft", 5, 24)).toBe(4);
    expect(gridMove("ArrowDown", 2, 24)).toBe(10);
    expect(gridMove("ArrowUp", 10, 24)).toBe(2);
  });

  it("stops at the edges", () => {
    expect(gridMove("ArrowLeft", 0, 24)).toBe(0);
    expect(gridMove("ArrowRight", 23, 24)).toBe(23);
    expect(gridMove("ArrowUp", 3, 24)).toBe(3);
    expect(gridMove("ArrowDown", 20, 24)).toBe(20);
  });

  it("jumps to the ends and ignores other keys", () => {
    expect(gridMove("Home", 12, 24)).toBe(0);
    expect(gridMove("End", 1, 24)).toBe(23);
    expect(gridMove("a", 1, 24)).toBeNull();
    expect(gridMove("ArrowDown", 0, 0)).toBeNull();
  });
});
