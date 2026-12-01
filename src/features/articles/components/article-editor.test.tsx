import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/i18n/client";
import { ArticleEditor } from "./article-editor";

// ProseMirror measures layout; jsdom has none.
Object.assign(Range.prototype, {
  getClientRects: () => [],
  getBoundingClientRect: () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }),
});
Object.assign(document, { elementFromPoint: () => null });

function setup(initial: string) {
  const onChange = vi.fn();
  render(
    <LocaleProvider locale="en">
      <p id="lbl">Text</p>
      <ArticleEditor id="body" labelledBy="lbl" initial={initial} onChange={onChange} />
    </LocaleProvider>,
  );
  return onChange;
}

afterEach(cleanup);

describe("ArticleEditor", () => {
  it("mounts with the toolbar and the stored text, formatted", async () => {
    setup("Hello **world**\n\n## Part\n\n- one\n- two");
    const box = await waitFor(() => {
      const el = document.getElementById("body");
      if (!el) throw new Error("not mounted");
      return el;
    });
    expect(box).toHaveAttribute("contenteditable", "true");
    expect(box).toHaveAttribute("role", "textbox");
    expect(box.querySelector("strong")).toHaveTextContent("world");
    expect(box.querySelector("h2")).toHaveTextContent("Part");
    expect(box.querySelectorAll("li")).toHaveLength(2);
    expect(screen.getByRole("toolbar", { name: "Formatting" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bold (Ctrl+B)" })).toBeInTheDocument();
  });

  it("writes formatting back as the body text", async () => {
    const onChange = setup("Hello world");
    await waitFor(() => expect(document.getElementById("body")).not.toBeNull());
    const box = document.getElementById("body") as HTMLElement;
    // Select everything (Ctrl+A), then bold, italic and a heading from the toolbar.
    await act(async () => {
      box.focus();
      fireEvent.keyDown(box, { key: "a", code: "KeyA", keyCode: 65, ctrlKey: true });
    });
    const bold = screen.getByRole("button", { name: "Bold (Ctrl+B)" });
    await act(async () => bold.click());
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith("**Hello world**"));
    await waitFor(() => expect(bold).toHaveAttribute("aria-pressed", "true"));
    await act(async () => screen.getByRole("button", { name: "Italic (Ctrl+I)" }).click());
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith("**__Hello world__**"));
    await act(async () => screen.getByRole("button", { name: "Heading" }).click());
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith("## **__Hello world__**"));
  });

  it("adds a link from the link box and refuses non-web addresses", async () => {
    const onChange = setup("See");
    await waitFor(() => expect(document.getElementById("body")).not.toBeNull());
    const box = document.getElementById("body") as HTMLElement;
    await act(async () => {
      box.focus();
      fireEvent.keyDown(box, { key: "a", code: "KeyA", keyCode: 65, ctrlKey: true });
    });
    await act(async () => screen.getByRole("button", { name: "Add a link" }).click());
    const input = screen.getByLabelText("Web address");
    await act(async () => fireEvent.change(input, { target: { value: "javascript:alert(1)" } }));
    await act(async () => screen.getByRole("button", { name: "Add link" }).click());
    expect(screen.getByRole("alert")).toHaveTextContent("doesn't look like a web address");
    await act(async () => fireEvent.change(input, { target: { value: "example.com/a(b)" } }));
    await act(async () => screen.getByRole("button", { name: "Add link" }).click());
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith("[See](https://example.com/a%28b%29)"));
  });
});
