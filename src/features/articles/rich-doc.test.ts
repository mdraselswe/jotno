import { describe, expect, it } from "vitest";
import { parseBlocks } from "./blocks";
import { bodyToDoc, docToBody, type DocNode } from "./rich-doc";

const p = (...content: DocNode[]): DocNode => ({ type: "paragraph", content });
const text = (t: string, ...marks: string[]): DocNode =>
  marks.length > 0
    ? { type: "text", text: t, marks: marks.map((type) => ({ type })) }
    : { type: "text", text: t };

describe("rich-doc", () => {
  it("round-trips a body through the editor document", () => {
    const body = [
      "Intro with **bold**, __italic__, ++underline++ and [a link](https://example.com/x).",
      "## Signs to **watch**",
      "- not eating\n- hiding",
      "1. call a vet\n2. keep warm",
      "\\## a paragraph that starts like a heading",
    ].join("\n\n");
    expect(docToBody(bodyToDoc(body))).toBe(body);
  });

  it("writes the editor's marks as the body format", () => {
    const doc: DocNode = {
      type: "doc",
      content: [
        p(text("Hi "), text("there", "bold", "italic"), text(" 2*3")),
        { type: "heading", attrs: { level: 2 }, content: [text("Care")] },
        {
          type: "orderedList",
          content: [
            { type: "listItem", content: [p(text("one"))] },
            {
              type: "listItem",
              content: [
                p(text("two")),
                { type: "bulletList", content: [{ type: "listItem", content: [p(text("nested"))] }] },
              ],
            },
          ],
        },
        p(),
        p(text("- not a list")),
      ],
    };
    expect(docToBody(doc)).toBe(
      "Hi **__there__** 2\\*3\n\n## Care\n\n1. one\n2. two\n3. nested\n\n\\- not a list",
    );
    expect(parseBlocks(docToBody(doc)).at(-1)).toEqual({ type: "p", text: "- not a list" });
  });

  it("keeps only http(s) links", () => {
    const doc: DocNode = {
      type: "doc",
      content: [
        p({ type: "text", text: "bad", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }),
      ],
    };
    expect(docToBody(doc)).toBe("bad");
  });

  it("starts an empty body with one empty paragraph", () => {
    expect(bodyToDoc("")).toEqual({ type: "doc", content: [{ type: "paragraph" }] });
    expect(docToBody(bodyToDoc(""))).toBe("");
  });

  it("reads old plain-text guides unchanged", () => {
    const old = "Intro line\n\n## Signs\n- not eating\n- hiding\n\nEnd";
    expect(docToBody(bodyToDoc(old))).toBe("Intro line\n\n## Signs\n\n- not eating\n- hiding\n\nEnd");
  });
});
