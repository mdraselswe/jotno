import { describe, expect, it } from "vitest";
import {
  escapeInline,
  parseBlocks,
  parseInline,
  plainText,
  readingMinutes,
  serializeRuns,
  type Run,
} from "./blocks";

describe("parseBlocks", () => {
  it("splits headings, paragraphs and lists", () => {
    const body = "Intro line one\nline two\n\n## Signs\n- not eating\n- hiding\nAfter list\n\n\nEnd";
    expect(parseBlocks(body)).toEqual([
      { type: "p", text: "Intro line one line two" },
      { type: "h", text: "Signs" },
      { type: "ul", items: ["not eating", "hiding"] },
      { type: "p", text: "After list" },
      { type: "p", text: "End" },
    ]);
  });

  it("treats markup as text", () => {
    expect(parseBlocks("<script>x</script>")).toEqual([{ type: "p", text: "<script>x</script>" }]);
  });

  it("handles Windows line endings and empty input", () => {
    expect(parseBlocks("a\r\n\r\nb")).toEqual([
      { type: "p", text: "a" },
      { type: "p", text: "b" },
    ]);
    expect(parseBlocks("")).toEqual([]);
  });
});

describe("readingMinutes", () => {
  it("is at least one minute", () => {
    expect(readingMinutes("short")).toBe(1);
    expect(readingMinutes(Array.from({ length: 1000 }, () => "word").join(" "))).toBe(5);
  });
});

describe("lists", () => {
  it("reads numbered lists apart from bullet lists", () => {
    expect(parseBlocks("1. one\n2) two\n- dot")).toEqual([
      { type: "ol", items: ["one", "two"] },
      { type: "ul", items: ["dot"] },
    ]);
  });
  it("keeps an escaped start as a paragraph", () => {
    expect(parseBlocks("\\## not a heading\n\n\\1. not a list")).toEqual([
      { type: "p", text: "## not a heading" },
      { type: "p", text: "1. not a list" },
    ]);
  });
});

describe("inline marks", () => {
  it("reads bold, italic, underline and links", () => {
    expect(parseInline("a **b** __c__ ++d++ [e](https://x.com/p)")).toEqual([
      { text: "a " },
      { text: "b", bold: true },
      { text: " " },
      { text: "c", italic: true },
      { text: " " },
      { text: "d", underline: true },
      { text: " " },
      { text: "e", href: "https://x.com/p" },
    ]);
  });
  it("nests marks", () => {
    expect(parseInline("**a __b__**")).toEqual([
      { text: "a ", bold: true },
      { text: "b", bold: true, italic: true },
    ]);
  });
  it("leaves lone marks, escapes and unsafe links as text", () => {
    expect(parseInline("2 * 3 ** 4")).toEqual([{ text: "2 * 3 ** 4" }]);
    expect(parseInline("\\*\\*not\\*\\*")).toEqual([{ text: "**not**" }]);
    expect(parseInline("[x](javascript:alert(1))")).toEqual([{ text: "[x](javascript:alert(1))" }]);
  });
  it("plain text drops the marks", () => {
    expect(plainText("## **Hi**\n\nsee [here](https://x.com) and __this__\n- ++one++")).toBe(
      "Hi\nsee here and this\none",
    );
  });
});

describe("serializeRuns", () => {
  const roundTrip = (runs: Run[]) => parseInline(serializeRuns(runs));
  it("writes what parseInline reads back", () => {
    const cases: Run[][] = [
      [{ text: "plain" }],
      [{ text: "a", bold: true }, { text: "b", bold: true, italic: true }, { text: "c" }],
      [
        { text: "a", italic: true },
        { text: "b", bold: true },
      ],
      [{ text: "x", bold: true, italic: true, underline: true }],
      [
        { text: "go ", href: "https://x.com" },
        { text: "here", href: "https://x.com", bold: true },
      ],
      [{ text: "C++ and 2*3 [a] _b_ \\" }],
    ];
    for (const runs of cases) expect(roundTrip(runs)).toEqual(runs);
  });
  it("keeps spaces outside the marks", () => {
    expect(serializeRuns([{ text: " a ", bold: true }, { text: "b" }])).toBe(" **a** b");
  });
  it("drops links that aren't http(s)", () => {
    expect(serializeRuns([{ text: "x", href: "javascript:alert(1)" }])).toBe("x");
  });
  it("escapes every mark character", () => {
    expect(escapeInline("*_+[]\\")).toBe("\\*\\_\\+\\[\\]\\\\");
  });
});
