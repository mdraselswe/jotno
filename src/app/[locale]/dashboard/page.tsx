import {
  ArrowRight,
  CalendarCheck,
  CalendarClock,
  CircleAlert,
  Clock,
  ExternalLink,
  FilePen,
  MessageCircle,
  MessageCircleQuestion,
  PenLine,
  Sparkles,
  Star,
  UserRoundPen,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { StatusBadge, type BadgeTone } from "@/components/layout/app-ui";
import {
  GroupCaption,
  GroupedList,
  GroupedRow,
  GroupedSection,
  IconTile,
  type TileTone,
} from "@/components/layout/grouped-list";
import { Companion } from "@/components/brand/companion";
import { SuspenseReveal } from "@/components/motion/suspense-reveal";
import { ButtonLink } from "@/components/ui/button-link";
import { Skeleton } from "@/components/ui/skeleton";
import { business } from "@/config";
import { chatPath, ROUTES, vetPath } from "@/config/routes";
import { VetVisitCard } from "@/features/appointments";
import { getHours, listVetAppointments } from "@/features/appointments/server";
import { UserAvatar } from "@/features/auth";
import { listVetConsults } from "@/features/consults/server";
import { vetLedger } from "@/features/payments/server";
import { PushPrompt } from "@/features/notifications";
import {
  AvailableNowSwitch,
  readyForReview,
  SubmitForReviewButton,
  VetChecklist,
  vetChecklist,
  VetPhoto,
} from "@/features/providers";
import { requireVet, vetStats } from "@/features/providers/server";
import { questionsForVet } from "@/features/questions/server";
import type { MessageKey } from "@/i18n";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { dhakaDay, dhakaMinute } from "@/lib/dhaka";
import { localeHref } from "@/lib/locale-href";
import { pageMetadata } from "@/lib/metadata";
import { taka } from "@/lib/money";
import { cn } from "@/lib/utils";

export async function generateMetadata() {
  const t = await getT();
  return pageMetadata(t("nav.dashboard"), t("vetui.home.meta"), ROUTES.dashboard, await getLocale());
}

/** Read once per request (outside the component body, see lib/time.ts). */
const requestNow = () => new Date();

type Status = "draft" | "pending" | "verified" | "rejected" | "suspended";

const STATUS: Record<
  Status,
  { pill: MessageKey; tone: BadgeTone; banner: MessageKey; icon: LucideIcon; box: string; tile: string }
> = {
  draft: {
    pill: "vetui.status.draft",
    tone: "neutral",
    banner: "vetui.banner.draft",
    icon: FilePen,
    box: "bg-card ring-foreground/6",
    tile: "bg-accent text-accent-foreground",
  },
  pending: {
    pill: "vetui.status.pending",
    tone: "info",
    banner: "vetui.banner.pending",
    icon: Clock,
    box: "bg-info/8 ring-info/25",
    tile: "bg-soft-blue text-ink-blue",
  },
  verified: {
    pill: "vetui.status.verified",
    tone: "success",
    banner: "vetui.banner.verified",
    icon: Sparkles,
    box: "bg-card ring-foreground/6",
    tile: "bg-highlight/40 text-highlight-foreground",
  },
  rejected: {
    pill: "vetui.status.rejected",
    tone: "danger",
    banner: "vetui.banner.rejected",
    icon: CircleAlert,
    box: "bg-destructive/6 ring-destructive/25",
    tile: "bg-soft-red text-ink-red",
  },
  suspended: {
    pill: "vetui.status.suspended",
    tone: "danger",
    banner: "vetui.banner.suspended",
    icon: CircleAlert,
    box: "bg-destructive/6 ring-destructive/25",
    tile: "bg-soft-red text-ink-red",
  },
};

async function Overview() {
  const locale = await getLocale();
  const t = await getT();
  const fmt = await getFormatter();
  const { viewer, provider } = await requireVet(locale, localeHref(locale, ROUTES.dashboard));
  const [stats, waiting, upcoming, ledger, hours, questions] = await Promise.all([
    vetStats(provider.id),
    listVetConsults(provider.id, viewer.id, true),
    listVetAppointments(provider.id, true),
    vetLedger(provider.id),
    getHours(provider.id),
    questionsForVet(provider.speciesIds, 30),
  ]);

  const now = requestNow();
  const today = dhakaDay(now);
  const todays = upcoming.filter((a) => dhakaDay(a.startsAt) === today);
  const next = todays.find((a) => a.startsAt.getTime() >= now.getTime());
  const minute = dhakaMinute(now);
  const name = provider.displayName || viewer.fullName || "";
  const greeting =
    minute < 12 * 60
      ? t("vetui.home.morning", { name })
      : minute < 17 * 60
        ? t("vetui.home.afternoon", { name })
        : t("vetui.home.evening", { name });

  const status = STATUS[provider.status];
  const verified = provider.status === "verified";
  const checklist = vetChecklist({
    ...provider,
    speciesCount: provider.speciesIds.length,
    documentKinds: provider.documents.map((d) => d.kind),
    hasHours: hours.length > 0,
  });
  const complete = checklist.every((i) => i.done);
  const canSubmit = provider.status === "draft" || provider.status === "rejected";
  const message = {
    draft: t("vet.statusDraft"),
    pending: t("vet.statusPending"),
    verified: t("vet.completenessHint"),
    rejected: t("vet.statusRejected", { reason: provider.rejectionReason ?? "" }),
    suspended: t("vet.statusSuspended"),
  }[provider.status];
  const rating =
    provider.ratingCount > 0
      ? fmt.number(provider.ratingSum / provider.ratingCount, {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        })
      : "–";
  const time = (d: Date) => fmt.date(d, { hour: "numeric", minute: "2-digit" });
  // When today's duty hours end, as a time (minutes from midnight Dhaka).
  const dutyEndAt =
    provider.inDuty && provider.dutyEnd !== null && provider.dutyStart !== provider.dutyEnd
      ? new Date(
          new Date(`${today}T00:00:00+06:00`).getTime() +
            // Hours past midnight end tomorrow.
            (provider.dutyEnd <= minute ? provider.dutyEnd + 1440 : provider.dutyEnd) * 60_000,
        )
      : null;

  const href = (r: string) => localeHref(locale, r);
  const first = waiting[0];

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_18.75rem] xl:items-start">
      {/* Main column: who I am, what needs me now, today's visits, quick actions */}
      <div className="grid min-w-0 gap-6">
        <header className="relative isolate overflow-hidden rounded-(--radius-3xl) bg-card p-4 shadow-(--shadow-card) companion-glow sm:p-6">
          {/* The companion keeps the vet company too (A+C, decorative). */}
          <Companion size="4.5rem" live className="absolute end-5 top-4 max-md:hidden" />
          <div className="flex flex-wrap items-center gap-4 md:pe-24">
            <VetPhoto
              vet={{ id: provider.id, photoUrl: provider.photoUrl, displayName: provider.displayName }}
              className="size-16 ring-4 ring-background sm:size-20"
            />
            <div className="grid min-w-0 flex-1 basis-56 gap-1">
              <p className="text-xs font-semibold text-primary">
                {fmt.date(now, { weekday: "long", day: "numeric", month: "long" })}
              </p>
              <h1 className="title-display text-2xl md:text-3xl">{greeting}</h1>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                <StatusBadge tone={status.tone}>{t(status.pill)}</StatusBadge>
                {verified ? (
                  <span>
                    {t("vetui.home.reach", {
                      views: fmt.number(stats.views),
                      calls: fmt.number(stats.calls),
                    })}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
          {/* One blue action: whoever is waiting, else finishing the profile. */}
          <div className="mt-4 flex flex-wrap gap-2 max-sm:*:grow">
            {first ? (
              <ButtonLink href={href(chatPath(first.id))}>
                <MessageCircle aria-hidden="true" />
                {t("vetui.home.replyTo", { name: first.otherName ?? "—" })}
              </ButtonLink>
            ) : null}
            {verified ? (
              <ButtonLink href={href(vetPath(provider.slug))} variant="soft">
                <ExternalLink aria-hidden="true" />
                {t("vet.viewPublic")}
              </ButtonLink>
            ) : null}
            <ButtonLink href={href(ROUTES.vetProfile)} variant={verified || first ? "ghost" : "default"}>
              <UserRoundPen aria-hidden="true" />
              {t("vetui.quick.profile")}
            </ButtonLink>
          </div>
        </header>

        {/* Verification / profile status */}
        {!verified || !complete ? (
          <section
            aria-labelledby="vet-status-h"
            className={cn(
              "grid gap-5 rounded-(--radius-2xl) p-4 shadow-(--shadow-card) ring-1 sm:p-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]",
              status.box,
            )}
          >
            <div className="flex items-start gap-3.5">
              <span
                className={cn("grid size-11 shrink-0 place-items-center rounded-(--radius-xl)", status.tile)}
              >
                <status.icon aria-hidden="true" className="size-5" />
              </span>
              <div className="grid min-w-0 gap-2">
                <h2 id="vet-status-h" className="font-heading text-lg leading-snug font-bold text-balance">
                  {t(status.banner)}
                </h2>
                <p className="text-sm text-pretty text-muted-foreground">{message}</p>
                {canSubmit ? (
                  <>
                    <p className="text-sm text-pretty text-muted-foreground">{t("vetui.check.submitHint")}</p>
                    <div className="mt-1">
                      <SubmitForReviewButton />
                    </div>
                  </>
                ) : null}
              </div>
            </div>
            {provider.status !== "suspended" ? (
              <VetChecklist
                items={checklist}
                locale={locale}
                t={t}
                className={cn(
                  "rounded-(--radius-xl) bg-card p-3 sm:p-4",
                  readyForReview(checklist) && "ring-success/30",
                )}
              />
            ) : null}
          </section>
        ) : null}

        <AvailableNowSwitch
          on={verified && provider.availableNow}
          locked={!verified}
          until={provider.availableUntil ? time(provider.availableUntil) : null}
          inDuty={provider.inDuty}
          dutyEnd={dutyEndAt ? time(dutyEndAt) : null}
          busyUntil={provider.busyUntil ? time(provider.busyUntil) : null}
        />

        {/* What needs me now: owners waiting for a reply */}
        <GroupedSection
          id="waiting-h"
          title={
            <>
              {t("vet.waiting")}
              {waiting.length > 0 ? (
                <StatusBadge tone="warning">{fmt.number(waiting.length)}</StatusBadge>
              ) : null}
            </>
          }
          action={
            waiting.length > 0 ? (
              <SeeAll href={href(ROUTES.vetConsults)} label={t("vetui.seeAll")} />
            ) : undefined
          }
        >
          {waiting.length === 0 ? (
            <GroupedRow
              href={verified ? undefined : href(ROUTES.vetProfile)}
              lead={<IconTile icon={MessageCircle} tone="gray" />}
              title={t("vet.noWaiting")}
              sub={
                !verified
                  ? t("vetui.avail.locked")
                  : provider.online
                    ? t("vetui.waiting.emptyOn")
                    : t("vetui.waiting.emptyOff")
              }
            />
          ) : (
            waiting.slice(0, 5).map((c, i) => (
              <GroupedRow
                key={c.id}
                className="rv"
                style={{ "--i": i } as CSSProperties}
                href={href(chatPath(c.id))}
                lead={
                  <UserAvatar
                    user={{
                      name: c.otherName,
                      email: null,
                      avatarUrl: c.otherPhoto ?? null,
                      role: "owner",
                    }}
                    className="size-[2.125rem]"
                  />
                }
                title={c.otherName ?? "—"}
                sub={`${fmt.date(c.createdAt, { hour: "numeric", minute: "2-digit" })} · ${c.summary}`}
                trail={
                  !c.firstReplyAt ? (
                    <StatusBadge tone="danger">{t("consult.new")}</StatusBadge>
                  ) : c.unread > 0 ? (
                    <StatusBadge tone="primary">
                      {t("vetui.waiting.unread", { n: fmt.number(c.unread) })}
                    </StatusBadge>
                  ) : undefined
                }
              />
            ))
          )}
        </GroupedSection>

        {/* Today's visits: one card each (the card already has its own surface) */}
        <section aria-labelledby="today-h" className="grid">
          <GroupCaption
            id="today-h"
            action={<SeeAll href={href(ROUTES.vetAppointments)} label={t("vetui.seeAll")} />}
          >
            {t("vetui.today.title")}
          </GroupCaption>
          {todays.length === 0 ? (
            <GroupedList>
              <GroupedRow
                href={href(hours.length === 0 ? ROUTES.vetSchedule : ROUTES.vetAppointments)}
                lead={<IconTile icon={CalendarClock} tone="gray" />}
                title={t("vetui.today.empty")}
                sub={hours.length === 0 ? t("appt.noHours") : t("vetui.today.emptyBody")}
              />
            </GroupedList>
          ) : (
            <ul className="grid gap-2.5">
              {todays.slice(0, 5).map((a) => (
                <li key={a.id}>
                  <VetVisitCard visit={a} t={t} fmt={fmt} compact />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Quick actions */}
        <section aria-labelledby="vet-quick-h" className="grid">
          <GroupCaption id="vet-quick-h">{t("vetui.quick.title")}</GroupCaption>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                {
                  href: ROUTES.vetProfile,
                  icon: UserRoundPen,
                  tone: "blue",
                  title: t("vetui.quick.profile"),
                  sub: t("vetui.quick.profileSub"),
                },
                {
                  href: ROUTES.vetSchedule,
                  icon: CalendarClock,
                  tone: "green",
                  title: t("vetui.quick.schedule"),
                  sub: t("vetui.quick.scheduleSub"),
                },
                {
                  href: ROUTES.vetNewArticle,
                  icon: PenLine,
                  tone: "violet",
                  title: t("vetui.quick.article"),
                  sub: t("vetui.quick.articleSub"),
                },
                {
                  href: ROUTES.vetQuestions,
                  icon: MessageCircleQuestion,
                  tone: "orange",
                  title: t("vetui.quick.questions"),
                  sub: t("vetui.quick.questionsSub", { n: fmt.number(questions.length) }),
                },
              ] satisfies { href: string; icon: LucideIcon; tone: TileTone; title: string; sub: string }[]
            ).map((q, i) => (
              <QuickTile
                key={q.href}
                i={i}
                href={href(q.href)}
                icon={q.icon}
                tone={q.tone}
                label={q.title}
                hint={q.sub}
              />
            ))}
          </div>
        </section>
      </div>

      {/* Rail: the numbers at a glance, notifications, getting featured (below the main column on phones) */}
      <aside className="grid min-w-0 content-start gap-6 xl:sticky xl:top-24">
        <GroupedSection id="glance-h" title={t("vetui.home.glance")}>
          <GroupedRow
            href={href(ROUTES.vetConsults)}
            chevron={false}
            lead={<IconTile icon={MessageCircle} tone={waiting.length > 0 ? "amber" : "gray"} />}
            title={t("vetui.stat.waiting")}
            sub={
              waiting.length > 0
                ? t("vetui.stat.waitingHint", { n: fmt.number(business.consult.replyWindowMinutes) })
                : t("vetui.stat.waitingNone")
            }
            trail={<Figure>{fmt.number(waiting.length)}</Figure>}
          />
          <GroupedRow
            href={href(ROUTES.vetAppointments)}
            chevron={false}
            lead={<IconTile icon={CalendarCheck} tone="blue" />}
            title={t("vetui.stat.today")}
            sub={next ? t("vetui.stat.todayNext", { time: time(next.startsAt) }) : t("vetui.stat.todayNone")}
            trail={<Figure>{fmt.number(todays.length)}</Figure>}
          />
          <GroupedRow
            href={href(ROUTES.vetEarnings)}
            chevron={false}
            lead={<IconTile icon={Wallet} tone="green" />}
            title={t("vetui.stat.month")}
            sub={t("vetui.stat.monthHint", { amount: taka(fmt, ledger.balance.available) })}
            trail={<Figure>{taka(fmt, ledger.month)}</Figure>}
          />
          <GroupedRow
            lead={<IconTile icon={Star} tone="orange" />}
            title={t("vet.statRating")}
            sub={
              provider.ratingCount > 0
                ? t("vetui.stat.ratingHint", { n: fmt.number(provider.ratingCount) })
                : t("vetui.stat.noRating")
            }
            trail={<Figure>{rating}</Figure>}
          />
        </GroupedSection>

        {verified ? <PushPrompt /> : null}

        {verified ? (
          <Link
            href={href(ROUTES.vetFeatured)}
            className="grid press gap-2 rounded-(--radius-2xl) p-4 shadow-(--shadow-card) companion-glow hover:shadow-(--shadow-card-hover) focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <IconTile icon={Sparkles} tone="amber" />
            <span className="font-bold text-balance">{t("vetui.quick.featured")}</span>
            <span className="text-[0.8125rem] text-pretty text-muted-foreground">
              {t("vetui.quick.featuredSub")}
            </span>
          </Link>
        ) : null}
      </aside>
    </div>
  );
}

/** A number on the end of a rail row. */
function Figure({ children }: { children: ReactNode }) {
  return <span className="font-heading text-base font-bold text-foreground tabular-nums">{children}</span>;
}

function SeeAll({ href, label }: { href: Route; label: string }) {
  return (
    <Link href={href} className="text-primary hover:underline">
      {label}
    </Link>
  );
}

/** "Quick actions": a white tile with a coloured icon, a label and one line of help (as on the owner home). */
function QuickTile({
  href,
  icon,
  tone,
  label,
  hint,
  i,
}: {
  href: Route;
  icon: LucideIcon;
  tone: TileTone;
  label: string;
  hint: string;
  i: number;
}) {
  return (
    <Link
      href={href}
      style={{ "--i": i } as CSSProperties}
      className="group grid min-h-28 press rv content-between gap-3 rounded-(--radius-2xl) bg-card p-4 shadow-(--shadow-card) transition-shadow duration-(--motion-base) hover:shadow-(--shadow-card-hover) focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <span className="flex items-start justify-between gap-2">
        <IconTile icon={icon} tone={tone} />
        <ArrowRight
          aria-hidden="true"
          className="size-4 text-muted-foreground/70 transition-transform duration-(--motion-fast) ease-snap group-hover:translate-x-0.5 rtl:rotate-180"
        />
      </span>
      <span className="grid gap-0.5">
        <span className="leading-snug font-bold text-balance">{label}</span>
        <span className="text-[0.8125rem] leading-snug text-pretty text-muted-foreground">{hint}</span>
      </span>
    </Link>
  );
}

/** Same boxes as the overview: greeting, availability, the lists, tiles, and the rail. */
function OverviewSkeleton() {
  return (
    <div role="status" className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_18.75rem]">
      <div className="grid gap-6">
        <div className="grid gap-4 rounded-(--radius-3xl) bg-card p-4 shadow-(--shadow-card) sm:p-6">
          <div className="flex items-center gap-4">
            <Skeleton className="size-16 shrink-0 rounded-full sm:size-20" />
            <div className="grid flex-1 gap-2">
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="h-8 w-64 max-w-full" />
              <Skeleton className="h-5 w-24 rounded-full" />
            </div>
          </div>
          <Skeleton className="h-(--control-h) w-44 rounded-(--control-radius)" />
        </div>
        <Skeleton className="h-28 rounded-(--radius-2xl)" />
        <div className="grid gap-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-40 rounded-(--radius-2xl)" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-(--radius-2xl)" />
          ))}
        </div>
      </div>
      <div className="grid content-start gap-6">
        <div className="grid gap-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-64 rounded-(--radius-2xl)" />
        </div>
        <Skeleton className="h-32 rounded-(--radius-2xl)" />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <SuspenseReveal fallback={<OverviewSkeleton />}>
      <Overview />
    </SuspenseReveal>
  );
}
