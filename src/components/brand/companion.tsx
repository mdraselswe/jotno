import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { CompanionLive } from "./companion-live";

/**
 * "যত্ন", Jotno's companion (ADR 0017): a glossy yellow blob with glowing
 * eyes and a blue plus, drawn in CSS (styles/a-plus-c.css), so it costs no
 * image and follows no theme. It floats, breathes and blinks; with `live` its
 * eyes follow the pointer and it hops when tapped. Always decorative: what it
 * says is real text beside it.
 */
export function Companion({
  size = "6rem",
  live = false,
  className,
}: {
  size?: string;
  live?: boolean;
  className?: string;
}) {
  const body = (
    <div aria-hidden="true" className={cn("companion", className)} style={{ "--cs": size } as CSSProperties}>
      <div className="c-flt">
        <div className="c-plus">
          <i />
          <i />
        </div>
        <div className="c-body">
          <div className="c-eyes">
            <span className="c-eye" />
            <span className="c-eye" />
          </div>
        </div>
      </div>
      <span className="c-shd" />
    </div>
  );
  return live ? <CompanionLive>{body}</CompanionLive> : body;
}

/**
 * The companion card: "যত্ন" on the start side, its bubble beside it, and an
 * actions row below (phones) or under the bubble (wide). Pastel glows behind.
 * `say` is the bubble's text; `title` an optional heading above it.
 */
export function CompanionCard({
  say,
  title,
  children,
  size = "5.75rem",
  className,
  as: Tag = "section",
  labelledBy,
}: {
  say: ReactNode;
  title?: ReactNode;
  children?: ReactNode;
  size?: string;
  className?: string;
  as?: "section" | "div";
  labelledBy?: string;
}) {
  return (
    <Tag
      aria-labelledby={labelledBy}
      className={cn(
        "relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-3.5 overflow-hidden rounded-(--radius-4xl) p-4 shadow-(--shadow-card) companion-glow sm:gap-x-5 sm:p-5",
        className,
      )}
    >
      <Companion size={size} live className="row-span-1 sm:row-span-2" />
      <div className="grid min-w-0 gap-2">
        {title ? <div className="title-display text-xl sm:text-2xl">{title}</div> : null}
        <div className="bubble text-[0.9375rem] leading-relaxed text-pretty">{say}</div>
      </div>
      {children ? (
        <div className="col-span-2 flex min-w-0 flex-wrap gap-2 sm:col-span-1 sm:col-start-2">{children}</div>
      ) : null}
    </Tag>
  );
}
