import { parseBlocks, parseInline, serializeRuns, type Run } from "./blocks";

/**
 * The article editor's document (Tiptap's JSON, the few node types it keeps)
 * ⇄ the stored body text (blocks.ts). Pure, so both ways are tested.
 */
export interface DocMark {
  type: string;
  attrs?: Record<string, unknown>;
}
export interface DocNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  text?: string;
  marks?: DocMark[];
}

const textNodes = (runs: Run[]): DocNode[] =>
  runs.map((r) => {
    const marks: DocMark[] = [];
    if (r.href) marks.push({ type: "link", attrs: { href: r.href } });
    if (r.bold) marks.push({ type: "bold" });
    if (r.italic) marks.push({ type: "italic" });
    if (r.underline) marks.push({ type: "underline" });
    return marks.length > 0 ? { type: "text", text: r.text, marks } : { type: "text", text: r.text };
  });

const para = (text: string): DocNode => {
  const content = textNodes(parseInline(text));
  return content.length > 0 ? { type: "paragraph", content } : { type: "paragraph" };
};

/** Stored body → editor document. */
export function bodyToDoc(body: string): DocNode {
  const content: DocNode[] = parseBlocks(body).map((b) => {
    if (b.type === "h")
      return { type: "heading", attrs: { level: 2 }, content: textNodes(parseInline(b.text)) };
    if (b.type === "p") return para(b.text);
    return {
      type: b.type === "ol" ? "orderedList" : "bulletList",
      content: b.items.map((item) => ({ type: "listItem", content: [para(item)] })),
    };
  });
  return { type: "doc", content: content.length > 0 ? content : [{ type: "paragraph" }] };
}

/** A node's text runs (line breaks become spaces: a line is a paragraph in the body). */
function runsOf(node: DocNode): Run[] {
  const runs: Run[] = [];
  for (const child of node.content ?? []) {
    if (child.type === "hardBreak") {
      runs.push({ text: " " });
      continue;
    }
    if (child.type !== "text" || !child.text) continue;
    const run: Run = { text: child.text.replace(/\s*\n\s*/g, " ") };
    for (const m of child.marks ?? []) {
      if (m.type === "bold") run.bold = true;
      else if (m.type === "italic") run.italic = true;
      else if (m.type === "underline") run.underline = true;
      else if (m.type === "link" && typeof m.attrs?.href === "string") run.href = m.attrs.href;
    }
    runs.push(run);
  }
  return runs;
}

/** A line that would read as a heading or list item, kept as a paragraph. */
const looksLikeBlock = /^(?:## |[-•] |\d{1,3}[.)] )/;

/** One list item's text: its paragraphs on one line; nested lists become items of their own. */
function listItems(list: DocNode): string[] {
  const out: string[] = [];
  for (const item of list.content ?? []) {
    const lines: string[] = [];
    const nested: string[] = [];
    for (const child of item.content ?? []) {
      if (child.type === "bulletList" || child.type === "orderedList") nested.push(...listItems(child));
      else lines.push(serializeRuns(runsOf(child)).trim());
    }
    const line = lines.filter(Boolean).join(" ");
    if (line) out.push(line);
    out.push(...nested);
  }
  return out;
}

/** Editor document → stored body. */
export function docToBody(doc: DocNode): string {
  const blocks: string[] = [];
  const walk = (nodes: DocNode[]) => {
    for (const node of nodes) {
      if (node.type === "heading") {
        const line = serializeRuns(runsOf(node)).trim();
        if (line) blocks.push(`## ${line}`);
      } else if (node.type === "bulletList" || node.type === "orderedList") {
        const items = listItems(node);
        if (items.length > 0)
          blocks.push(
            items.map((t, i) => (node.type === "orderedList" ? `${i + 1}. ${t}` : `- ${t}`)).join("\n"),
          );
      } else if (node.type === "paragraph") {
        const line = serializeRuns(runsOf(node)).trim();
        if (line) blocks.push(looksLikeBlock.test(line) ? `\\${line}` : line);
      } else if (node.content) {
        walk(node.content); // anything else pasted in (a quote, say): keep its text
      }
    }
  };
  walk(doc.content ?? []);
  return blocks.join("\n\n");
}
