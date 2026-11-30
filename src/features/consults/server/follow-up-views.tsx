import "server-only";
import {
  CalendarClock,
  ChevronDown,
  FileText,
  History,
  MessagesSquare,
  Pill,
  Repeat,
  Share2,
  Stethoscope,
} from "lucide-react";
import Link from "next/link";
import { SectionCard, StatusBadge } from "@/components/layout/app-ui";
import { ButtonLink } from "@/components/ui/button-link";
import { adminConsultPath, chatPath, prescriptionPath, ROUTES } from "@/config/routes";
import { getFormatter, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";
import { cn } from "@/lib/utils";
import { taka } from "@/lib/money";
import { VoicePlayer } from "../components/voice-player";
import { followUpHref } from "../follow-up";
import { daysLeft } from "../follow-up-price";
import { followUpDay } from "../prescription";
import {
  followUpQuoteFor,
  followUpsDue,
  followUpsOf,
  petVisits,
  previousChat,
  sharedHistory,
  type PastVisit,
} from "./follow-up-queries";

const dayDate = (day: string) => new Date(`${day}T00:00:00Z`);

/**
 * At the top of a follow-up chat: the earlier chat's problem, prescription and
 * (for its two participants) its messages, read-only.
 */
export async function PreviousChatCard({
  parentId,
  locale,
  role,
  otherName,
}: {
  parentId: string;
  locale: string;
  role: "owner" | "vet" | "admin";
  /** The other person's name, for their lines in the earlier messages. */
  otherName: string;
}) {
  const t = await getT();
  const fmt = await getFormatter();
  const prev = await previousChat(parentId, role !== "admin");
  if (!prev) return null;
  const rx = prev.rx;
  const again = rx ? followUpDay(rx.writtenAt, rx.followUpDays) : null;
  const mine = role === "vet" ? "vet" : "owner";
  const chatHref = localeHref(locale, role === "admin" ? adminConsultPath(prev.id) : chatPath(prev.id));

  return (
    <section
      aria-labelledby="prev-chat-h"
      className="mx-auto mt-2 mb-3 grid w-full max-w-2xl gap-3 rounded-(--radius-2xl) bg-card p-4 text-sm shadow-(--shadow-card) ring-1 ring-primary/15"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-(--radius-md) bg-tile-blue text-white">
          <History aria-hidden="true" className="size-4" />
        </span>
        <h2 id="prev-chat-h" className="min-w-0 flex-1 font-heading text-base font-bold">
          {t("followup.previous", { date: fmt.date(prev.startedAt) })}
        </h2>
        <StatusBadge tone="info">{t("followup.badge")}</StatusBadge>
      </div>

      <div className="grid gap-0.5">
        <p className="text-xs font-semibold text-muted-foreground">{t("followup.case")}</p>
        <p className="whitespace-pre-wrap">{prev.summary}</p>
      </div>

      {rx ? (
        <div className="grid gap-2 rounded-(--radius-xl) bg-secondary p-3">
          <div className="grid gap-0.5">
            <p className="text-xs font-semibold text-muted-foreground">{t("rx.diagnosisPrint")}</p>
            <p className="whitespace-pre-wrap">{rx.diagnosis}</p>
          </div>
          {rx.items.length > 0 ? (
            <div className="grid gap-1">
              <p className="text-xs font-semibold text-muted-foreground">{t("rx.medicines")}</p>
              <ul className="grid gap-1">
                {rx.items.map((i, n) => (
                  <li key={`${i.name}-${n}`} className="flex items-start gap-2">
                    <Pill aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-primary" />
                    <span>
                      <span className="font-medium">{i.name}</span>
                      <span className="text-muted-foreground">
                        {" "}
                        · {i.dose} · {i.frequency}
                        {i.days ? ` · ${t("rx.daysN", { n: fmt.number(i.days) })}` : ""}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {rx.advice ? (
            <div className="grid gap-0.5">
              <p className="text-xs font-semibold text-muted-foreground">{t("followup.advice")}</p>
              <p className="whitespace-pre-wrap">{rx.advice}</p>
            </div>
          ) : null}
          {again ? (
            <p className="flex items-center gap-2 font-medium text-primary">
              <CalendarClock aria-hidden="true" className="size-4 shrink-0" />
              {t("followup.checkAgain", { date: fmt.date(dayDate(again)) })}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-muted-foreground">{t("followup.noRx")}</p>
      )}

      {role !== "admin" ? (
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-2 rounded-(--radius-md) font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-details-marker]:hidden">
            <MessagesSquare aria-hidden="true" className="size-4" />
            {t("followup.messages", { n: fmt.number(prev.messages.length) })}
            <ChevronDown
              aria-hidden="true"
              className="size-4 transition-transform duration-(--motion-fast) group-open:rotate-180"
            />
          </summary>
          {prev.messages.length === 0 ? (
            <p className="pt-2 text-muted-foreground">{t("followup.noMessages")}</p>
          ) : (
            <ol className="mt-2 grid max-h-80 gap-2 overflow-y-auto rounded-(--radius-xl) bg-muted/40 p-2">
              {prev.messages.map((m) => (
                <li
                  key={m.id}
                  className={cn(
                    "grid max-w-[85%] gap-0.5 rounded-(--radius-xl) px-3 py-2",
                    m.from === mine ? "justify-self-end bg-primary/10" : "justify-self-start bg-card",
                  )}
                >
                  <span className="text-xs text-muted-foreground">
                    <span className="font-semibold">{m.from === mine ? t("followup.you") : otherName}</span>
                    {" · "}
                    <time dateTime={m.at.toISOString()}>
                      {fmt.date(m.at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                    </time>
                  </span>
                  {m.body ? <span className="whitespace-pre-wrap">{m.body}</span> : null}
                  {m.hasImage ? (
                    <span className="text-muted-foreground italic">{t("chatui.list.photo")}</span>
                  ) : null}
                  {m.audioMs !== null ? (
                    <>
                      <span className="sr-only">{t("chatui.list.voice")}</span>
                      {/* Light bubbles on both sides here: the player's plain colours fit both. */}
                      <VoicePlayer messageId={m.id} ms={m.audioMs} mine={false} />
                    </>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </details>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <ButtonLink href={chatHref} variant="outline" size="sm" className="rounded-full">
          <MessagesSquare aria-hidden="true" />
          {t("followup.openChat")}
        </ButtonLink>
        {rx && role !== "admin" ? (
          <ButtonLink
            href={localeHref(locale, prescriptionPath(prev.id))}
            variant="outline"
            size="sm"
            className="rounded-full"
          >
            <FileText aria-hidden="true" />
            {t("followup.openRx")}
          </ButtonLink>
        ) : null}
      </div>
    </section>
  );
}

/** Vet: their own earlier chats with this owner and pet (inside the pinned case). */
export async function PastVisitsList({ visits, locale }: { visits: PastVisit[]; locale: string }) {
  if (visits.length === 0) return null;
  const t = await getT();
  const fmt = await getFormatter();
  return (
    <div className="grid gap-1.5 border-t pt-2">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <History aria-hidden="true" className="size-3.5" />
        {t("followup.visits", { n: fmt.number(visits.length) })}
      </p>
      <ul className="grid gap-1">
        {visits.map((v) => (
          <li key={v.id}>
            <Link
              href={localeHref(locale, chatPath(v.id))}
              className="grid gap-0.5 rounded-(--radius-md) px-2 py-1.5 transition-colors duration-(--motion-fast) hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="flex items-baseline gap-2">
                <time dateTime={v.at.toISOString()} className="shrink-0 text-xs font-semibold">
                  {fmt.date(v.at)}
                </time>
                <span className="min-w-0 truncate text-muted-foreground">{v.summary}</span>
              </span>
              {v.diagnosis ? (
                <span className="truncate text-xs">
                  <span className="font-medium">{t("rx.diagnosisPrint")}:</span> {v.diagnosis}
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Owner, under an ended chat: book a follow-up with the same vet, or open the
 * one already booked.
 */
export async function FollowUpCta({
  consultId,
  vetSlug,
  vetFee,
  locale,
}: {
  consultId: string;
  vetSlug: string;
  /** The vet's chat fee now (the full price). */
  vetFee: number;
  locale: string;
}) {
  const t = await getT();
  const fmt = await getFormatter();
  const now = new Date();
  const [children, quote] = await Promise.all([
    followUpsOf(consultId),
    followUpQuoteFor(consultId, vetFee, now),
  ]);
  const open = children.find((f) => f.status !== "closed");
  const price =
    quote.discounted && quote.until
      ? t("followup.priceLeft", {
          fee: taka(fmt, quote.fee),
          n: fmt.number(Math.max(1, daysLeft(quote.until, now))),
        })
      : t("followup.priceFull", { fee: taka(fmt, quote.fee) });
  return (
    <section
      aria-labelledby="fu-cta-h"
      className="mx-auto mb-4 grid w-full max-w-md gap-3 rounded-(--radius-2xl) bg-soft-blue p-4 text-center sm:p-5"
    >
      <span className="mx-auto grid size-10 place-items-center rounded-full bg-accent text-accent-foreground">
        <Repeat aria-hidden="true" className="size-5" />
      </span>
      <div className="grid gap-1">
        <h2 id="fu-cta-h" className="font-heading text-base font-bold">
          {t(open ? "followup.openOne" : "followup.cta")}
        </h2>
        <p className="text-sm text-pretty text-muted-foreground">{t("followup.ctaSub")}</p>
      </div>
      {open ? null : (
        <p
          className={cn(
            "mx-auto w-fit rounded-full px-3 py-1 text-sm font-semibold tabular-nums",
            quote.discounted ? "bg-soft-green text-ink-green" : "bg-muted text-foreground",
          )}
        >
          {price}
        </p>
      )}
      <ButtonLink
        href={open ? localeHref(locale, chatPath(open.id)) : followUpHref(locale, vetSlug, consultId)}
        variant="brand"
        className="justify-self-center"
      >
        <Repeat aria-hidden="true" />
        {t(open ? "followup.openOne" : "followup.cta")}
      </ButtonLink>
    </section>
  );
}

const TEXT_LINK =
  "rounded-(--radius-sm) font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/** Owner, on a pet's page: every chat about this pet, newest first, with what the vet found. */
export async function PetVisitsCard({
  ownerId,
  patientId,
  locale,
}: {
  ownerId: string;
  patientId: string;
  locale: string;
}) {
  const t = await getT();
  const fmt = await getFormatter();
  const visits = await petVisits(ownerId, patientId);
  return (
    <SectionCard title={t("followup.timeline")} description={t("followup.timelineSub")} icon={Stethoscope}>
      {visits.length === 0 ? (
        <div className="grid justify-items-start gap-3">
          <p className="text-sm text-pretty text-muted-foreground">{t("followup.timelineEmpty")}</p>
          <ButtonLink href={localeHref(locale, ROUTES.vets)} variant="outline" size="sm">
            <MessagesSquare aria-hidden="true" />
            {t("followup.findVet")}
          </ButtonLink>
        </div>
      ) : (
        <ol className="relative grid gap-3 before:absolute before:inset-y-3 before:start-3.5 before:w-px before:bg-border">
          {visits.map((v) => {
            const again = v.rx ? followUpDay(v.rx.writtenAt, v.rx.followUpDays) : null;
            const Icon = v.followUp ? Repeat : Stethoscope;
            return (
              <li key={v.id} className="relative flex gap-3">
                <span className="relative z-1 mt-2.5 grid size-7 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground ring-4 ring-card">
                  <Icon aria-hidden="true" className="size-3.5" />
                </span>
                <div className="grid min-w-0 flex-1 gap-1.5 rounded-(--radius-xl) bg-secondary p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <time dateTime={v.at.toISOString()} className="font-semibold">
                      {fmt.date(v.at)}
                    </time>
                    <span className="text-muted-foreground">· {v.vetName}</span>
                    {v.followUp ? <StatusBadge tone="info">{t("followup.badge")}</StatusBadge> : null}
                    {v.status === "active" ? (
                      <StatusBadge tone="success">{t("consult.status.active")}</StatusBadge>
                    ) : null}
                  </div>
                  <p className="line-clamp-2 text-pretty text-muted-foreground">{v.summary}</p>
                  {v.rx ? (
                    <p className="text-pretty">
                      <span className="font-medium">{t("rx.diagnosisPrint")}:</span> {v.rx.diagnosis}
                    </p>
                  ) : null}
                  {again ? (
                    <p className="flex items-center gap-1.5 text-xs font-medium text-primary">
                      <CalendarClock aria-hidden="true" className="size-3.5 shrink-0" />
                      {t("followup.checkAgain", { date: fmt.date(dayDate(again)) })}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-x-4 gap-y-1 pt-0.5">
                    <Link href={localeHref(locale, chatPath(v.id))} className={TEXT_LINK}>
                      {t("followup.openChat")}
                    </Link>
                    {v.rx ? (
                      <Link href={localeHref(locale, prescriptionPath(v.id))} className={TEXT_LINK}>
                        {t("followup.openRx")}
                      </Link>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </SectionCard>
  );
}

/** Vet, on their chats page: ended chats whose check-again day is near and that have no follow-up yet. */
export async function FollowUpDueList({ providerId, locale }: { providerId: string; locale: string }) {
  const due = await followUpsDue(providerId);
  if (due.length === 0) return null;
  const t = await getT();
  const fmt = await getFormatter();
  return (
    <SectionCard title={t("followup.dueTitle")} description={t("followup.dueSub")} icon={CalendarClock}>
      <ul className="grid gap-2">
        {due.map((d) => {
          const late = d.overdue;
          return (
            <li key={d.id}>
              <Link
                href={localeHref(locale, chatPath(d.id))}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-(--radius-xl) bg-secondary px-3 py-2.5 text-sm transition-colors duration-(--motion-fast) hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <span className="min-w-[min(100%,10rem)] flex-1 font-semibold">
                  {[d.petName, d.ownerName].filter(Boolean).join(" · ") || "—"}
                </span>
                <span
                  className={cn("text-xs font-medium", late ? "text-destructive" : "text-muted-foreground")}
                >
                  {t(late ? "followup.dueLate" : "followup.dueOn", { date: fmt.date(d.dueAt) })}
                </span>
                {d.asked ? <StatusBadge tone="info">{t("followup.dueAsked")}</StatusBadge> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}

/** Vet, in the pinned case: other vets' prescriptions for this pet, when the owner shared them. */
export async function SharedRxList({ consultId }: { consultId: string }) {
  const shared = await sharedHistory(consultId);
  if (shared.length === 0) return null;
  const t = await getT();
  const fmt = await getFormatter();
  return (
    <div className="grid gap-1.5 border-t pt-2">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <Share2 aria-hidden="true" className="size-3.5" />
        {t("followup.shared", { n: fmt.number(shared.length) })}
      </p>
      <ul className="grid gap-2">
        {shared.map((r) => (
          <li
            key={r.consultId}
            className="grid gap-0.5 rounded-(--radius-md) bg-secondary px-2 py-1.5 text-xs"
          >
            <span className="font-semibold">
              <time dateTime={r.writtenAt.toISOString()}>{fmt.date(r.writtenAt)}</time> · {r.vetName}
            </span>
            <span>
              <span className="font-medium">{t("rx.diagnosisPrint")}:</span> {r.diagnosis}
            </span>
            {r.items.length > 0 ? (
              <span className="text-muted-foreground">
                {r.items.map((i) => `${i.name} (${i.dose}, ${i.frequency})`).join("; ")}
              </span>
            ) : null}
            {r.advice ? <span className="text-muted-foreground">{r.advice}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Owner, under an ended chat whose vet no longer takes chats on Jotno. */
export async function VetGoneNotice({ locale }: { locale: string }) {
  const t = await getT();
  return (
    <section
      aria-labelledby="vet-gone-h"
      className="mx-auto mb-4 grid w-full max-w-md justify-items-center gap-2 rounded-(--radius-2xl) bg-muted/60 p-4 text-center text-sm"
    >
      <h2 id="vet-gone-h" className="font-heading text-base font-bold">
        {t("followup.vetGone")}
      </h2>
      <p className="text-pretty text-muted-foreground">{t("followup.vetGoneSub")}</p>
      <ButtonLink href={localeHref(locale, ROUTES.vets)} variant="outline" size="sm">
        {t("followup.findVet")}
      </ButtonLink>
    </section>
  );
}
