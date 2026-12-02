import { HeartHandshake, PawPrint, Plus, SearchX } from "lucide-react";
import type { Route } from "next";
import Form from "next/form";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState, FilterPills } from "@/components/layout/app-ui";
import { bandTone } from "@/components/layout/section-band";
import { PageTransition } from "@/components/motion/page-transition";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { SearchSelect } from "@/components/forms/search-select";
import { Skeleton } from "@/components/ui/skeleton";
import { features } from "@/config";
import { ROUTES } from "@/config/routes";
import { DISTRICTS } from "@/content/geo";
import {
  ADOPTION_SPECIES,
  AdoptionCard,
  AdoptionGridSkeleton,
  AdoptionRulesBanner,
} from "@/features/adoption";
import { listAdoptions, PAGE_SIZE, placeLabel } from "@/features/adoption/server";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";
import { cn } from "@/lib/utils";
import { pageMetadata, pageNumber } from "@/lib/metadata";

export async function generateMetadata({ searchParams }: PageProps<"/[locale]/adopt">) {
  const t = await getT();
  const { page } = await searchParams;
  return pageMetadata(
    t("adopt.seo.title"),
    t("adopt.seo.desc"),
    ROUTES.adopt,
    await getLocale(),
    pageNumber(page),
  );
}

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;

async function Results({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const [locale, t, fmt] = await Promise.all([getLocale(), getT(), getFormatter()]);
  const species = ADOPTION_SPECIES.find((s) => s.slug === one(sp.species)) ?? null;
  const district = DISTRICTS.find((d) => String(d.id) === one(sp.district)) ?? null;
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const { items, total } = await listAdoptions({
    speciesId: species?.id ?? null,
    districtId: district?.id ?? null,
    page,
  });
  const places = await Promise.all(items.map((i) => placeLabel(i.districtId, i.areaId, locale)));
  const base = `${localeHref(locale, ROUTES.adopt)}/`;
  const hrefWith = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams();
    if (species) next.set("species", species.slug);
    if (district) next.set("district", String(district.id));
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const qs = next.toString();
    return (qs ? `${base}?${qs}` : base) as Route;
  };
  const name = (x: { en: string; bn: string }) => (locale === "bn" ? x.bn : x.en);

  return (
    <div className="grid min-w-0 grid-cols-1 gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <FilterPills
          label={t("common.species")}
          items={[
            { href: hrefWith({ species: null }), label: t("common.all"), active: !species },
            ...ADOPTION_SPECIES.map((s) => ({
              href: hrefWith({ species: s.slug }),
              label: name(s),
              active: species?.id === s.id,
            })),
          ]}
        />
        <Form
          action={base as Route}
          scroll={false}
          className="flex items-center gap-2"
          aria-label={t("common.district")}
        >
          {species ? <input type="hidden" name="species" value={species.slug} /> : null}
          <label htmlFor="adopt-district" className="sr-only">
            {t("common.district")}
          </label>
          <SearchSelect
            key={district?.id ?? "all"}
            id="adopt-district"
            name="district"
            defaultValue={district ? String(district.id) : null}
            options={DISTRICTS.map((d) => ({
              value: String(d.id),
              label: name(d),
              keywords: locale === "bn" ? d.en : d.bn,
            }))}
            placeholder={t("adopt.allDistricts")}
            clearable
            className="min-w-48"
          />
          <Button type="submit" variant="outline" size="sm">
            {t("adopt.filter")}
          </Button>
        </Form>
      </div>
      <h2 className="font-heading text-lg font-semibold" aria-live="polite">
        {t("adopt.results", { n: fmt.number(total) })}
      </h2>
      {items.length === 0 ? (
        <EmptyState
          icon={species || district ? SearchX : PawPrint}
          title={t("adopt.emptyTitle")}
          body={t("adopt.emptyBody")}
          action={
            <ButtonLink href={localeHref(locale, ROUTES.newAdoption)} variant="brand">
              <Plus aria-hidden="true" />
              {t("adopt.post")}
            </ButtonLink>
          }
        />
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item, i) => (
            <li key={item.id}>
              <AdoptionCard item={item} place={places[i] ?? ""} locale={locale} t={t} fmt={fmt} />
            </li>
          ))}
        </ul>
      )}
      {items.length < total && page * PAGE_SIZE < total ? (
        <div className="flex justify-center pt-2">
          <ButtonLink href={hrefWith({ page: String(page + 1) })} variant="outline" size="lg" scroll={false}>
            {t("common.loadMore")}
          </ButtonLink>
        </div>
      ) : null}
    </div>
  );
}

function ResultsSkeleton() {
  return (
    <div role="status" className="grid gap-5">
      <div className="flex gap-1.5">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-9 w-16 shrink-0 rounded-full" />
        ))}
        <Skeleton className="h-9 w-48 rounded-(--control-radius)" />
      </div>
      <Skeleton className="h-[1lh] w-48 font-heading text-lg" />
      <AdoptionGridSkeleton />
    </div>
  );
}

export default async function AdoptPage({ searchParams }: PageProps<"/[locale]/adopt">) {
  if (!features.adoption) notFound();
  const [t, locale, fmt] = await Promise.all([getT(), getLocale(), getFormatter()]);
  const post = localeHref(locale, ROUTES.newAdoption);
  return (
    <PageTransition>
      {/* The page's header band (ADR 0017): green, as adoption on the landing page. */}
      <section data-no-reveal className={cn("relative", bandTone("green"))}>
        <div className="container-page grid gap-5 py-10 md:py-16">
          <p className="inline-flex items-center gap-2 justify-self-start rounded-full bg-card px-3 py-1.5 text-sm font-semibold text-primary shadow-(--shadow-control)">
            <HeartHandshake aria-hidden="true" className="size-4" />
            {t("adopt.eyebrow")}
          </p>
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
            <div className="grid max-w-2xl gap-3">
              <h1 className="title-display text-[2.15rem] sm:text-5xl md:text-6xl">{t("adopt.title")}</h1>
              <p className="text-lg text-pretty text-muted-foreground">{t("adopt.sub")}</p>
            </div>
            <ButtonLink href={post} variant="brand" size="lg" className="max-sm:w-full">
              <Plus aria-hidden="true" />
              {t("adopt.post")}
            </ButtonLink>
          </div>
          <AdoptionRulesBanner t={t} locale={locale} />
        </div>
      </section>

      <div className="container-page grid grid-cols-1 gap-8 py-8 md:py-10 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
        <Suspense fallback={<ResultsSkeleton />}>
          <Results searchParams={searchParams} />
        </Suspense>
        <aside className="grid gap-4 lg:sticky lg:top-24">
          <section className="grid gap-4 rounded-(--radius-2xl) bg-card p-5 shadow-(--shadow-card)">
            <h2 className="font-heading text-base font-semibold">{t("adopt.howTitle")}</h2>
            <ol className="grid gap-3">
              {(["adopt.how1", "adopt.how2", "adopt.how3"] as const).map((key, i) => (
                <li key={key} className="flex gap-3 text-sm text-pretty">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent font-heading text-sm font-bold text-accent-foreground tabular-nums">
                    {fmt.number(i + 1)}
                  </span>
                  <span className="pt-0.5">{t(key)}</span>
                </li>
              ))}
            </ol>
            <ButtonLink href={post} variant="soft" className="w-full">
              <Plus aria-hidden="true" />
              {t("adopt.post")}
            </ButtonLink>
            <ButtonLink href={localeHref(locale, ROUTES.adoptionRules)} variant="ghost" className="w-full">
              {t("adopt.rulesLink")}
            </ButtonLink>
          </section>
        </aside>
      </div>
    </PageTransition>
  );
}
