import type { ReactNode } from "react";
import { LogoMark } from "@/components/brand/logo";
import { site } from "@/config";
import { cn } from "@/lib/utils";

/**
 * A printable document (invoice, prescription, poster): a brand bar, a
 * letterhead, the body and a footer, on a sheet with a large, faint Jotno
 * mark in the middle. The mark sits behind the text (no blur, no overlay),
 * so everything on it stays crisp on screen and on paper. Server-safe.
 */
export function DocSheet({
  head,
  kind,
  meta,
  children,
  footer,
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
  children: ReactNode;
  /** A line above the site's own footer (terms, a thank-you). */
  footer?: ReactNode;
  /** A poster: no letterhead row, content centred. */
  centered?: boolean;
  /** The sheet's accessible name, when no heading inside names it. */
  label?: string;
  className?: string;
}) {
  const host = new URL(site.url).host;
  return (
    <article
      data-no-reveal
      aria-label={label}
      className={cn(
        "relative isolate overflow-hidden rounded-(--radius-2xl) bg-card text-card-foreground shadow-(--shadow-card) ring-1 ring-foreground/8 [print-color-adjust:exact] print:rounded-none print:shadow-none print:ring-0",
        className,
      )}
    >
      <div aria-hidden="true" className="h-1.5 bg-primary" />

      {/* The watermark: behind everything, faint enough that text over it reads as on plain paper. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 grid place-items-center">
        <LogoMark className="size-[min(78%,30rem)] -rotate-12 opacity-[0.055] dark:opacity-[0.07] print:opacity-[0.06]" />
      </div>

      <div className="grid gap-6 p-5 sm:p-8 md:p-10">
        {centered ? null : (
          <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4 border-b border-border pb-5">
            <div className="grid min-w-0 flex-1 basis-56 gap-1">{head}</div>
            {kind || meta ? (
              <div className="grid justify-items-start gap-2 sm:justify-items-end sm:text-end">
                {kind ? (
                  <p className="font-heading text-2xl leading-none font-bold tracking-tight text-primary uppercase sm:text-3xl">
                    {kind}
                  </p>
                ) : null}
                {meta && meta.length > 0 ? (
                  <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 text-sm">
                    {meta.map((m) => (
                      <div key={m.label} className="contents">
                        <dt className="text-muted-foreground">{m.label}</dt>
                        <dd className="font-medium tabular-nums sm:text-end">{m.value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </div>
            ) : null}
          </header>
        )}

        {children}
      </div>

      <footer className="grid gap-2 border-t border-border bg-muted/40 px-5 py-3.5 text-xs text-muted-foreground sm:px-8 md:px-10 print:bg-transparent">
        {footer ? <div className="text-pretty">{footer}</div> : null}
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
            <LogoMark className="size-4" />
            {site.name}
          </span>
          <span>{host}</span>
          <span>{site.contact.email}</span>
        </p>
      </footer>
    </article>
  );
}

/** A small caption over a block of a document ("Bill to", "Diagnosis"). */
export function DocLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("text-xs font-semibold tracking-wide text-muted-foreground uppercase", className)}>
      {children}
    </p>
  );
}
