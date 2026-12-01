/**
 * Article bodies are plain text with a few light rules, and nothing is ever
 * rendered as HTML. Vets write them in a formatting editor (article-editor)
 * that reads and writes this text, so they never see the marks:
 *   "## Heading" on its own line, "- item" / "1. item" lines for lists,
 *   a blank line between paragraphs; inside a line **bold**, __italic__,
 *   ++underline++ and [text](https://link). A backslash keeps a mark as text.
 */
export type Block =
  | { type: "h"; text: string }
  | { type: "p"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] };

const LIST_ITEM = /^(?:[-*•]|\d{1,3}[.)]) /;
/** "\## not a heading", "\- not a list", "\1. not a list": a paragraph that starts with a mark. */
const ESCAPED_START = /^\\[#\-•\d]/;

export function parseBlocks(body: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: string[] = [];
  let kind: "ul" | "ol" = "ul";
  const endList = () => {
    if (list.length > 0) blocks.push({ type: kind, items: list });
    list = [];
  };
  const endPara = () => {
    if (para.length > 0) blocks.push({ type: "p", text: para.join(" ") });
    para = [];
  };
  for (const raw of body.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (line === "") {
      endPara();
      endList();
    } else if (line.startsWith("## ")) {
      endPara();
      endList();
      blocks.push({ type: "h", text: line.slice(3).trim() });
    } else if (LIST_ITEM.test(line)) {
      endPara();
      const next = /^\d/.test(line) ? "ol" : "ul";
      if (next !== kind) endList();
      kind = next;
      list.push(line.replace(LIST_ITEM, "").trim());
    } else {
      endList();
      para.push(ESCAPED_START.test(line) ? line.slice(1) : line);
    }
  }
  endPara();
  endList();
  return blocks;
}

/** A stretch of text with the same formatting. */
export interface Run {
  text: string;
  bold?: true;
  italic?: true;
  underline?: true;
  /** Always http(s). */
  href?: string;
}
export type Marks = Omit<Run, "text">;

/** Characters a backslash keeps as text. */
const ESCAPABLE = new Set(["\\", "*", "_", "+", "[", "]"]);

interface Rule {
  re: RegExp;
  marks: (m: RegExpExecArray) => Marks;
}
// Each mark is a different doubled character, so neighbours never blur
// together. Sticky (`y`): each is tried at one position; the lookaheads let
// a mark end with an escaped character of its own kind.
const RULES: Rule[] = [
  { re: /\[((?:\\.|[^\]\\])+)\]\((https?:\/\/[^\s()<>]+)\)/y, marks: (m) => ({ href: m[2] ?? "" }) },
  { re: /\*\*((?:\\.|[^\\])+?)\*\*(?!\*)/y, marks: () => ({ bold: true }) },
  { re: /__((?:\\.|[^\\])+?)__(?!_)/y, marks: () => ({ italic: true }) },
  { re: /\+\+((?:\\.|[^\\])+?)\+\+(?!\+)/y, marks: () => ({ underline: true }) },
];

const sameMarks = (a: Marks, b: Marks) =>
  a.bold === b.bold && a.italic === b.italic && a.underline === b.underline && a.href === b.href;

/** A line's formatting marks → runs of text. Marks without a partner stay as text. */
export function parseInline(src: string, marks: Marks = {}): Run[] {
  const runs: Run[] = [];
  const push = (run: Run) => {
    if (!run.text) return;
    const last = runs.at(-1);
    if (last && sameMarks(last, run)) last.text += run.text;
    else runs.push({ ...run });
  };
  let text = "";
  const flushText = () => {
    push({ ...marks, text });
    text = "";
  };
  let i = 0;
  outer: while (i < src.length) {
    const c = src.charAt(i);
    if (c === "\\" && ESCAPABLE.has(src.charAt(i + 1))) {
      text += src.charAt(i + 1);
      i += 2;
      continue;
    }
    if (c === "[" || c === "*" || c === "_" || c === "+") {
      for (const rule of RULES) {
        rule.re.lastIndex = i;
        const m = rule.re.exec(src);
        if (!m) continue;
        flushText();
        for (const run of parseInline(m[1] ?? "", { ...marks, ...rule.marks(m) })) push(run);
        i += m[0].length;
        continue outer;
      }
    }
    text += c;
    i += 1;
  }
  flushText();
  return runs;
}

/** A line without its marks: for the table of contents, descriptions and counts. */
export function plainInline(src: string): string {
  return parseInline(src)
    .map((r) => r.text)
    .join("");
}

/** The whole body as plain text, a line per paragraph or list item. */
export function plainText(body: string): string {
  return parseBlocks(body)
    .flatMap((b) => (b.type === "h" || b.type === "p" ? [b.text] : b.items))
    .map(plainInline)
    .join("\n");
}

/** Text → the body format: the characters that would start a mark are kept as text. */
export function escapeInline(text: string): string {
  return text.replace(/[\\*_[\]+]/g, (c) => `\\${c}`);
}

const SAFE_HREF = /^https?:\/\/[^\s()<>]+$/;

const MARKS = [
  ["bold", "**"],
  ["italic", "__"],
  ["underline", "++"],
] as const;
type MarkName = (typeof MARKS)[number][0];
const DELIM = Object.fromEntries(MARKS) as Record<MarkName, string>;

/**
 * Runs → one line of the body format (the editor's side of `parseInline`).
 * Marks open in a fixed order and stay open across neighbouring runs that
 * share them; spaces at a run's edges stay outside the marks.
 */
export function serializeRuns(runs: readonly Run[]): string {
  let out = "";
  let open: MarkName[] = [];
  let pending = ""; // trailing spaces, written after the next closes
  const close = (from: number) => {
    out += open
      .slice(from)
      .reverse()
      .map((m) => DELIM[m])
      .join("");
    open = open.slice(0, from);
  };
  let i = 0;
  while (i < runs.length) {
    const run = runs[i] as Run;
    if (run.href) {
      // A link spans every following run with the same href; it closes the marks around it.
      const href = run.href;
      const inside: Run[] = [];
      while (i < runs.length && (runs[i] as Run).href === href) {
        inside.push({ ...(runs[i] as Run), href: undefined });
        i += 1;
      }
      close(0);
      const label = serializeRuns(inside);
      out += pending + (SAFE_HREF.test(href) && label.trim() ? `[${label}](${href})` : label);
      pending = "";
      continue;
    }
    i += 1;
    const s = escapeInline(run.text);
    const core = s.trim();
    if (!core) {
      pending += s;
      continue;
    }
    const lead = s.slice(0, s.indexOf(core));
    const trail = s.slice(s.indexOf(core) + core.length);
    const want = MARKS.map(([m]) => m).filter((m) => run[m]);
    let keep = 0;
    while (keep < open.length && open[keep] === want[keep]) keep += 1;
    close(keep);
    out +=
      pending +
      lead +
      want
        .slice(keep)
        .map((m) => DELIM[m])
        .join("") +
      core;
    open = want;
    pending = trail;
  }
  close(0);
  return out + pending;
}

/** Rough reading time: ~200 words a minute, at least one. */
export function readingMinutes(body: string): number {
  const words = plainText(body).trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}
