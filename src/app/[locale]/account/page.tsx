import {
  ArrowRight,
  CalendarDays,
  Gift,
  MessageCircle,
  MessageCircleQuestion,
  Package,
  PawPrint,
  ShoppingBag,
  Siren,
  Stethoscope,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { Suspense, type CSSProperties } from "react";
import { CompanionCard } from "@/components/brand/companion";
import { StatusBadge, type BadgeTone } from "@/components/layout/app-ui";
import {
  GroupCaption,
  GroupedList,
  GroupedRow,
  GroupedSection,
  IconTile,
  type TileTone,
} from "@/components/layout/grouped-list";
import { HealthRing } from "@/components/layout/health-ring";
import { ButtonLink } from "@/components/ui/button-link";
import { Skeleton } from "@/components/ui/skeleton";
import { business } from "@/config";
import { chatPath, orderPath, petPath, ROUTES } from "@/config/routes";
import { listOwnerAppointments } from "@/features/appointments/server";
import { UserAvatar } from "@/features/auth";
import { requireViewer } from "@/features/auth/server";
import { listOwnerConsults } from "@/features/consults/server";
import { dueState, type DueState } from "@/features/health";
import { PushPrompt } from "@/features/notifications";
import {
  AddPetTile,
  ageLabel,
  currentCare,
  DUE_BADGE,
  PetAvatar,
  PetTile,
  worstState,
} from "@/features/pets";
import { listPets, upcomingCare } from "@/features/pets/server";
import { ORDER_STATUS, type OrderStatus } from "@/features/shop";
import { myOrders } from "@/features/shop/server";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { dhakaDay, dhakaMinute } from "@/lib/dhaka";
import { localeHref } from "@/lib/locale-href";
import { taka } from "@/lib/money";
import { isPast } from "@/lib/time";
import { cn } from "@/lib/utils";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata() {
  const t = await getT();
  return pageMetadata(t("nav.account"), t("account.sub"), ROUTES.account, await getLocale());
}

const ORDER_TONE: Partial<Record<OrderStatus, BadgeTone>> = {
  pending_payment: "warning",
  delivered: "success",
  cancelled: "neutral",
  returned: "neutral",
};

/** How a pet's care reads at a glance: the ring's fill and colour per due state. */
const RING: Record<DueState, { value: number; tone: "green" | "amber" | "red" | "blue" }> = {
  ok: { value: 100, tone: "green" },
  soon: { value: 62, tone: "amber" },
  due: { value: 22, tone: "red" },
  none: { value: 0, tone: "blue" },
};

/** "কী করতে চান?": a white tile with a coloured icon, a label and one line of help. */
function QuickTile({
  href,
  icon,
  tone,
  label,
  hint,
  i,
  className,
}: {
  href: Route;
  icon: LucideIcon;
  tone: TileTone;
  label: string;
  hint: string;
  i: number;
  className?: string;
}) {
  return (
    <Link
      href={href}
      style={{ "--i": i } as CSSProperties}
      className={cn(
        "group grid min-h-28 press rv content-between gap-3 rounded-(--radius-2xl) bg-card p-4 shadow-(--shadow-card) transition-shadow duration-(--motion-base) hover:shadow-(--shadow-card-hover) focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        className,
      )}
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

function SeeAll({ href, label }: { href: Route; label: string }) {
  return (
    <Link href={href} className="text-primary hover:underline">
      {label}
    </Link>
  );
}

async function Overview() {
  const locale = await getLocale();
  const t = await getT();
  const fmt = await getFormatter();
  const viewer = await requireViewer(locale, localeHref(locale, ROUTES.account));
  const [pets, care, appts, consults, orders] = await Promise.all([
    listPets(viewer.id),
    upcomingCare(viewer.id),
    listOwnerAppointments(viewer.id),
    listOwnerConsults(viewer.id),
    myOrders(viewer.id),
  ]);
  const now = new Date();
  const today = dhakaDay(now);
  const hour = Math.floor(dhakaMinute(now) / 60);
  const name = viewer.fullName?.trim().split(/\s+/)[0];
  const greeting = name
    ? t(
        hour >= 4 && hour < 12
          ? "ownerui.greet.morning"
          : hour >= 12 && hour < 17
            ? "ownerui.greet.afternoon"
            : "ownerui.greet.evening",
        { name },
      )
    : t("ownerui.greet.hello");

  const day = (d: string) => fmt.date(new Date(`${d}T00:00:00+06:00`));
  const href = (r: string) => localeHref(locale, r);

  // Newest record of each vaccine/medicine only, so a replaced one isn't "due"; soonest first.
  const current = currentCare(care)
    .filter((c) => c.dueOn)
    .sort((a, b) => (a.dueOn ?? "").localeCompare(b.dueOn ?? ""));
  const first = current[0];
  const firstState = first ? dueState(first.dueOn, today) : "none";
  const urgent = first && (firstState === "due" || firstState === "soon") ? first : null;

  // What the companion says: the most urgent thing, or that all is well.
  const say =
    pets.length === 0
      ? t("ac.home.noPets")
      : urgent
        ? t(firstState === "due" ? "ac.home.due" : "ac.home.soon", {
            pet: urgent.petName,
            item: urgent.title,
            date: day(urgent.dueOn ?? today),
          })
        : current.length === 0 && pets[0]
          ? t("ac.home.noRecords", { pet: pets[0].name })
          : t("ac.home.allGood");

  const upcoming = appts
    .filter((a) => a.status === "confirmed" && !isPast(a.startsAt))
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const activeChats = consults.filter((c) => c.status === "active");
  const next = upcoming[0];

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_18.75rem] xl:items-start">
      {/* Main column */}
      <div className="grid min-w-0 gap-6">
        <CompanionCard labelledBy="home-h" title={<h1 id="home-h">{greeting}</h1>} say={say}>
          {pets.length === 0 ? (
            <ButtonLink href={href(ROUTES.newPet)} size="sm">
              <PawPrint aria-hidden="true" />
              {t("pets.add")}
            </ButtonLink>
          ) : urgent ? (
            <ButtonLink href={href(petPath(urgent.petId))} size="sm">
              <PawPrint aria-hidden="true" />
              {urgent.petName}
            </ButtonLink>
          ) : null}
          <ButtonLink
            href={href(ROUTES.vets)}
            size="sm"
            variant={pets.length === 0 || urgent ? "soft" : "default"}
          >
            <Stethoscope aria-hidden="true" />
            {t("ownerui.quick.find")}
          </ButtonLink>
        </CompanionCard>

        {/* Health: one row per pet, a ring for how its care stands */}
        {pets.length > 0 ? (
          <GroupedSection
            id="health-h"
            title={t("ac.home.health")}
            action={<SeeAll href={href(ROUTES.pets)} label={t("ac.home.morePets")} />}
          >
            {pets.slice(0, 4).map((pet, i) => {
              const state = worstState(
                care.filter((c) => c.petId === pet.id),
                today,
              );
              const nextFor = current.find((c) => c.petId === pet.id);
              const badge = state === "none" ? null : DUE_BADGE[state];
              const ring = RING[state];
              return (
                <GroupedRow
                  key={pet.id}
                  className="rv"
                  style={{ "--i": i } as CSSProperties}
                  href={href(petPath(pet.id))}
                  lead={<PetAvatar pet={pet} className="size-[2.125rem] rounded-[0.625rem]" />}
                  title={pet.name}
                  sub={
                    nextFor?.dueOn
                      ? t("ac.home.nextItem", { item: nextFor.title, date: day(nextFor.dueOn) })
                      : (ageLabel(t, fmt, pet.birthDate, today) ?? t("ac.home.nothingDue"))
                  }
                  trail={
                    <>
                      <StatusBadge tone={badge?.tone ?? "neutral"} className="max-[22rem]:hidden">
                        {badge ? t(badge.label) : t("ac.home.noRecordsTag")}
                      </StatusBadge>
                      <HealthRing value={ring.value} tone={ring.tone} />
                    </>
                  }
                />
              );
            })}
          </GroupedSection>
        ) : null}

        {/* Reminders only reach a device with notifications on */}
        {pets.length > 0 ? <PushPrompt topic="reminders" /> : null}

        {/* Quick actions */}
        <section aria-labelledby="quick-h" className="grid">
          <GroupCaption id="quick-h">{t("ownerui.quick.title")}</GroupCaption>
          <div className="grid grid-cols-2 gap-3">
            <QuickTile
              i={0}
              href={href(ROUTES.vets)}
              icon={Stethoscope}
              tone="blue"
              label={t("ownerui.quick.find")}
              hint={t("ownerui.quick.findHint")}
            />
            <QuickTile
              i={1}
              href={href(ROUTES.ask)}
              icon={MessageCircleQuestion}
              tone="violet"
              label={t("ownerui.quick.ask")}
              hint={t("ownerui.quick.askHint")}
            />
            <QuickTile
              i={2}
              href={href(ROUTES.newPet)}
              icon={PawPrint}
              tone="green"
              label={t("ownerui.quick.addPet")}
              hint={t("ownerui.quick.addPetHint")}
            />
            <QuickTile
              i={3}
              href={href(ROUTES.shop)}
              icon={ShoppingBag}
              tone="orange"
              label={t("ownerui.quick.shop")}
              hint={t("ownerui.quick.shopHint")}
            />
          </div>
          <GroupedList className="mt-3">
            <GroupedRow
              href={href(ROUTES.emergency)}
              lead={<IconTile icon={Siren} tone="red" />}
              title={t("ownerui.quick.emergency")}
              sub={t("ownerui.quick.emergencyHint")}
            />
            {business.quick.enabled ? (
              <GroupedRow
                href={href(ROUTES.quick)}
                lead={<IconTile icon={Zap} tone="amber" />}
                title={t("quick.ctaTitle", { fee: taka(fmt, business.quick.fee) })}
                sub={t("quick.ctaSub", { n: business.quick.answerMinutes })}
              />
            ) : null}
          </GroupedList>
        </section>

        {/* My pets */}
        <section aria-labelledby="pets-h" className="grid">
          <GroupCaption
            id="pets-h"
            action={
              pets.length > 0 ? <SeeAll href={href(ROUTES.pets)} label={t("common.seeAll")} /> : undefined
            }
          >
            {t("account.pets")}
          </GroupCaption>
          <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 [scrollbar-width:thin] gap-3 overflow-x-auto px-4 pt-1 pb-3 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0">
            {pets.map((pet) => {
              const state = worstState(
                care.filter((c) => c.petId === pet.id),
                today,
              );
              const badge = state === "none" || state === "ok" ? null : DUE_BADGE[state];
              return (
                <li key={pet.id} className="flex">
                  <PetTile
                    pet={pet}
                    locale={locale}
                    href={href(petPath(pet.id))}
                    sub={ageLabel(t, fmt, pet.birthDate, today) ?? undefined}
                    status={badge ? <StatusBadge tone={badge.tone}>{t(badge.label)}</StatusBadge> : null}
                  />
                </li>
              );
            })}
            <li className="flex">
              <AddPetTile href={href(ROUTES.newPet)} label={t("pets.add")} />
            </li>
          </ul>
        </section>
      </div>

      {/* Rail: next visit, chats, orders, invite (below the main column on phones) */}
      <aside className="grid min-w-0 content-start gap-6 xl:sticky xl:top-24">
        <section aria-labelledby="visit-h" className="grid">
          <GroupCaption
            id="visit-h"
            action={<SeeAll href={href(ROUTES.appointments)} label={t("common.seeAll")} />}
          >
            {t("ac.home.nextVisit")}
          </GroupCaption>
          {next ? (
            <Link
              href={href(ROUTES.appointments)}
              className="flex press items-center gap-3.5 rounded-(--radius-2xl) bg-card p-3.5 shadow-(--shadow-card) hover:shadow-(--shadow-card-hover)"
            >
              <time
                dateTime={next.startsAt.toISOString()}
                className="grid w-13 shrink-0 justify-items-center rounded-(--radius-lg) bg-soft-blue py-2 text-ink-blue"
              >
                <span className="font-heading text-xl leading-none font-bold tabular-nums">
                  {fmt.date(next.startsAt, { day: "numeric" })}
                </span>
                <span className="text-[0.6875rem] font-semibold">
                  {fmt.date(next.startsAt, { month: "short" })}
                </span>
              </time>
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="truncate font-semibold">{next.vetName}</span>
                <span className="truncate text-[0.8125rem] text-muted-foreground">
                  {fmt.date(next.startsAt, { weekday: "short", hour: "numeric", minute: "2-digit" })}
                  {next.clinic ? ` · ${next.clinic}` : ""}
                </span>
              </span>
            </Link>
          ) : (
            <GroupedList>
              <GroupedRow
                href={href(ROUTES.vets)}
                lead={<IconTile icon={CalendarDays} tone="gray" />}
                title={t("ownerui.visits.empty")}
                sub={t("ownerui.visits.emptyBody")}
              />
            </GroupedList>
          )}
        </section>

        <GroupedSection
          id="chats-h"
          title={t("ownerui.chats.title")}
          action={<SeeAll href={href(ROUTES.consults)} label={t("common.seeAll")} />}
        >
          {activeChats.length === 0 ? (
            <GroupedRow
              href={href(ROUTES.ask)}
              lead={<IconTile icon={MessageCircle} tone="gray" />}
              title={t("ownerui.chats.empty")}
              sub={t("ownerui.chats.emptyBody")}
            />
          ) : (
            activeChats
              .slice(0, 3)
              .map((c) => (
                <GroupedRow
                  key={c.id}
                  href={href(chatPath(c.id))}
                  chevron={false}
                  lead={
                    <UserAvatar
                      user={{ name: c.otherName, email: null, avatarUrl: c.otherPhoto, role: "vet" }}
                      className="size-[2.125rem]"
                    />
                  }
                  title={c.otherName ?? "—"}
                  sub={c.summary}
                  trail={
                    c.unread > 0 ? (
                      <StatusBadge tone="primary">
                        {t("ownerui.chats.new", { n: fmt.number(c.unread) })}
                      </StatusBadge>
                    ) : undefined
                  }
                />
              ))
          )}
        </GroupedSection>

        <GroupedSection
          id="orders-h"
          title={t("ownerui.orders.title")}
          action={<SeeAll href={href(ROUTES.orders)} label={t("common.seeAll")} />}
        >
          {orders.length === 0 ? (
            <GroupedRow
              href={href(ROUTES.shop)}
              lead={<IconTile icon={ShoppingBag} tone="gray" />}
              title={t("ownerui.orders.empty")}
              sub={t("ownerui.orders.emptyBody")}
            />
          ) : (
            orders
              .slice(0, 3)
              .map((o) => (
                <GroupedRow
                  key={o.id}
                  href={href(orderPath(o.id))}
                  chevron={false}
                  lead={<IconTile icon={Package} tone="orange" />}
                  title={t("shop.orderNo", { n: o.number })}
                  sub={`${fmt.date(o.createdAt)} · ${taka(fmt, o.total)}`}
                  trail={
                    <StatusBadge tone={ORDER_TONE[o.status] ?? "primary"}>
                      {t(ORDER_STATUS[o.status])}
                    </StatusBadge>
                  }
                />
              ))
          )}
        </GroupedSection>

        <Link
          href={href(ROUTES.invite)}
          className="grid press gap-2 rounded-(--radius-2xl) p-4 shadow-(--shadow-card) companion-glow hover:shadow-(--shadow-card-hover)"
        >
          <IconTile icon={Gift} tone="pink" />
          <span className="font-bold text-balance">{t("grow.inviteTitle")}</span>
          <span className="text-[0.8125rem] text-pretty text-muted-foreground">
            {t("grow.inviteTile", { n: business.referral.welcomePoints })}
          </span>
        </Link>

        {viewer.role === "owner" ? (
          <p className="px-1 text-sm">
            <Link
              href={href(ROUTES.forVets)}
              className="inline-flex items-center gap-1.5 text-primary underline underline-offset-4"
            >
              <Stethoscope aria-hidden="true" className="size-4" />
              {t("account.becomeVet")}
            </Link>
          </p>
        ) : null}
      </aside>
    </div>
  );
}

/** Same boxes as the overview: companion card, health rows, tiles, rail. */
function OverviewSkeleton() {
  return (
    <div role="status" className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_18.75rem]">
      <div className="grid gap-6">
        <Skeleton className="h-44 rounded-(--radius-4xl)" />
        <div className="grid gap-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-48 rounded-(--radius-2xl)" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-(--radius-2xl)" />
          ))}
        </div>
      </div>
      <div className="grid content-start gap-6">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-36 rounded-(--radius-2xl)" />
        ))}
      </div>
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <Overview />
    </Suspense>
  );
}
