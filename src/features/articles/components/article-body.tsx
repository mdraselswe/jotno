import type { ReactNode } from "react";
import { parseBlocks, parseInline, plainInline, type Block, type Run } from "../blocks";

/** Anchor id of the n-th heading in an article body (for the table of contents). */
export const headingId = (n: number) => `part-${n + 1}`;

/** The article's "## " headings, in order, without their marks: the table of contents. */
export function articleHeadings(body: string): string[] {
  return parseBlocks(body)
    .filter((b): b is Extract<Block, { type: "h" }> => b.type === "h")
    .map((b) => plainInline(b.text));
}

/** One run of text with its marks, as elements (never HTML). */
function RunText({ run }: { run: Run }) {
  let node: ReactNode = run.text;
  if (run.underline) node = <u className="decoration-primary/60 underline-offset-4">{node}</u>;
  if (run.italic) node = <em>{node}</em>;
  if (run.bold) node = <strong className="font-semibold text-foreground">{node}</strong>;
  if (run.href)
    node = (
      // Vets' links leave the site: no ranking credit, no window.opener.
      <a
        href={run.href}
        target="_blank"
        rel="nofollow ugc noopener noreferrer"
        className="font-medium text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
      >
        {node}
      </a>
    );
  return node;
}

/** A line of the body with its bold, italic, underline and links. */
export function Inline({ text }: { text: string }) {
  return parseInline(text).map((run, i) => <RunText key={i} run={run} />);
}

/**
 * Renders an article body (plain text rules, never HTML) with reading
 * typography: a comfortable measure, a larger first paragraph, roomy headings
 * that leave space under the floating header when jumped to.
 */
export function ArticleBody({ body }: { body: string }) {
  const blocks = parseBlocks(body);
  const headingIndex = blocks.map((b, i) => blocks.slice(0, i).filter((x) => x.type === "h").length);
  const lead = blocks.findIndex((b) => b.type === "p");
  return (
    <div className="grid max-w-[68ch] gap-5 text-[1.0625rem] leading-[1.8] text-pretty text-foreground/90 md:text-lg">
      {blocks.map((b, i) =>
        b.type === "h" ? (
          <h2
            key={i}
            id={headingId(headingIndex[i] ?? 0)}
            className="mt-6 scroll-mt-28 font-heading text-2xl leading-snug font-bold tracking-tight text-balance text-foreground md:text-[1.75rem]"
          >
            <Inline text={b.text} />
          </h2>
        ) : b.type === "ul" || b.type === "ol" ? (
          <List key={i} ordered={b.type === "ol"} items={b.items} />
        ) : (
          <p key={i} className={i === lead ? "text-lg leading-[1.75] text-foreground md:text-xl" : undefined}>
            <Inline text={b.text} />
          </p>
        ),
      )}
    </div>
  );
}

function List({ ordered, items }: { ordered: boolean; items: string[] }) {
  const Tag = ordered ? "ol" : "ul";
  return (
    <Tag className="grid gap-2 ps-6">
      {items.map((item, j) => (
        <li
          key={j}
          className={
            ordered
              ? "list-decimal ps-1 marker:font-semibold marker:text-primary"
              : "list-disc ps-1 marker:text-primary"
          }
        >
          <Inline text={item} />
        </li>
      ))}
    </Tag>
  );
}
