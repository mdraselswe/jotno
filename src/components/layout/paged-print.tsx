"use client";

import { useEffect, useRef } from "react";

/**
 * Printing in WebKit (Safari, and every browser on an iPhone or iPad): WebKit
 * repeats neither a table header nor `position: fixed` boxes on each page, so
 * the DocSheet's frame would print once, in the wrong place. Here the page
 * builds the pages itself: it measures the sheet's `data-doc-block` pieces at
 * paper size, deals them into page boxes (each with the letterhead, footer and
 * watermark), and prints those instead (globals.css, `data-print="paged"`).
 * Chrome and Firefox keep their own repeating frame. Renders after the
 * DocSheet's `<article>`; `?print=paged` forces it for testing.
 */
export function PagedPrint() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sheet = ref.current?.previousElementSibling;
    if (!(sheet instanceof HTMLElement) || !pagedPrint()) return;
    const root = document.documentElement;
    root.dataset.print = "paged";
    // The pages go straight into <body>, the only thing printed: no page wrapper
    // narrower than the paper to shrink them.
    const out = document.createElement("div");
    out.className = "doc-pages";
    out.setAttribute("aria-hidden", "true");
    document.body.append(out);
    // Named pages are ignored in WebKit: no page margin for the whole printout.
    const style = document.createElement("style");
    style.textContent = "@page { margin: 0 }";
    document.head.append(style);

    let cancelled = false;
    const build = () => {
      if (!cancelled) buildPages(sheet, out);
    };
    void document.fonts.ready.then(build);
    // Again right before printing, with every font and image in place.
    window.addEventListener("beforeprint", build);
    return () => {
      cancelled = true;
      window.removeEventListener("beforeprint", build);
      style.remove();
      out.remove();
      delete root.dataset.print;
    };
  }, []);

  // Only marks the place: the sheet is the element before it.
  return <div ref={ref} hidden />;
}

/** WebKit, where the page boxes are needed (Chrome on iOS is WebKit too: "CriOS"). */
function pagedPrint(): boolean {
  if (new URLSearchParams(location.search).get("print") === "paged") return true;
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return ios || (/AppleWebKit/.test(ua) && !/(Chrome|Chromium|Edg|OPR|SamsungBrowser)\//.test(ua));
}

const PAGE =
  "doc-page doc-paper relative isolate flex h-(--doc-page-h) w-[210mm] flex-col overflow-hidden bg-card pb-(--doc-foot) text-card-foreground break-after-page [print-color-adjust:exact] last:break-after-auto";

/** A copy for a page box: no ids (the sheet keeps them), no links to them. */
function copy(el: Element): HTMLElement {
  const c = el.cloneNode(true) as HTMLElement;
  for (const n of [c, ...c.querySelectorAll("[id],[aria-labelledby]")]) {
    n.removeAttribute("id");
    n.removeAttribute("aria-labelledby");
  }
  return c;
}

/** The body with only blocks [from, to) left, and the containers they emptied removed. */
function slice(body: Element, from: number, to: number): HTMLElement {
  const c = copy(body);
  const wraps = [...c.querySelectorAll("*")].filter(
    (el) => !el.hasAttribute("data-doc-block") && el.querySelector("[data-doc-block]"),
  );
  c.querySelectorAll("[data-doc-block]").forEach((el, i) => {
    if (i < from || i >= to) el.remove();
  });
  for (const w of wraps.reverse()) if (!w.querySelector("[data-doc-block]")) w.remove();
  return c;
}

function buildPages(sheet: HTMLElement, out: HTMLElement) {
  const head = sheet.querySelector("[data-doc-head]");
  const body = sheet.querySelector("[data-doc-body]");
  const foot = sheet.querySelector("[data-doc-foot]");
  const mark = sheet.querySelector("[data-doc-mark]");
  if (!head || !body || !foot || !mark) return;
  const blocks = [...body.querySelectorAll("[data-doc-block]")];
  const total = blocks.length;

  // Measured off screen, at paper size, with the paper look (`doc-paper`).
  const host = document.createElement("div");
  host.className = "doc-measure";
  host.style.cssText = "position:absolute;left:-10000px;top:0;visibility:hidden;pointer-events:none";
  document.body.append(host);

  const pages: HTMLElement[] = [];
  let start = 0;
  do {
    const page = document.createElement("div");
    page.className = PAGE;
    const box = document.createElement("div");
    box.className = "min-h-0 flex-1 overflow-hidden";
    page.append(copy(mark), copy(head), box, copy(foot));
    host.append(page);
    const room = box.clientHeight;
    // Not laid out (hidden by something): keep the pages built before.
    if (room < 100) {
      host.remove();
      return;
    }
    const fits = (n: number) => {
      box.replaceChildren(slice(body, start, start + n));
      return (box.firstElementChild?.getBoundingClientRect().height ?? 0) <= room + 0.5;
    };
    // The most blocks that fit (at least one, so a page always moves on).
    let best = Math.min(1, total - start);
    let lo = 2;
    let hi = total - start;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (fits(mid)) {
        best = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    // A heading marked "keep" doesn't end a page alone.
    if (
      best > 1 &&
      start + best < total &&
      blocks[start + best - 1]?.getAttribute("data-doc-block") === "keep"
    ) {
      best -= 1;
    }
    fits(best);
    pages.push(page);
    start += best;
  } while (start < total);

  // Each page in a slot of the printed size (globals.css): the A4 page shrinks into it.
  out.replaceChildren(
    ...pages.map((page) => {
      const slot = document.createElement("div");
      slot.className = "doc-slot";
      slot.append(page);
      return slot;
    }),
  );
  host.remove();
}
