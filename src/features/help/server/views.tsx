import "server-only";
import { ArrowLeft, ChevronRight, LifeBuoy, MessageSquarePlus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PrivateHeading } from "@/components/layout/private-page";
import { helpTicketPath, ROUTES } from "@/config/routes";
import { requireRole, requireViewer } from "@/features/auth/server";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";
import { HelpForm, UserReply } from "../components/help-forms";
import { HelpStatusBadge, HelpThread } from "../components/help-thread";
import { cleanPagePath } from "../rules";
import { myTicket, myTickets } from "./queries";

/** Owner or vet: write to the team, and the requests they wrote before. */
export async function HelpHome({ vet, from }: { vet: boolean; from?: string }) {
  const [locale, t, fmt] = await Promise.all([getLocale(), getT(), getFormatter()]);
  const here = localeHref(locale, vet ? ROUTES.vetHelp : ROUTES.help);
  const viewer = vet ? await requireRole(["vet"], locale, here) : await requireViewer(locale, here);
  const tickets = await myTickets(viewer.id);
  return (
    <div className="grid gap-6">
      <PrivateHeading title={t("help.title")} sub={t("help.sub")} icon={LifeBuoy} />
      <section
        aria-labelledby="help-new"
        className="grid gap-4 rounded-(--radius-2xl) bg-card p-4 shadow-(--shadow-card) sm:p-5"
      >
        <h2 id="help-new" className="flex items-center gap-2 font-heading text-base font-bold">
          <MessageSquarePlus aria-hidden="true" className="size-4 text-primary" />
          {t("help.new")}
        </h2>
        <HelpForm from={cleanPagePath(from) ?? undefined} vet={vet} />
      </section>
      <section aria-labelledby="help-mine" className="grid gap-3">
        <h2 id="help-mine" className="font-heading text-base font-bold">
          {t("help.mine")}
        </h2>
        {tickets.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("help.empty")}</p>
        ) : (
          <ul className="grid gap-2">
            {tickets.map((x) => (
              <li key={x.id}>
                <Link
                  href={localeHref(locale, helpTicketPath(x.id, vet)) as Route}
                  className="flex items-center gap-3 rounded-(--radius-xl) bg-card px-4 py-3 shadow-(--shadow-card) transition-colors duration-(--motion-fast) hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <span className="truncate font-semibold">{x.subject}</span>
                    <span className="text-xs text-muted-foreground">
                      {t(`help.kind.${x.kind as "bug"}`)} ·{" "}
                      {fmt.date(x.updatedAt, { dateStyle: "medium", timeStyle: "short" })}
                    </span>
                  </span>
                  <HelpStatusBadge status={x.status} t={t} />
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Owner or vet: one request, the replies, and a box to write again. */
export async function HelpTicketView({ id, vet }: { id: string; vet: boolean }) {
  const [locale, t, fmt] = await Promise.all([getLocale(), getT(), getFormatter()]);
  const here = localeHref(locale, helpTicketPath(id, vet));
  const viewer = vet ? await requireRole(["vet"], locale, here) : await requireViewer(locale, here);
  const ticket = await myTicket(id, viewer.id);
  if (!ticket) notFound();
  const solved = ticket.status === "resolved";
  return (
    <div className="grid gap-5">
      <Link
        href={localeHref(locale, vet ? ROUTES.vetHelp : ROUTES.help)}
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
        {t("help.back")}
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 gap-1">
          <h1 className="font-heading text-2xl font-bold text-balance">{ticket.subject}</h1>
          <p className="text-sm text-muted-foreground">
            {t(`help.kind.${ticket.kind as "bug"}`)} ·{" "}
            {fmt.date(ticket.createdAt, { dateStyle: "medium", timeStyle: "short" })}
          </p>
        </div>
        <HelpStatusBadge status={ticket.status} t={t} />
      </div>
      <HelpThread messages={ticket.messages} t={t} fmt={fmt} viewer="user" />
      {solved ? <p className="text-sm text-muted-foreground">{t("help.solvedNote")}</p> : null}
      <UserReply ticketId={ticket.id} solved={solved} />
    </div>
  );
}
