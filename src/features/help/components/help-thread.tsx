import { LifeBuoy, NotebookPen } from "lucide-react";
import { StatusBadge, type BadgeTone } from "@/components/layout/app-ui";
import type { Formatter, Translate } from "@/i18n";
import { cn } from "@/lib/utils";
import type { HelpStatus } from "../rules";

const TONE: Record<HelpStatus, BadgeTone> = { open: "warning", answered: "primary", resolved: "success" };

/** Where a request stands, as a small pill. */
export function HelpStatusBadge({ status, t }: { status: HelpStatus; t: Translate }) {
  return <StatusBadge tone={TONE[status]}>{t(`help.status.${status}`)}</StatusBadge>;
}

/**
 * The messages of a request as a thread: the asker's on one side, the team's
 * on the other, internal notes (admins only) marked. Server-safe.
 */
export function HelpThread({
  messages,
  t,
  fmt,
  viewer,
}: {
  messages: readonly {
    id: string;
    body: string;
    fromTeam: boolean;
    internal: boolean;
    senderName: string | null;
    createdAt: Date;
  }[];
  t: Translate;
  fmt: Formatter;
  /** Whose page it is: the asker reads "You" / "Jotno team"; admins see names. */
  viewer: "user" | "admin";
}) {
  return (
    <ol className="grid gap-3">
      {messages.map((m) => {
        const mine = viewer === "user" ? !m.fromTeam : m.fromTeam;
        const who =
          viewer === "user"
            ? m.fromTeam
              ? t("help.team")
              : t("help.you")
            : (m.senderName ?? (m.fromTeam ? t("help.team") : ""));
        return (
          <li key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
            <div
              className={cn(
                "grid max-w-[min(36rem,92%)] gap-1 rounded-(--radius-2xl) px-4 py-3 text-sm shadow-(--shadow-card)",
                m.internal ? "bg-soft-amber ring-1 ring-warning/40" : mine ? "bg-primary/8" : "bg-card",
              )}
            >
              <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                {m.internal ? (
                  <NotebookPen aria-hidden="true" className="size-3.5 text-warning" />
                ) : m.fromTeam ? (
                  <LifeBuoy aria-hidden="true" className="size-3.5 text-primary" />
                ) : null}
                <span className="font-semibold text-foreground/80">{who}</span>
                {m.internal ? <span>{t("help.internal")}</span> : null}
                <time dateTime={m.createdAt.toISOString()}>
                  {fmt.date(m.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                </time>
              </p>
              <p className="text-pretty break-words whitespace-pre-line">{m.body}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
