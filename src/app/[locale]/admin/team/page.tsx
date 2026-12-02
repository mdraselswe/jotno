import { Crown, ScrollText, ShieldCheck } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { PageHeader, StatusBadge } from "@/components/layout/app-ui";
import { SuspenseReveal } from "@/components/motion/suspense-reveal";
import { ROUTES } from "@/config/routes";
import {
  AddAdminForm,
  AdminListSkeleton,
  GrantForm,
  listHref,
  RemoveAdminButton,
  RevokeAreaButton,
  SuperToggle,
} from "@/features/admin";
import { adminMetadata, adminTeam } from "@/features/admin/server";
import { requireArea } from "@/features/auth/server";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";

export async function generateMetadata() {
  return adminMetadata("team.title");
}

async function Team() {
  const [locale, t, fmt] = await Promise.all([getLocale(), getT(), getFormatter()]);
  const me = await requireArea("team", locale, localeHref(locale, ROUTES.adminTeam));
  const team = (await adminTeam()) ?? [];
  const audit = localeHref(locale, ROUTES.adminAudit);
  // Today in Bangladesh (UTC+6): the first day a grant may end on.
  const now = new Date();
  const today = new Date(now.getTime() + 6 * 3_600_000).toISOString().slice(0, 10);

  return (
    <div className="grid max-w-5xl gap-6">
      <PageHeader title={t("team.title")} sub={t("team.sub")} icon={ShieldCheck} />

      <section
        aria-labelledby="team-add"
        className="grid gap-3 rounded-(--radius-2xl) bg-card p-4 shadow-(--shadow-card) sm:p-5"
      >
        <h2 id="team-add" className="font-heading text-base font-bold">
          {t("team.add")}
        </h2>
        <AddAdminForm />
      </section>

      <section aria-labelledby="team-list" className="grid gap-3">
        <h2 id="team-list" className="text-sm font-semibold text-muted-foreground">
          {t("team.count", { n: fmt.number(team.length) })}
        </h2>
        <ul className="grid gap-4">
          {team.map((a) => {
            const name = a.name ?? a.email ?? a.phone ?? a.id.slice(0, 8);
            const self = a.id === me.id;
            return (
              <li
                key={a.id}
                className="grid gap-4 rounded-(--radius-2xl) bg-card p-4 shadow-(--shadow-card) sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="grid min-w-0 gap-0.5">
                    <p className="flex flex-wrap items-center gap-2 font-heading text-base font-bold">
                      <span className="truncate">{name}</span>
                      {a.superAdmin ? (
                        <StatusBadge tone="primary">
                          <Crown aria-hidden="true" className="size-3.5" />
                          {t("team.super")}
                        </StatusBadge>
                      ) : null}
                      {self ? <StatusBadge tone="neutral">{t("team.you")}</StatusBadge> : null}
                    </p>
                    <p className="truncate text-sm text-muted-foreground">
                      {[a.email, a.phone].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {a.email ? (
                      <Link
                        href={listHref(audit, { q: a.email }) as Route}
                        className="inline-flex h-(--control-h-sm) items-center gap-1.5 rounded-(--control-radius) px-3 text-sm font-medium text-primary hover:bg-muted"
                      >
                        <ScrollText aria-hidden="true" className="size-4" />
                        {t("team.activity")}
                      </Link>
                    ) : null}
                    <SuperToggle adminId={a.id} on={a.superAdmin} name={name} />
                    {self ? null : <RemoveAdminButton adminId={a.id} name={name} />}
                  </div>
                </div>

                {a.superAdmin ? (
                  <p className="text-sm text-muted-foreground">{t("team.superHint")}</p>
                ) : (
                  <>
                    {a.grants.length > 0 ? (
                      <ul className="grid gap-1 rounded-(--radius-xl) bg-muted/50 p-2">
                        {a.grants.map((g) => {
                          const label = t(`team.area.${g.area}`);
                          return (
                            <li
                              key={g.area}
                              className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2 py-1"
                            >
                              <span className="min-w-0 flex-1 text-sm font-medium">{label}</span>
                              <span className="text-xs text-muted-foreground">
                                {g.expiresAt
                                  ? t("team.untilDate", {
                                      date: fmt.date(g.expiresAt, { dateStyle: "medium" }),
                                    })
                                  : t("team.forever")}
                                {g.note ? ` · ${g.note}` : ""}
                              </span>
                              <RevokeAreaButton adminId={a.id} area={g.area} label={label} />
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="text-sm text-muted-foreground">{t("team.none")}</p>
                    )}
                    <details className="group rounded-(--radius-xl) ring-1 ring-border">
                      <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-semibold text-primary">
                        {t("team.give")}
                      </summary>
                      <div className="border-t border-border p-3">
                        <GrantForm adminId={a.id} has={a.grants.map((g) => g.area)} today={today} />
                      </div>
                    </details>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

export default async function AdminTeamPage() {
  const t = await getT();
  return (
    <SuspenseReveal fallback={<AdminListSkeleton label={t("loading.label")} />}>
      <Team />
    </SuspenseReveal>
  );
}
