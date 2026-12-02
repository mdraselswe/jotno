import { LifeBuoy } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { EmptyState, FilterPills, PageHeader } from "@/components/layout/app-ui";
import { SuspenseReveal } from "@/components/motion/suspense-reveal";
import { adminHelpPath, ROUTES } from "@/config/routes";
import { AdminListSkeleton, listHref } from "@/features/admin";
import { adminMetadata } from "@/features/admin/server";
import { requireArea } from "@/features/auth/server";
import { HelpStatusBadge } from "@/features/help";
import { adminTickets, HELP_SHOWS, type HelpShow } from "@/features/help/server";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";

export async function generateMetadata() {
  return adminMetadata("help.admin.title");
}

async function Inbox({ searchParams }: { searchParams: Promise<{ show?: string | string[] }> }) {
  const [sp, locale, t, fmt] = await Promise.all([searchParams, getLocale(), getT(), getFormatter()]);
  const me = await requireArea("help", locale, localeHref(locale, ROUTES.adminHelp));
  const raw = typeof sp.show === "string" ? sp.show : "open";
  const show: HelpShow = (HELP_SHOWS as readonly string[]).includes(raw) ? (raw as HelpShow) : "open";
  const rows = await adminTickets(show, me.id);
  const base = localeHref(locale, ROUTES.adminHelp);

  return (
    <div className="grid max-w-5xl gap-6">
      <PageHeader title={t("help.admin.title")} sub={t("help.admin.sub")} icon={LifeBuoy} />
      <FilterPills
        label={t("help.admin.title")}
        items={HELP_SHOWS.map((s) => ({
          href: listHref(base, { show: s }, { show: "open" }) as Route,
          label: t(`help.admin.show.${s}`),
          active: s === show,
        }))}
      />
      {rows.length === 0 ? (
        <EmptyState icon={LifeBuoy} title={t("help.admin.empty")} />
      ) : (
        <ul className="grid gap-2">
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                href={localeHref(locale, adminHelpPath(r.id)) as Route}
                className="grid gap-1 rounded-(--radius-xl) bg-card px-4 py-3 shadow-(--shadow-card) transition-colors duration-(--motion-fast) hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 flex-1 truncate font-semibold">{r.subject}</span>
                  <HelpStatusBadge status={r.status} t={t} />
                </span>
                <span className="text-xs text-muted-foreground">
                  {t(`help.kind.${r.kind as "bug"}`)} · {r.who ?? "—"} (
                  {t(`manage.role.${r.role as "owner"}`)}) ·{" "}
                  {fmt.date(r.updatedAt, { dateStyle: "medium", timeStyle: "short" })}
                  {r.assignee ? ` · ${t("help.assign")}: ${r.assignee}` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default async function AdminHelpPage({ searchParams }: PageProps<"/[locale]/admin/help">) {
  const t = await getT();
  return (
    <SuspenseReveal fallback={<AdminListSkeleton label={t("loading.label")} />}>
      <Inbox searchParams={searchParams} />
    </SuspenseReveal>
  );
}
