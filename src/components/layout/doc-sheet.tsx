import type { ReactNode } from "react";
import { site } from "@/config";
import { MARK_CROSS, MARK_PAD, MARK_TOES, MARK_VIEWBOX } from "@/config/brand-mark";
import { cn } from "@/lib/utils";
import { PagedPrint } from "./paged-print";

/**
 * A printable document (invoice, prescription, poster) laid out like a
 * printed form: a fixed frame (brand bar, letterhead, a strip with who it is
 * for, footer, a faint Jotno watermark) and the document's own content
 * flowing inside it. Server-safe.
 *
 * On screen it is one card. On paper (A4, `@page doc` in globals.css) the frame
 * repeats on every page in the same place:
 * - the letterhead and strip sit in the table's `<thead>`, which the browser
 *   repeats at the top of each page. Chrome repeats a header only while it is
 *   at most a quarter of the page (74mm on A4), so on paper it is capped at
 *   68mm and its lines are clamped;
 * - the footer is `position: fixed` (printed at the foot of each page), and an
 *   empty `<tfoot>` of the same height keeps content from running under it;
 * - the watermark is fixed in the middle of each page.
 * The marks are drawn by `SheetMark`, which Chrome repeats on every page.
 * Content blocks use `break-inside-avoid`, so a medicine or a line never
 * splits across two pages.
 *
 * WebKit (Safari, every browser on an iPhone) repeats neither the table header
 * nor fixed boxes, so there `PagedPrint` builds the pages itself: it measures
 * the `data-doc-block` pieces of the content and deals them into page boxes,
 * each with its own letterhead, footer and watermark. Mark every piece that
 * may start a new page with `data-doc-block` (`="keep"`: keep with the next).
 * `paper:` styles apply on paper and inside those boxes; `frame:` only where
 * the browser repeats the frame itself.
 */
export function DocSheet({
  head,
  kind,
  meta,
  strip,
  children,
  footer,
  docRef,
  centered = false,
  label,
  className,
}: {
  /** The letterhead's left side: who issues it. */
  head?: ReactNode;
  /** What the document is ("Invoice"), big on the right. */
  kind?: string;
  /** Number, date…: label → value under the kind. */
  meta?: readonly { label: string; value: ReactNode }[];
  /** Who it is for (patient, bill-to): under the letterhead, on every page. */
  strip?: ReactNode;
  children: ReactNode;
  /** A line above the site's own footer (terms, a thank-you). */
  footer?: ReactNode;
  /** The document's number, in the footer of every page ("Rx 1A2B3C4D"). */
  docRef?: string;
  /** A poster: no letterhead row, content centred. */
  centered?: boolean;
  /** The sheet's accessible name, when no heading inside names it. */
  label?: string;
  className?: string;
}) {
  const host = new URL(site.url).host;
  return (
    <>
      <article
        data-no-reveal
        aria-label={label}
        className={cn(
          "doc-sheet relative isolate overflow-hidden rounded-(--radius-2xl) bg-card text-card-foreground shadow-(--shadow-card) ring-1 ring-foreground/8 [print-color-adjust:exact] print:overflow-visible print:rounded-none print:bg-transparent print:shadow-none print:ring-0",
          className,
        )}
      >
        {/* The watermark: behind everything, faint enough that text over it reads as on plain paper. */}
        <div
          aria-hidden="true"
          data-doc-mark
          className="pointer-events-none absolute inset-0 -z-10 grid place-items-center frame:fixed"
        >
          <SheetMark className="size-[min(78%,30rem)] -rotate-12 opacity-[0.055] dark:opacity-[0.07] paper:size-[120mm] paper:opacity-[0.05] dark:paper:opacity-[0.04]" />
        </div>

        <table className="w-full border-collapse">
          <thead>
            <tr>
              <td className="p-0">
                <div data-doc-head className="paper:max-h-[68mm] paper:overflow-hidden paper:pb-[5mm]">
                  <div aria-hidden="true" className="h-1.5 bg-primary" />
                  {centered ? null : (
                    <div className="grid gap-4 px-5 pt-5 sm:px-8 sm:pt-8 md:px-10 md:pt-10 paper:gap-3 paper:px-[14mm] paper:pt-[8mm]">
                      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4 border-b-2 border-foreground/80 pb-4 paper:flex-nowrap paper:pb-3">
                        <div className="grid min-w-0 flex-1 basis-56 gap-0.5">{head}</div>
                        {kind || meta ? (
                          <div className="grid justify-items-start gap-2 sm:justify-items-end sm:text-end paper:justify-items-end paper:text-end">
                            {kind ? (
                              <p className="font-heading text-2xl leading-none font-bold tracking-tight text-primary uppercase sm:text-3xl paper:text-3xl">
                                {kind}
                              </p>
                            ) : null}
                            {meta && meta.length > 0 ? (
                              <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-sm">
                                {meta.map((m) => (
                                  <div key={m.label} className="contents">
                                    <dt className="text-muted-foreground">{m.label}</dt>
                                    <dd className="font-medium tabular-nums sm:text-end paper:text-end">
                                      {m.value}
                                    </dd>
                                  </div>
                                ))}
                              </dl>
                            ) : null}
                          </div>
                        ) : null}
                      </header>
                      {strip}
                    </div>
                  )}
                </div>
              </td>
            </tr>
          </thead>

          <tbody>
            <tr>
              <td className="p-0">
                <div
                  data-doc-body
                  className="doc-body grid gap-6 p-5 sm:p-8 md:p-10 paper:gap-5 paper:px-[14mm] paper:pt-0 paper:pb-0 paper:text-[10.5pt]"
                >
                  {children}
                </div>
              </td>
            </tr>
          </tbody>

          {/* Paper only: the room the fixed footer takes at the foot of every page. */}
          <tfoot aria-hidden="true" className="hidden frame:table-footer-group">
            <tr>
              <td className="h-(--doc-foot) p-0" />
            </tr>
          </tfoot>
        </table>

        <footer
          data-doc-foot
          className="grid content-end gap-1.5 border-t border-border bg-muted/40 px-5 py-3.5 text-xs text-muted-foreground sm:px-8 md:px-10 paper:inset-x-0 paper:bottom-0 paper:h-(--doc-foot) paper:bg-transparent paper:px-[14mm] paper:pt-[3mm] paper:pb-[6mm] frame:fixed paged:absolute"
        >
          {footer ? <div className="text-pretty paper:line-clamp-2">{footer}</div> : null}
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
              <SheetMark className="size-4" />
              {site.name}
            </span>
            <span>{host}</span>
            <span>{site.contact.email}</span>
            {docRef ? (
              <span className="ms-auto font-medium text-foreground tabular-nums">{docRef}</span>
            ) : null}
          </p>
        </footer>
      </article>
      <PagedPrint />
    </>
  );
}

/**
 * The Jotno mark for paper: the toes as plain arc paths and the cross as a hole
 * in the pad (even-odd), no mask and no `transform`. Chrome paints masks and
 * transformed shapes of a repeated fixed element on the first page only.
 */
const SHEET_TOES = MARK_TOES.map(([cx, cy, rx, ry, r]) => {
  const a = (r * Math.PI) / 180;
  const [dx, dy] = [rx * Math.cos(a), rx * Math.sin(a)];
  const [x1, y1, x2, y2] = [cx - dx, cy - dy, cx + dx, cy + dy].map((n) => n.toFixed(2));
  return `M${x1} ${y1}A${rx} ${ry} ${r} 1 0 ${x2} ${y2}A${rx} ${ry} ${r} 1 0 ${x1} ${y1}Z`;
}).join("");

/** The cross's two rounded bars (vertical, then horizontal) as one outline, so even-odd cuts it out once. */
function crossOutline(): string {
  const [v, h] = MARK_CROSS;
  if (!v || !h) return "";
  const n = (x: number) => +x.toFixed(2);
  const [vx, vy, vw, vh, r] = v;
  const [hx, hy, hw, hh] = h;
  const [vr, vb, hr, hb] = [vx + vw, vy + vh, hx + hw, hy + hh];
  const arc = (x: number, y: number) => `A${r} ${r} 0 0 1 ${n(x)} ${n(y)}`;
  return [
    `M${n(vx + r)} ${vy}H${n(vr - r)}${arc(vr, vy + r)}V${hy}`,
    `H${n(hr - r)}${arc(hr, hy + r)}V${n(hb - r)}${arc(hr - r, hb)}H${vr}`,
    `V${n(vb - r)}${arc(vr - r, vb)}H${n(vx + r)}${arc(vx, vb - r)}V${hb}`,
    `H${n(hx + r)}${arc(hx, hb - r)}V${n(hy + r)}${arc(hx + r, hy)}H${vx}V${n(vy + r)}${arc(vx + r, vy)}Z`,
  ].join("");
}
const SHEET_CROSS = crossOutline();

function SheetMark({ className }: { className?: string }) {
  return (
    <svg viewBox={MARK_VIEWBOX} aria-hidden="true" className={cn("shrink-0 fill-primary", className)}>
      <path d={SHEET_TOES} />
      <path d={`${MARK_PAD}${SHEET_CROSS}`} fillRule="evenodd" />
    </svg>
  );
}

/** A small caption over a block of a document ("Bill to", "Diagnosis"). */
export function DocLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "break-after-avoid text-xs font-semibold tracking-wide text-muted-foreground uppercase",
        className,
      )}
    >
      {children}
    </p>
  );
}

/**
 * The "for whom" strip under the letterhead (patient, bill-to): label → value
 * pairs in a framed row. It repeats on every page with the letterhead, so a
 * second page still says whose document it is.
 */
export function DocStrip({ items }: { items: readonly { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-5 gap-y-2 rounded-(--radius-md) border border-border px-4 py-3 text-sm sm:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] paper:grid-cols-[repeat(auto-fit,minmax(24mm,1fr))] paper:gap-x-4 paper:rounded-sm paper:py-2">
      {items.map((it) => (
        <div key={it.label} className="grid min-w-0 gap-0.5">
          <dt className="text-[0.6875rem] font-semibold tracking-wide text-muted-foreground uppercase">
            {it.label}
          </dt>
          <dd className="font-medium break-words">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}
