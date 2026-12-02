import {
  BadgeCheck,
  Banknote,
  CircleCheck,
  Clock,
  Flag,
  Gauge,
  HandCoins,
  MessageCircleQuestion,
  MessagesSquare,
  PackageCheck,
  PhoneMissed,
  PiggyBank,
  ReceiptText,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Undo2,
  UserCheck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { PageHeader, StatCard, StatGrid, StatusBadge, type Tone } from "@/components/layout/app-ui";
import {
  GroupCaption,
  GroupedList,
  GroupedRow,
  GroupedSection,
  IconTile,
  type TileTone,
} from "@/components/layout/grouped-list";
import { SuspenseReveal } from "@/components/motion/suspense-reveal";
import { ROUTES } from "@/config/routes";
import { AdminOverviewSkeleton, listHref, MyAccess } from "@/features/admin";
import { adminCounts, consultAlerts, adminMetadata } from "@/features/admin/server";
import { isAdminArea, mayUse, type AdminScope } from "@/features/auth";
import { requireRole, adminAccess } from "@/features/auth/server";
import { platformSummary } from "@/features/payments/server";
import type { MessageKey } from "@/i18n";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";
import { taka } from "@/lib/money";

export async function generateMetadata() {
  return adminMetadata();
}

interface Tile {
  /** The admin area it belongs to (hidden from admins without it). */
  area?: AdminScope;
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  href?: Route;
  tone?: Tone;
}

/** A caption and a row of number tiles: four across on tablets, two beside the rail. */
function Group({ id, title, tiles }: { id: string; title: string; tiles: Tile[] }) {
  return (
    <section className="grid" aria-labelledby={id}>
      <GroupCaption id={id}>{title}</GroupCaption>
      <StatGrid className="md:grid-cols-4 xl:grid-cols-2">
        {tiles.map((tile) => (
          <StatCard key={tile.label} {...tile} />
        ))}
      </StatGrid>
    </section>
  );
}

async function Overview({ searchParams }: { searchParams: Promise<{ denied?: string | string[] }> }) {
  const [locale, t, fmt] = await Promise.all([getLocale(), getT(), getFormatter()]);
  const me = await requireRole(["admin"], locale, localeHref(locale, ROUTES.admin));
  const access = await adminAccess(me);
  const can = (area?: AdminScope) => !area || mayUse(access, area);
  const deniedRaw = (await searchParams).denied;
  const denied = typeof deniedRaw === "string" && (isAdminArea(deniedRaw) || deniedRaw === "team");
  const [c, money, consults] = await Promise.all([adminCounts(), platformSummary(), consultAlerts()]);
  const to = (route: string, params: Record<string, string> = {}) =>
    listHref(localeHref(locale, route), params) as Route;
  const n = (v: number) => fmt.number(v);

  // Things that wait on the team, most urgent first; only the ones that need someone show.
  const attention: (Tile & { count: number })[] = [
    {
      count: consults.reports,
      label: t("monitor.alert.reports"),
      value: n(consults.reports),
      hint: t("adminui.home.reportsHint"),
      icon: ShieldAlert,
      area: "consults" as const,
      href: to(ROUTES.adminConsults, { show: "reported" }),
      tone: "danger" as const,
    },
    {
      count: c.refundsDue,
      label: t("adminui.home.refundsDue"),
      value: n(c.refundsDue),
      hint: t("adminui.home.refundsDueHint"),
      icon: Undo2,
      href: to(ROUTES.adminPayments),
      area: "payments" as const,
      tone: "danger" as const,
    },
    {
      count: c.openReports,
      label: t("admin.openReports"),
      value: n(c.openReports),
      hint: t("adminui.home.openReportsHint"),
      icon: Flag,
      area: "reports" as const,
      href: to(ROUTES.adminReports),
      tone: "danger" as const,
    },
    {
      count: c.paymentsReview,
      label: t("adminui.home.paymentsReview"),
      value: n(c.paymentsReview),
      hint: t("adminui.home.paymentsReviewHint"),
      icon: ReceiptText,
      area: "payments" as const,
      href: to(ROUTES.adminPayments),
      tone: "warning" as const,
    },
    {
      count: c.pending,
      label: t("admin.pendingVets"),
      value: n(c.pending),
      hint: t("adminui.home.pendingVetsHint"),
      icon: UserCheck,
      href: to(ROUTES.adminVets, { status: "pending" }),
      area: "vets" as const,
      tone: "warning" as const,
    },
    {
      count: consults.late7,
      label: t("monitor.alert.late"),
      value: n(consults.late7),
      hint: t("adminui.home.lateHint"),
      icon: Clock,
      area: "consults" as const,
      href: to(ROUTES.adminConsults, { show: "late" }),
      tone: "warning" as const,
    },
    {
      // Paid orders and cash-on-delivery orders waiting for the phone check. The
      // link opens just that status when only one kind waits, else all open orders.
      count: c.paidOrders + c.placedOrders,
      label: t("admin.paidOrders"),
      value: n(c.paidOrders + c.placedOrders),
      hint: t("adminui.home.ordersHint"),
      icon: PackageCheck,
      area: "shop" as const,
      href:
        c.placedOrders === 0
          ? to(ROUTES.adminShop, { status: "paid" })
          : c.paidOrders === 0
            ? to(ROUTES.adminShop, { status: "placed" })
            : to(ROUTES.adminShop),
      tone: "warning" as const,
    },
  ].filter((a) => a.count > 0 && can(a.area));

  const people: Tile[] = (
    [
      { label: t("admin.users"), value: n(c.users), icon: Users, href: to(ROUTES.adminUsers) },
      {
        label: t("adminui.home.owners"),
        value: n(c.owners),
        icon: Users,
        href: to(ROUTES.adminUsers, { role: "owner" }),
      },
      {
        label: t("admin.verifiedVets"),
        value: n(c.verified),
        icon: BadgeCheck,
        href: to(ROUTES.adminVets, { status: "verified" }),
        tone: "success",
      },
      { label: t("admin.openQuestions"), value: n(c.openQuestions), icon: MessageCircleQuestion },
    ] satisfies Tile[]
  ).map((tile) => (tile.href && !can("users") && !can("vets") ? { ...tile, href: undefined } : tile));
  const care: Tile[] = [
    {
      label: t("admin.activeConsults"),
      value: n(c.activeConsults),
      icon: MessagesSquare,
      href: to(ROUTES.adminConsults, { show: "active" }),
      tone: "primary",
    },
    {
      label: t("admin.consults30"),
      value: n(c.consults30),
      icon: Stethoscope,
      href: to(ROUTES.adminConsults),
    },
    {
      label: t("admin.refunded30"),
      value: n(c.refunded30),
      icon: Undo2,
      href: to(ROUTES.adminConsults, { show: "refunded" }),
    },
    {
      label: t("monitor.alert.calls"),
      value: n(consults.noAnswerCalls7),
      icon: PhoneMissed,
      href: to(ROUTES.adminConsults, { show: "calls" }),
    },
  ];
  // Care numbers link to the chat monitor; without it they are plain numbers.
  const careShown = care.map((tile) => (can("consults") ? tile : { ...tile, href: undefined }));
  const cash: Tile[] = [
    { label: t("admin.charges30"), value: taka(fmt, money.charges30), icon: Banknote },
    {
      label: t("admin.income30"),
      value: taka(fmt, money.income30),
      icon: PiggyBank,
      tone: "success",
      hint: t("adminui.home.incomeAll", { amount: taka(fmt, money.incomeAll) }),
    },
    { label: t("adminui.home.refunds30"), value: taka(fmt, Math.abs(money.refunds30)), icon: Undo2 },
    {
      label: t("admin.owed"),
      value: taka(fmt, money.owed),
      icon: HandCoins,
      href: to(ROUTES.adminPayouts),
      hint: t("adminui.home.owedHint"),
    },
  ];

  const tasks: {
    href: Route;
    icon: LucideIcon;
    tone: TileTone;
    title: MessageKey;
    body: MessageKey;
    area: AdminScope;
  }[] = [
    {
      href: to(ROUTES.adminVets, { status: "pending" }),
      icon: UserCheck,
      tone: "blue",
      title: "adminui.task.verify",
      area: "vets" as const,
      body: "adminui.task.verifySub",
    },
    {
      href: to(ROUTES.adminPayments),
      icon: Wallet,
      tone: "green",
      title: "adminui.task.payments",
      area: "payments" as const,
      body: "adminui.task.paymentsSub",
    },
    {
      href: to(ROUTES.adminPayouts),
      icon: HandCoins,
      tone: "teal",
      title: "adminui.task.payouts",
      area: "payments" as const,
      body: "adminui.task.payoutsSub",
    },
    {
      href: to(ROUTES.adminUsers),
      icon: Users,
      tone: "violet",
      title: "adminui.task.findPerson",
      area: "users" as const,
      body: "adminui.task.findPersonSub",
    },
    {
      href: to(ROUTES.adminFeatured),
      icon: Sparkles,
      tone: "amber",
      title: "adminui.task.feature",
      area: "featured" as const,
      body: "adminui.task.featureSub",
    },
    {
      href: to(ROUTES.adminSettings),
      icon: Settings,
      tone: "gray",
      title: "adminui.task.settings",
      area: "settings" as const,
      body: "adminui.task.settingsSub",
    },
    {
      href: to(ROUTES.adminAudit),
      icon: ScrollText,
      tone: "orange",
      title: "adminui.task.audit",
      area: "audit" as const,
      body: "adminui.task.auditSub",
    },
  ];

  const shownTasks = tasks.filter((task) => can(task.area));
  if (can("team"))
    shownTasks.push({
      href: to(ROUTES.adminTeam),
      icon: ShieldCheck,
      tone: "blue",
      title: "team.title",
      body: "team.taskSub",
      area: "team" as const,
    });
  const waiting = attention.reduce((sum, a) => sum + a.count, 0);

  return (
    <div className="grid gap-6">
      <PageHeader title={t("admin.title")} sub={t("admin.sub")} icon={Gauge} />
      {denied ? (
        <p role="alert" className="rounded-(--radius-2xl) bg-soft-amber p-4 text-sm font-medium text-pretty">
          {t("team.denied")}
        </p>
      ) : null}
      {access && !access.super ? <MyAccess areas={access.areas} /> : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_18.75rem] xl:items-start">
        {/* Main column: what waits on the team, then the key numbers */}
        <div className="grid min-w-0 gap-6">
          <section className="grid" aria-labelledby="attention-title">
            <GroupCaption
              id="attention-title"
              action={
                attention.length > 0 ? (
                  <StatusBadge tone="danger">{t("adminui.home.waiting", { n: n(waiting) })}</StatusBadge>
                ) : undefined
              }
            >
              {t("adminui.home.attention")}
            </GroupCaption>
            {attention.length > 0 ? (
              <GroupedList>
                {attention.map((a, i) => (
                  <GroupedRow
                    key={a.label}
                    className="rv"
                    style={{ "--i": i } as CSSProperties}
                    href={a.href}
                    lead={<IconTile icon={a.icon} tone={a.tone === "danger" ? "red" : "amber"} />}
                    title={a.label}
                    sub={a.hint}
                    trail={
                      <StatusBadge
                        tone={a.tone === "danger" ? "danger" : "warning"}
                        className="min-w-9 justify-center tabular-nums"
                      >
                        {a.value}
                      </StatusBadge>
                    }
                  />
                ))}
              </GroupedList>
            ) : (
              <p className="flex items-center gap-3 rounded-(--radius-2xl) bg-soft-green p-4 text-sm font-medium shadow-(--shadow-card) sm:p-5">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-success text-success-foreground">
                  <CircleCheck aria-hidden="true" className="size-5" />
                </span>
                {t("adminui.home.allClear")}
              </p>
            )}
          </section>

          <Group id="care-title" title={t("adminui.home.care")} tiles={careShown} />
          <Group id="people-title" title={t("adminui.home.people")} tiles={people} />
        </div>

        {/* Rail: money at a glance, then shortcuts (below the main column on smaller screens) */}
        <aside className="grid min-w-0 content-start gap-6 xl:sticky xl:top-24">
          {can("payments") ? (
            <GroupedSection
              id="money-title"
              title={t("adminui.home.money")}
              action={
                <Link href={to(ROUTES.adminPayments)} className="text-primary hover:underline">
                  {t("common.seeAll")}
                </Link>
              }
            >
              {cash.map((m) => (
                <GroupedRow
                  key={m.label}
                  href={m.href}
                  chevron={false}
                  wrap
                  lead={<IconTile icon={m.icon} tone={m.tone === "success" ? "green" : "gray"} />}
                  title={m.label}
                  sub={m.hint}
                  trail={
                    <span className="font-heading text-base font-bold text-foreground tabular-nums">
                      {m.value}
                    </span>
                  }
                />
              ))}
            </GroupedSection>
          ) : null}

          {shownTasks.length > 0 ? (
            <GroupedSection id="tasks-title" title={t("adminui.home.tasks")}>
              {shownTasks.map(({ href, icon, tone, title, body }) => (
                <GroupedRow
                  key={title}
                  href={href}
                  wrap
                  lead={<IconTile icon={icon} tone={tone} />}
                  title={t(title)}
                  sub={t(body)}
                />
              ))}
            </GroupedSection>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

export default async function AdminPage({ searchParams }: PageProps<"/[locale]/admin">) {
  const t = await getT();
  return (
    <SuspenseReveal fallback={<AdminOverviewSkeleton label={t("loading.label")} />}>
      <Overview searchParams={searchParams} />
    </SuspenseReveal>
  );
}
