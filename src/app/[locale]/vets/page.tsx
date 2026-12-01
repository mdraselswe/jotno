import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  MessageCircle,
  SearchX,
  SlidersHorizontal,
  X,
  Zap,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/layout/app-ui";
import { IconTile } from "@/components/layout/grouped-list";
import { bandTone, SectionBand } from "@/components/layout/section-band";
import { FaqList } from "@/components/marketing/faq-list";
import { PageTransition } from "@/components/motion/page-transition";
import { ButtonLink } from "@/components/ui/button-link";
import { JsonLd } from "@/components/ui/json-ld";
import { Skeleton } from "@/components/ui/skeleton";
import { business } from "@/config";
import { ROUTES } from "@/config/routes";
import { DISTRICTS, SPECIES } from "@/content/geo";
import { AREAS } from "@/content/geo-areas";
import { vetsFaq } from "@/content/vets-faq";
import {
  VetCard,
  VetCardSkeleton,
  VetFilterPanel,
  VetFilterSheet,
  VetResultsList,
  VetSearchBar,
  VetSortSelect,
  VETS_PAGE_SIZE,
} from "@/features/providers";
import {
  DistrictLinks,
  parseVetQuery,
  SpeciesLinks,
  searchProviders,
  vetSearchOf,
} from "@/features/providers/server";
import { format, pickLocale, plural, type Translate } from "@/i18n";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { parseNear, parseRadius, widerRadius } from "@/lib/geo";
import { localeHref } from "@/lib/locale-href";
import { pageMetadata, pageNumber } from "@/lib/metadata";
import { taka } from "@/lib/money";
import { splitAccent } from "@/lib/rich-text";
import { faqLd } from "@/lib/structured-data";
import { cn } from "@/lib/utils";

export async function generateMetadata({ searchParams }: PageProps<"/[locale]/vets">) {
  const t = await getT();
  const { page } = await searchParams;
  return pageMetadata(
    t("pubui.seo.vetsTitle"),
    t("pubui.seo.vetsDesc"),
    ROUTES.vets,
    await getLocale(),
    pageNumber(page),
  );
}

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;
const int = (v: string | null) => (v && /^\d+$/.test(v) ? Number(v) : null);

/** The search params as one flat map (first value of each), without empty ones. */
function flat(sp: Search): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(sp)) {
    const value = one(v);
    if (value) out[k] = value;
  }
  return out;
}

interface Chip {
  key: string;
  label: string;
  href: Route;
}

/** One removable chip per active filter (each link drops that filter and the page). */
function activeChips(
  params: Record<string, string>,
  base: string,
  locale: string,
  t: Translate,
  km: (n: number) => string,
): Chip[] {
  const without = (...keys: string[]) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (k !== "page" && !keys.includes(k)) next.set(k, v);
    const qs = next.toString();
    return (qs ? `${base}?${qs}` : base) as Route;
  };
  const name = (x: { en: string; bn: string }) => (locale === "bn" ? x.bn : x.en);
  const chips: Chip[] = [];
  if (params.q)
    chips.push({ key: "q", label: t("pubui.vets.searchChip", { q: params.q }), href: without("q") });
  if (params.now === "1") chips.push({ key: "now", label: t("vets.onlyOnline"), href: without("now") });
  const sp = SPECIES.find((s) => s.slug === params.species);
  if (sp) chips.push({ key: "species", label: name(sp), href: without("species") });
  if (parseNear(params.near)) {
    chips.push({
      key: "near",
      label: t("pubui.vets.nearChip", { km: km(parseRadius(params.r)) }),
      href: without("near", "r"),
    });
  } else {
    const district = DISTRICTS.find((d) => d.id === int(params.district ?? null));
    const area = district
      ? AREAS.find((a) => a.id === int(params.area ?? null) && a.d === district.id)
      : null;
    if (district) chips.push({ key: "district", label: name(district), href: without("district", "area") });
    if (area) chips.push({ key: "area", label: name(area), href: without("area") });
  }
  return chips;
}

async function Results({ searchParams }: { searchParams: Promise<Search> }) {
  const params = flat(await searchParams);
  const locale = await getLocale();
  const t = await getT();
  const fmt = await getFormatter();
  const base = `${localeHref(locale, ROUTES.vets)}/`;
  const query = parseVetQuery(params);
  const { near, radiusKm } = query;
  // A shared `?page=3` link opens the first three pages; "load more" then fetches one page at a time.
  const { featured, results, total, areaTotal } = await searchProviders({
    ...vetSearchOf(query),
    offset: 0,
    limit: query.page * VETS_PAGE_SIZE,
  });
  // Sponsored cards are matches too, so the count includes them.
  const shownTotal = total + featured.length;
  const km = (n: number) => t("vets.km", { n: fmt.number(n) });
  const chips = activeChips(params, base, locale, t, km);
  const name = (x: { en: string; bn: string }) => (locale === "bn" ? x.bn : x.en);
  const district = query.districtId ? DISTRICTS.find((d) => d.id === query.districtId) : undefined;
  const area = query.areaId ? AREAS.find((a) => a.id === query.areaId) : undefined;
  const filters = new URLSearchParams(params);
  filters.delete("page");
  const filterQs = filters.toString();

  const toolbar = (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-heading text-lg font-semibold" aria-live="polite">
          {t(plural(locale, shownTotal, "vets.resultsOne", "vets.results"), { n: fmt.number(shownTotal) })}
        </p>
        <div className="flex items-center gap-2">
          <VetSortSelect />
          <div className="lg:hidden">
            <VetFilterSheet />
          </div>
        </div>
      </div>
      {chips.length > 0 ? (
        <ul className="flex flex-wrap items-center gap-2">
          {chips.map((c) => (
            <li key={c.key}>
              <Link
                href={c.href}
                scroll={false}
                aria-label={t("pubui.vets.removeFilter", { name: c.label })}
                className="inline-flex h-8 max-w-[16rem] items-center gap-1.5 rounded-full bg-soft-blue ps-3 pe-2 text-sm font-medium text-primary transition-colors duration-(--motion-fast) hover:bg-primary/15 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <span className="truncate">{c.label}</span>
                <X aria-hidden="true" className="size-3.5 shrink-0" />
              </Link>
            </li>
          ))}
          {chips.length > 1 ? (
            <li>
              <Link
                href={base as Route}
                scroll={false}
                className="inline-flex h-8 items-center px-2 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                {t("pubui.vets.clearAll")}
              </Link>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );

  if (featured.length === 0 && results.length === 0) {
    const wider = near ? widerRadius(radiusKm) : null;
    const widen = new URLSearchParams(params);
    widen.delete("page");
    if (wider) widen.set("r", String(wider));
    return (
      <div className="grid min-w-0 grid-cols-1 gap-5">
        {toolbar}
        <EmptyState
          icon={SearchX}
          title={t("pubui.vets.emptyTitle")}
          body={near ? t("vets.noneNear", { km: fmt.number(radiusKm) }) : t("vets.noResults")}
          action={
            <>
              {wider ? (
                <ButtonLink href={`${base}?${widen.toString()}` as Route} scroll={false} variant="brand">
                  {t("vets.widen", { km: fmt.number(wider) })}
                </ButtonLink>
              ) : chips.length > 0 ? (
                <ButtonLink href={base as Route} scroll={false} variant="brand">
                  {t("pubui.vets.clearAll")}
                </ButtonLink>
              ) : null}
              <ButtonLink href={localeHref(locale, ROUTES.ask)} variant="soft">
                {t("account.quickAsk")}
              </ButtonLink>
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="grid min-w-0 grid-cols-1 gap-6">
      {toolbar}
      {featured.length > 0 ? (
        <section className="grid gap-3" aria-labelledby="vets-featured">
          <h2 id="vets-featured" className="sr-only">
            {t("pubui.vets.featuredTitle")}
          </h2>
          <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {featured.map((v) => (
              <li key={v.id}>
                <VetCard vet={v} locale={locale} t={t} fmt={fmt} />
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">{t("vets.sponsoredNote")}</p>
        </section>
      ) : null}
      {total === 0 ? (
        // Only sponsored vets match: say so instead of an empty "showing 0 of 0" list.
        <p className="rounded-(--radius-xl) bg-secondary px-4 py-3 text-sm text-pretty text-muted-foreground">
          {t("pubui.vets.onlySponsored")}
        </p>
      ) : (
        // Keyed by the filters: a new search starts a fresh list (and drops loaded pages).
        <VetResultsList
          key={filterQs}
          initial={results}
          total={total}
          areaId={area ? area.id : null}
          areaTotal={areaTotal}
          areaName={area ? name(area) : null}
          districtName={district ? name(district) : null}
          query={filterQs}
        />
      )}
    </div>
  );
}

function ResultsSkeleton() {
  return (
    <div className="grid gap-6">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-[1lh] w-28 font-heading text-lg" />
        <Skeleton className="h-(--control-h) w-28 rounded-(--control-radius) lg:hidden" />
      </div>
      <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i}>
            <VetCardSkeleton />
          </li>
        ))}
      </ul>
    </div>
  );
}

function FilterPanelSkeleton() {
  return (
    <div className="grid gap-6">
      <Skeleton className="h-12 rounded-(--radius-lg)" />
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-9 w-16 rounded-full" />
        ))}
      </div>
      <Skeleton className="h-(--control-h) w-32 rounded-(--control-radius)" />
      <Skeleton className="h-(--control-h) rounded-(--control-radius)" />
    </div>
  );
}

/** Common questions about finding a vet, with FAQPage data (content/vets-faq.ts). */
async function VetsQuestions() {
  const locale = await getLocale();
  const fmt = await getFormatter();
  const faq = pickLocale(vetsFaq, locale);
  const vars = {
    chat: taka(fmt, business.consult.minFee),
    hours: fmt.number(business.consult.openHours),
    reply: fmt.number(business.consult.replyWindowMinutes),
    booking: taka(fmt, business.appointment.bookingFee),
    days: fmt.number(business.appointment.daysAhead),
  };
  const items = faq.items.map((item) => ({ q: item.q, a: format(item.a, vars) }));
  return (
    <section className="grid max-w-3xl gap-4" aria-labelledby="vets-faq">
      <JsonLd data={faqLd(items)} />
      <h2 id="vets-faq" className="font-heading text-2xl font-bold tracking-tight md:text-3xl">
        {faq.title}
      </h2>
      <FaqList items={items} />
    </section>
  );
}

export default async function VetsPage({ searchParams }: PageProps<"/[locale]/vets">) {
  const t = await getT();
  const fmt = await getFormatter();
  const locale = await getLocale();
  const title = splitAccent(t("pubui.vets.heroTitle"));
  const trust = [
    { icon: BadgeCheck, text: t("pubui.vets.trustChecked") },
    { icon: MessageCircle, text: t("pubui.vets.trustChat", { fee: taka(fmt, business.consult.minFee) }) },
    { icon: CalendarDays, text: t("pubui.vets.trustBook") },
  ];
  return (
    <PageTransition>
      {/* The page's header band (ADR 0017): blue, as the vets section on the landing page. */}
      <section data-no-reveal className={cn("relative", bandTone("blue"))}>
        {/* Full page width so the hero lines up with the results below; each line stays readable. */}
        <div className="container-page grid gap-5 py-10 *:max-w-4xl md:py-16">
          <p className="inline-flex items-center gap-2 justify-self-start rounded-full bg-card px-3 py-1.5 text-sm font-semibold text-primary shadow-(--shadow-control)">
            <BadgeCheck aria-hidden="true" className="size-4" />
            {t("pubui.vets.eyebrow")}
          </p>
          <h1 className="title-display text-[2.25rem] sm:text-5xl md:text-6xl">
            {title.map((part, i) =>
              part.accent ? (
                <span key={i} className="text-primary">
                  {part.text}
                </span>
              ) : (
                <span key={i} className="font-semibold">
                  {part.text}
                </span>
              ),
            )}
          </h1>
          <p className="max-w-2xl text-lg text-pretty text-muted-foreground">{t("vets.sub")}</p>
          <Suspense
            fallback={
              <div className="flex flex-col gap-2 sm:flex-row">
                <Skeleton className="h-(--control-h-lg) flex-1 rounded-(--control-radius)" />
                <Skeleton className="h-(--control-h-lg) rounded-(--control-radius) sm:w-36" />
              </div>
            }
          >
            <VetSearchBar />
          </Suspense>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium">
            {trust.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-1.5">
                <Icon aria-hidden="true" className="size-4 text-primary" />
                {text}
              </li>
            ))}
          </ul>
          {business.quick.enabled ? (
            // The prototype's quick card: a vet on duty for a small fixed fee, one tap from the list.
            <Link
              href={localeHref(locale, ROUTES.quick)}
              className="group flex press items-center gap-3.5 rounded-(--radius-2xl) bg-card p-3.5 shadow-(--shadow-card) transition-shadow duration-(--motion-base) hover:shadow-(--shadow-card-hover) sm:max-w-xl"
            >
              <IconTile icon={Zap} tone="amber" size="lg" />
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="font-bold">
                  {t("quick.ctaTitle", { fee: taka(fmt, business.quick.fee) })}
                </span>
                <span className="text-[0.8125rem] text-pretty text-muted-foreground">
                  {t("quick.ctaSub", { n: business.quick.answerMinutes })}
                </span>
              </span>
              <ArrowRight
                aria-hidden="true"
                className="size-5 shrink-0 text-primary transition-transform duration-(--motion-fast) ease-snap group-hover:translate-x-0.5 rtl:rotate-180"
              />
            </Link>
          ) : null}
        </div>
      </section>

      <div className="container-page grid grid-cols-1 gap-8 py-8 md:py-10 lg:grid-cols-[17.5rem_minmax(0,1fr)]">
        <aside className="max-lg:hidden lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain">
          <div className="rounded-(--radius-3xl) bg-card p-5 shadow-(--shadow-card)">
            <p className="mb-5 flex items-center gap-2.5 font-heading text-lg font-bold">
              <IconTile icon={SlidersHorizontal} size="sm" />
              {t("vets.filters")}
            </p>
            <Suspense fallback={<FilterPanelSkeleton />}>
              <VetFilterPanel />
            </Suspense>
          </div>
        </aside>
        <Suspense fallback={<ResultsSkeleton />}>
          <Results searchParams={searchParams} />
        </Suspense>
      </div>
      <Suspense fallback={null}>
        <SectionBand size="md" hideEmpty className="grid gap-10">
          <SpeciesLinks title={t("pubui.species.browse")} />
          <DistrictLinks title={t("pubui.district.browse")} />
        </SectionBand>
      </Suspense>
      <SectionBand tone="canvas" size="md">
        <VetsQuestions />
      </SectionBand>
    </PageTransition>
  );
}
