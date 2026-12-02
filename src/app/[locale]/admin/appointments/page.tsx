import { CalendarDays } from "lucide-react";
import type { Route } from "next";
import {
  DataTable,
  EmptyState,
  FilterPills,
  PageHeader,
  StatusBadge,
  type Column,
} from "@/components/layout/app-ui";
import { SuspenseReveal } from "@/components/motion/suspense-reveal";
import { ROUTES } from "@/config/routes";
import {
  AdminListSkeleton,
  AdminPager,
  appointmentTone,
  CancelAppointmentButton,
  listHref,
  pageParam,
} from "@/features/admin";
import { ADMIN_PAGE, adminMetadata, listAppointments, type AppointmentFilter } from "@/features/admin/server";
import { requireArea } from "@/features/auth/server";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";
import { taka } from "@/lib/money";

export async function generateMetadata() {
  return adminMetadata("manage.appointments");
}

const FILTERS: AppointmentFilter[] = ["upcoming", "past", "cancelled", "all"];
type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Appointments({ searchParams }: { searchParams: Promise<SP> }) {
  const [sp, locale, t, fmt] = await Promise.all([searchParams, getLocale(), getT(), getFormatter()]);
  await requireArea("appointments", locale, localeHref(locale, ROUTES.adminAppointments));
  const raw = one(sp.show);
  const show = (FILTERS as string[]).includes(raw) ? (raw as AppointmentFilter) : "upcoming";
  const page = pageParam(one(sp.page));
  const found = await listAppointments(show, page);
  const rows = found.slice(0, ADMIN_PAGE);
  const more = found.length > ADMIN_PAGE;
  const base = localeHref(locale, ROUTES.adminAppointments);
  const href = (p: { show?: AppointmentFilter; page?: number }) =>
    listHref(base, { show: p.show ?? show, page: p.page ?? 1 }, { show: "upcoming", page: 1 }) as Route;

  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    {
      key: "when",
      header: t("admin.when"),
      mobile: "title",
      className: "whitespace-nowrap",
      // Date over time: one long "1 Dec 2026, 7:00 PM" line took the room the other columns needed.
      cell: (a) => (
        <time dateTime={a.startsAt.toISOString()} className="inline-grid">
          <span className="font-semibold">{fmt.date(a.startsAt)}</span>
          <span className="text-xs text-muted-foreground">
            {fmt.date(a.startsAt, { timeStyle: "short" })}
          </span>
        </time>
      ),
    },
    {
      key: "status",
      header: t("common.status"),
      className: "min-w-40",
      // The cancel button sits under the status, not in its own column: seven
      // columns didn't fit beside the admin menu at 1280px and pushed it out of view.
      cell: (a) => (
        <span className="grid justify-items-start gap-2">
          <StatusBadge tone={appointmentTone(a.status)}>{t(`manage.visit.${a.status}`)}</StatusBadge>
          {a.status === "confirmed" || a.status === "pending_payment" ? (
            <CancelAppointmentButton id={a.id} when={fmt.dateTime(a.startsAt)} />
          ) : null}
        </span>
      ),
    },
    { key: "vet", header: t("admin.vet"), className: "min-w-32", cell: (a) => a.vet },
    {
      key: "owner",
      header: t("monitor.owner"),
      className: "min-w-36",
      cell: (a) => (
        <span className="grid min-w-0">
          <span className="truncate">{a.owner ?? a.ownerEmail ?? "—"}</span>
          {a.ownerPhone ? (
            <a href={`tel:${a.ownerPhone}`} className="text-xs text-primary tabular-nums hover:underline">
              {a.ownerPhone}
            </a>
          ) : null}
        </span>
      ),
    },
    {
      key: "fees",
      header: t("adminui.visits.fees"),
      className: "whitespace-nowrap tabular-nums",
      cell: (a) => (
        <span className="inline-grid w-max text-end md:text-start">
          <span>{t("adminui.visits.booking", { amount: taka(fmt, a.bookingFee) })}</span>
          <span className="text-xs text-muted-foreground">
            {t("adminui.visits.visit", { amount: taka(fmt, a.visitFee) })}
          </span>
        </span>
      ),
    },
    {
      key: "reason",
      header: t("adminui.visits.reason"),
      className: "min-w-40 max-w-64",
      cell: (a) => <span className="line-clamp-2 text-pretty">{a.reason ?? "—"}</span>,
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader title={t("manage.appointments")} sub={t("manage.appointmentsSub")} icon={CalendarDays} />
      <FilterPills
        label={t("common.status")}
        items={FILTERS.map((f) => ({
          href: href({ show: f }),
          label: t(`manage.visits.${f}`),
          active: f === show,
        }))}
      />
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(a) => a.id}
        caption={t("manage.appointments")}
        empty={
          <EmptyState
            icon={CalendarDays}
            title={t(`adminui.visits.empty.${show}`)}
            body={show === "upcoming" ? t("adminui.visits.emptyBody") : undefined}
          />
        }
      />
      <AdminPager
        page={page}
        prevHref={page > 1 ? href({ page: page - 1 }) : undefined}
        nextHref={more ? href({ page: page + 1 }) : undefined}
        label={t("adminui.pages")}
        prev={t("adminui.prev")}
        next={t("adminui.next")}
        pageLabel={t("common.page", { n: fmt.number(page) })}
      />
    </div>
  );
}

export default async function AdminAppointmentsPage({
  searchParams,
}: PageProps<"/[locale]/admin/appointments">) {
  const t = await getT();
  return (
    <SuspenseReveal fallback={<AdminListSkeleton label={t("loading.label")} search={false} rows={6} />}>
      <Appointments searchParams={searchParams} />
    </SuspenseReveal>
  );
}
