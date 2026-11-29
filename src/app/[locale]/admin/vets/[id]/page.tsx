import {
  BookCheck,
  ExternalLink,
  FileText,
  History,
  IdCard,
  MessageSquareWarning,
  PencilLine,
  ShieldCheck,
  Stethoscope,
  TriangleAlert,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  EmptyState,
  PageHeader,
  SectionCard,
  StatCard,
  StatGrid,
  StatusBadge,
} from "@/components/layout/app-ui";
import { SuspenseReveal } from "@/components/motion/suspense-reveal";
import { ButtonLink } from "@/components/ui/button-link";
import { business } from "@/config";
import { adminConsultPath, adminVetPath, ROUTES, vetPath } from "@/config/routes";
import {
  AdminDetailSkeleton,
  auditActionName,
  auditTone,
  BackLink,
  DocumentButton,
  FactList,
  listHref,
  providerTone,
  registerStatus,
  registerTone,
  ReviewActions,
  VERIFY_CHECKS,
  VERIFY_OVERRIDES,
  type VerifyCheck,
  type VerifyOverride,
} from "@/features/admin";
import {
  adminMetadata,
  providerForReview,
  vetConsultStats,
  vetHandoffStats,
  vetMissedChats,
} from "@/features/admin/server";
import { requireRole } from "@/features/auth/server";
import { missingDocs, REQUIRED_DOCS, VetProfileForm, vetProfileValues } from "@/features/providers";
import { getMyProvider } from "@/features/providers/server";
import type { MessageKey } from "@/i18n";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";
import { taka } from "@/lib/money";

export async function generateMetadata() {
  return adminMetadata("adminui.meta.vet");
}

/** The checklist ticks saved with a verification (unknown or old entries are skipped). */
function checksOf(meta: unknown): VerifyCheck[] {
  const raw = meta && typeof meta === "object" && "checks" in meta ? meta.checks : null;
  return Array.isArray(raw) ? VERIFY_CHECKS.filter((c) => raw.includes(c)) : [];
}

/** How a verification skipped the normal review, from its audit entry. */
function overridesOf(meta: unknown): VerifyOverride[] {
  const raw = meta && typeof meta === "object" && "override" in meta ? meta.override : null;
  return Array.isArray(raw) ? VERIFY_OVERRIDES.filter((o) => raw.includes(o)) : [];
}

const DOC_KIND: Record<string, MessageKey> = {
  bvc_certificate: "vet.docBvc",
  degree: "vet.docDegree",
  nid: "vet.docNid",
  other: "vet.docOther",
};

async function Review({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, locale, t, fmt] = await Promise.all([params, getLocale(), getT(), getFormatter()]);
  await requireRole(["admin"], locale, localeHref(locale, adminVetPath(id)));
  const r = await providerForReview(id);
  if (!r) notFound();
  const p = r.p;
  const [editable, stats, missed, handoffs] = await Promise.all([
    getMyProvider(p.profileId),
    vetConsultStats(p.id),
    vetMissedChats(p.id),
    vetHandoffStats(p.id),
  ]);
  // Share of chats the vet answered in time (a report for the team, not shown to owners).
  const answeredShare = stats.consults > 0 ? stats.answered / stats.consults : null;
  const dash = "—";
  const missing = missingDocs(r.documents.map((d) => d.kind));
  const n = (v: number) => fmt.number(v);

  const facts = [
    { label: t("common.email"), value: r.email ?? dash },
    { label: t("common.phone"), value: r.phone ?? dash },
    { label: t("adminui.vet.publicPhone"), value: p.phonePublic ?? dash },
    { label: t("adminui.vet.bvc"), value: <span className="font-mono">{p.registrationNo ?? dash}</span> },
    { label: t("adminui.vet.nidName"), value: <span lang="bn">{p.nameNidBn ?? dash}</span> },
    { label: t("adminui.vet.degrees"), value: p.qualifications ?? dash },
    {
      label: t("adminui.vet.experience"),
      value: p.experienceYears == null ? dash : t("adminui.vet.years", { n: n(p.experienceYears) }),
    },
    { label: t("adminui.vet.clinic"), value: p.clinicName ?? dash },
    { label: t("adminui.vet.address"), value: p.address ?? dash },
    { label: t("common.area"), value: [r.area, r.district].filter(Boolean).join(", ") || dash },
    { label: t("adminui.vet.chatFee"), value: taka(fmt, p.consultFee) },
    {
      label: t("adminui.vet.completeness"),
      value: fmt.number(p.completeness / 100, { style: "percent" }),
    },
    { label: t("adminui.vet.submitted"), value: p.submittedAt ? fmt.dateTime(p.submittedAt) : dash },
  ];

  const reg = r.register.row;
  const regStatus = registerStatus(p, reg);
  const sideBySide = [
    {
      label: t("adminui.bvc.regNo"),
      mine: <span className="font-mono">{p.registrationNo ?? dash}</span>,
      list: <span className="font-mono">{reg?.regNo ?? dash}</span>,
    },
    {
      label: t("adminui.bvc.name"),
      mine: <span lang="bn">{p.nameNidBn ?? dash}</span>,
      list: <span lang="bn">{reg?.nameBn ?? dash}</span>,
    },
    // The profile has a district, the list a division: close enough to spot a mismatch.
    { label: t("adminui.bvc.where"), mine: r.district ?? dash, list: reg?.division ?? dash },
  ];

  const consultsHref = listHref(localeHref(locale, ROUTES.adminConsults), { q: p.displayName }) as Route;

  return (
    <div className="grid gap-6">
      <BackLink href={localeHref(locale, ROUTES.adminVets)}>{t("adminui.vets.title")}</BackLink>
      <PageHeader
        title={p.displayName}
        sub={p.title ?? undefined}
        icon={Stethoscope}
        eyebrow={
          <StatusBadge tone={providerTone(p.status)}>{t(`adminui.vetStatus.${p.status}`)}</StatusBadge>
        }
        actions={
          p.status === "verified" ? (
            <ButtonLink href={localeHref(locale, vetPath(p.slug))} variant="outline" size="sm">
              <ExternalLink aria-hidden="true" />
              {t("adminui.vet.publicProfile")}
            </ButtonLink>
          ) : null
        }
      />

      {p.rejectionReason && (p.status === "rejected" || p.status === "suspended") ? (
        <p className="flex gap-2.5 rounded-(--radius-xl) bg-destructive/8 px-4 py-3 text-sm text-pretty ring-1 ring-destructive/20">
          <MessageSquareWarning aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
          <span>
            <span className="font-semibold">{t("adminui.vet.lastReason")}</span> {p.rejectionReason}
          </span>
        </p>
      ) : null}

      {r.twins.length > 0 ? (
        <div
          role="alert"
          className="grid gap-2 rounded-(--radius-xl) bg-warning/15 px-4 py-3 text-sm ring-1 ring-warning/30"
        >
          <p className="flex gap-2.5 font-semibold text-pretty">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {t("adminui.vet.dupTitle", { no: p.registrationNo ?? "" })}
          </p>
          <ul className="grid gap-1 ps-6.5">
            {r.twins.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-2">
                <Link
                  href={localeHref(locale, adminVetPath(o.id))}
                  className="font-medium underline underline-offset-4"
                >
                  {o.name}
                </Link>
                <span className="font-mono text-xs text-muted-foreground">{o.registrationNo}</span>
                <StatusBadge tone={providerTone(o.status)}>{t(`adminui.vetStatus.${o.status}`)}</StatusBadge>
              </li>
            ))}
          </ul>
          <p className="ps-6.5 text-pretty text-foreground/80">{t("adminui.vet.dupBody")}</p>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start">
        <div className="grid min-w-0 content-start gap-6">
          <SectionCard title={t("adminui.vet.profile")} icon={IdCard}>
            <div className="grid gap-5 sm:grid-cols-[7rem_minmax(0,1fr)]">
              {r.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- storage URL, admin only
                <img
                  src={r.photoUrl}
                  alt={t("adminui.vet.photoOf", { name: p.displayName })}
                  className="aspect-square size-28 rounded-(--radius-xl) object-cover ring-1 ring-foreground/6"
                />
              ) : (
                <span className="grid aspect-square size-28 place-items-center rounded-(--radius-xl) bg-muted text-xs text-muted-foreground">
                  {t("adminui.vet.noPhoto")}
                </span>
              )}
              <FactList items={facts} />
            </div>
            {p.bio ? (
              <p className="mt-5 max-w-prose border-t pt-4 text-sm text-pretty whitespace-pre-wrap">
                {p.bio}
              </p>
            ) : null}
          </SectionCard>

          <SectionCard
            title={t("adminui.bvc.cardTitle")}
            description={t("adminui.bvc.cardSub")}
            icon={BookCheck}
          >
            <div className="grid gap-4">
              <div className="grid gap-1.5">
                <StatusBadge tone={registerTone(regStatus)} className="justify-self-start">
                  {t(`adminui.bvc.status.${regStatus}`)}
                </StatusBadge>
                <p className="text-sm text-pretty text-muted-foreground">
                  {t(`adminui.bvc.explain.${regStatus}`)}
                </p>
              </div>
              {reg ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[22rem] text-sm">
                    <thead>
                      <tr className="border-b text-start text-xs text-muted-foreground">
                        <th scope="col" className="py-2 pe-3 text-start font-medium">
                          <span className="sr-only">{t("adminui.bvc.name")}</span>
                        </th>
                        <th scope="col" className="py-2 pe-3 text-start font-medium">
                          {t("adminui.bvc.profileSide")}
                        </th>
                        <th scope="col" className="py-2 text-start font-medium">
                          {t("adminui.bvc.listSide")}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {sideBySide.map((row) => (
                        <tr key={row.label} className="border-b last:border-0">
                          <th scope="row" className="py-2 pe-3 text-start font-medium text-muted-foreground">
                            {row.label}
                          </th>
                          <td className="py-2 pe-3">{row.mine}</td>
                          <td className="py-2">{row.list}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              {reg ? (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    {t("adminui.bvc.source")}:{" "}
                    {reg.sourceUrl ? (
                      <a
                        href={reg.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-foreground underline underline-offset-4"
                      >
                        {reg.sourceTitle}
                      </a>
                    ) : (
                      <span className="font-medium text-foreground">
                        {reg.sourceManual || !reg.sourceTitle ? t("adminui.bvc.manual") : reg.sourceTitle}
                      </span>
                    )}
                    {reg.sourcePublished ? ` · ${fmt.date(new Date(reg.sourcePublished))}` : null}
                  </span>
                  {reg.page ? <span>· {t("adminui.bvc.page", { n: n(reg.page) })}</span> : null}
                </p>
              ) : null}
              {r.register.byName.length > 0 ? (
                <div className="grid gap-1.5 rounded-(--radius-lg) bg-muted/60 px-3 py-2.5 text-sm">
                  <p className="text-pretty">{t("adminui.bvc.byName")}</p>
                  <ul className="grid gap-1">
                    {r.register.byName.map((o) => (
                      <li key={o.regKey} className="flex flex-wrap gap-x-2">
                        <span className="font-mono">{o.regNo}</span>
                        <span lang="bn">{o.nameBn}</span>
                        {o.division ? <span className="text-muted-foreground">{o.division}</span> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <ButtonLink
                href={listHref(localeHref(locale, ROUTES.adminBvc), { q: p.registrationNo ?? "" }) as Route}
                variant="link"
                size="sm"
                className="justify-self-start px-0"
              >
                {t("adminui.bvc.title")}
              </ButtonLink>
            </div>
          </SectionCard>

          <SectionCard title={t("admin.documents")} description={t("adminui.vet.docsHint")} icon={FileText}>
            <ul className="mb-4 flex flex-wrap gap-2" aria-label={t("adminui.vet.requiredDocs")}>
              {REQUIRED_DOCS.map((k) => {
                const has = !missing.includes(k);
                return (
                  <li key={k}>
                    <StatusBadge tone={has ? "success" : "danger"}>
                      {t(has ? "adminui.vet.docHas" : "adminui.vet.docMissing", {
                        name: t(DOC_KIND[k] ?? "vet.docOther"),
                      })}
                    </StatusBadge>
                  </li>
                );
              })}
            </ul>
            {r.documents.length === 0 ? (
              <EmptyState
                icon={FileText}
                title={t("vet.docEmpty")}
                body={t("adminui.vet.noDocsBody")}
                className="py-8"
              />
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {r.documents.map((d) => (
                  <li key={d.id} className="grid">
                    <DocumentButton
                      documentId={d.id}
                      label={`${DOC_KIND[d.kind] ? t(DOC_KIND[d.kind] as MessageKey) : d.kind} · ${fmt.date(d.createdAt)}`}
                    />
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <section className="grid gap-3" aria-labelledby="vet-stats">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="vet-stats" className="font-heading text-lg font-semibold">
                {t("monitor.stats")}
              </h2>
              <ButtonLink href={consultsHref} variant="link" size="sm" className="px-0">
                {t("monitor.stats.all")}
              </ButtonLink>
            </div>
            <StatGrid className="xl:grid-cols-5">
              <StatCard label={t("monitor.stats.consults")} value={n(stats.consults)} />
              <StatCard
                label={t("monitor.stats.answered")}
                value={answeredShare === null ? dash : fmt.number(answeredShare, { style: "percent" })}
                tone={answeredShare !== null && answeredShare < 0.9 ? "warning" : "default"}
              />
              <StatCard
                label={t("monitor.stats.reply")}
                value={
                  stats.avgReplyMinutes === null
                    ? dash
                    : t("monitor.minutes", { n: n(stats.avgReplyMinutes) })
                }
              />
              <StatCard
                label={t("monitor.stats.late")}
                value={n(stats.lateReplies)}
                tone={stats.lateReplies > 0 ? "warning" : "default"}
              />
              <StatCard
                label={t("monitor.stats.noReply")}
                value={n(stats.noReplyRefunds)}
                tone={stats.noReplyRefunds > 0 ? "danger" : "default"}
              />
              <StatCard
                label={t("monitor.stats.vetMessages")}
                value={stats.avgVetMessages === null ? dash : n(stats.avgVetMessages)}
              />
              <StatCard label={t("monitor.stats.calls")} value={n(stats.callsTalked)} />
              <StatCard label={t("monitor.stats.callMinutes")} value={n(stats.callMinutes)} />
              <StatCard
                label={t("monitor.stats.video")}
                value={
                  stats.videoShare === null ? dash : fmt.number(stats.videoShare / 100, { style: "percent" })
                }
              />
              <StatCard
                label={t("monitor.stats.rating")}
                value={
                  stats.rating === null
                    ? dash
                    : t("monitor.stats.ratingValue", { r: n(stats.rating), n: n(stats.ratings) })
                }
              />
              <StatCard
                label={t("monitor.stats.reports")}
                value={n(stats.reports)}
                tone={stats.reports > 0 ? "danger" : "default"}
              />
              <StatCard
                label={t("monitor.handoffs")}
                value={n(handoffs.handedOff)}
                hint={handoffs.late > 0 ? t("monitor.handoffLate", { n: n(handoffs.late) }) : undefined}
              />
              <StatCard label={t("monitor.movedAway")} value={n(handoffs.movedAway)} />
            </StatGrid>
            <p className="mt-2 text-xs text-muted-foreground">
              {t("monitor.handoffHint", { n: business.consult.handoffGraceMinutes })}
            </p>
          </section>

          {missed.length > 0 ? (
            <SectionCard
              title={t("monitor.missed", { n: n(missed.length) })}
              description={t("monitor.missedHint")}
              icon={TriangleAlert}
            >
              <ul className="grid gap-2">
                {missed.map((m) => (
                  <li key={m.id}>
                    <Link
                      href={localeHref(locale, adminConsultPath(m.id))}
                      className="grid gap-0.5 rounded-(--radius-lg) bg-muted/50 px-3 py-2 text-sm transition-colors duration-(--motion-fast) hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      <span className="font-medium">
                        {m.openedAt
                          ? fmt.date(m.openedAt, { dateStyle: "medium", timeStyle: "short" })
                          : dash}
                        {" · "}
                        {m.ownerName ?? dash}
                      </span>
                      <span className="truncate text-muted-foreground">{m.summary}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </SectionCard>
          ) : null}

          <SectionCard title={t("admin.history")} icon={History}>
            {r.history.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("adminui.vet.noHistory")}</p>
            ) : (
              <ol className="grid gap-3 border-s ps-4">
                {r.history.map((h) => (
                  <li key={h.id} className="grid gap-1 text-sm">
                    <span className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone={auditTone(h.action)}>{auditActionName(t, h.action)}</StatusBadge>
                      <time
                        className="text-xs text-muted-foreground tabular-nums"
                        dateTime={h.createdAt.toISOString()}
                      >
                        {fmt.dateTime(h.createdAt)}
                      </time>
                    </span>
                    {h.meta && typeof h.meta.reason === "string" && h.meta.reason ? (
                      <span className="text-pretty text-muted-foreground">{h.meta.reason}</span>
                    ) : null}
                    {h.action === "provider.verify" ? (
                      <span className="text-pretty text-muted-foreground">
                        {checksOf(h.meta).length > 0
                          ? t("adminui.vet.checkedList", {
                              list: checksOf(h.meta)
                                .map((c) => t(`adminui.vet.checkShort.${c}`))
                                .join(", "),
                            })
                          : t("adminui.vet.checkedNone")}
                      </span>
                    ) : null}
                    {h.action === "provider.verify" && overridesOf(h.meta).length > 0 ? (
                      <span className="text-pretty text-warning-foreground dark:text-warning">
                        {t("adminui.vet.overrideDone", {
                          list: overridesOf(h.meta)
                            .map((o) => t(`adminui.vet.overrideShort.${o}`))
                            .join(", "),
                        })}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </SectionCard>
        </div>

        <aside className="grid content-start gap-4 lg:sticky lg:top-24">
          <SectionCard
            title={t("adminui.vet.decision")}
            description={t("adminui.vet.decisionSub")}
            icon={ShieldCheck}
          >
            <ReviewActions providerId={p.id} status={p.status} name={p.displayName} missingDocs={missing} />
          </SectionCard>
        </aside>
      </div>

      {editable ? (
        <SectionCard title={t("manage.editProfile")} icon={PencilLine}>
          <details className="group">
            <summary className="cursor-pointer text-sm font-semibold text-primary marker:text-muted-foreground">
              {t("adminui.vet.editOpen")}
            </summary>
            <p className="mt-3 mb-5 text-sm text-pretty text-muted-foreground">
              {t("manage.editProfileHint")}
            </p>
            <VetProfileForm initial={vetProfileValues(editable)} providerId={p.id} />
          </details>
        </SectionCard>
      ) : null}
    </div>
  );
}

export default async function AdminVetPage({ params }: PageProps<"/[locale]/admin/vets/[id]">) {
  const t = await getT();
  return (
    <SuspenseReveal fallback={<AdminDetailSkeleton label={t("loading.label")} />}>
      <Review params={params} />
    </SuspenseReveal>
  );
}
