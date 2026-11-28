import { ArrowLeft, CircleCheck, EyeOff, MapPin, Pencil, Stethoscope, Users } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StatusBadge, type BadgeTone } from "@/components/layout/app-ui";
import { ButtonLink } from "@/components/ui/button-link";
import { JsonLd } from "@/components/ui/json-ld";
import { Skeleton } from "@/components/ui/skeleton";
import { features } from "@/config";
import { localePath } from "@/config/locale";
import { adoptPath, editAdoptionPath, pageUrl, ROUTES } from "@/config/routes";
import { breedName, speciesName } from "@/content/places";
import {
  AdoptionRulesBanner,
  ContactReveal,
  daysLeft,
  isLive,
  OwnerPostActions,
  ReportAdoptionButton,
  SafetyChecklist,
  SpeciesIcon,
} from "@/features/adoption";
import { getAdoption, placeLabel, type AdoptionStatus } from "@/features/adoption/server";
import { getViewer } from "@/features/auth/server";
import { ageLabel, SEX_KEYS } from "@/features/pets";
import { ShareButton } from "@/features/share";
import type { MessageKey } from "@/i18n";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { dhakaDay } from "@/lib/dhaka";
import { localeHref } from "@/lib/locale-href";
import { pageAlternates } from "@/lib/metadata";
import { ogImages } from "@/lib/og";
import { breadcrumbLd } from "@/lib/structured-data";

const STATUS: Record<AdoptionStatus, { label: MessageKey; tone: BadgeTone }> = {
  available: { label: "adopt.status.available", tone: "success" },
  adopted: { label: "adopt.status.adopted", tone: "primary" },
  closed: { label: "adopt.status.closed", tone: "neutral" },
  hidden: { label: "adopt.status.hidden", tone: "danger" },
};

export async function generateMetadata({ params }: PageProps<"/[locale]/adopt/[id]">): Promise<Metadata> {
  const { id, locale } = await params;
  const post = await getAdoption(id);
  if (!post || !features.adoption) return { robots: { index: false } };
  const t = await getT();
  const place = await placeLabel(post.districtId, post.areaId, locale);
  const title = t("adopt.seo.post", {
    name: post.name,
    species: speciesName(post.speciesId, locale) ?? "",
    place,
  });
  const description = post.description.length > 160 ? `${post.description.slice(0, 157)}…` : post.description;
  return {
    title,
    description,
    alternates: pageAlternates(adoptPath(id), locale),
    // Only an open post is worth finding; an ended one drops out.
    robots: isLive(post, new Date()) ? undefined : { index: false },
    openGraph: {
      title,
      description,
      url: pageUrl(localePath(locale, adoptPath(id))),
      images: ogImages(post.photoUrls[0]),
    },
  };
}

async function Post({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [locale, t, fmt, viewer] = await Promise.all([getLocale(), getT(), getFormatter(), getViewer()]);
  const isAdmin = viewer?.role === "admin";
  const post = await getAdoption(id, isAdmin);
  if (!post) notFound();
  const now = new Date();
  const live = isLive(post, now);
  const mine = viewer?.id === post.ownerId;
  const place = await placeLabel(post.districtId, post.areaId, locale);
  const status = STATUS[live || post.status !== "available" ? post.status : "closed"];
  const age = ageLabel(t, fmt, post.birthDate, dhakaDay(now));
  const left = daysLeft(post.expiresAt, now);
  const facts: { label: string; value: string | null }[] = [
    { label: t("common.species"), value: speciesName(post.speciesId, locale) },
    { label: t("pets.breed"), value: breedName(post.breedId, locale) },
    { label: t("pets.sex"), value: t(SEX_KEYS[post.sex]) },
    { label: t("ownerui.pet.age"), value: age },
    { label: t("adopt.vaccinated"), value: t(post.vaccinated ? "common.yes" : "common.no") },
    { label: t("adopt.neutered"), value: t(post.neutered ? "common.yes" : "common.no") },
  ];
  const here = localeHref(locale, adoptPath(post.id));
  const loginHref = `${localeHref(locale, ROUTES.login)}/?next=${encodeURIComponent(`${here}/`)}` as Route;
  const [cover, ...more] = post.photoUrls;

  return (
    <article>
      <JsonLd
        data={breadcrumbLd(locale, [
          { name: t("nav.home"), route: ROUTES.home },
          { name: t("adopt.title"), route: ROUTES.adopt },
          { name: post.name, route: adoptPath(post.id) },
        ])}
      />
      <header data-no-reveal className="surface-soft dots">
        <div className="container-page grid gap-4 pt-6 pb-8 md:pt-8 md:pb-10">
          <nav>
            <Link
              href={localeHref(locale, ROUTES.adopt)}
              className="inline-flex items-center gap-1.5 rounded-full bg-card/80 px-3 py-1.5 text-sm font-medium text-muted-foreground shadow-(--shadow-control) transition-colors hover:text-foreground"
            >
              <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
              {t("adopt.back")}
            </Link>
          </nav>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-6 items-center rounded-full bg-success px-2.5 text-xs font-bold text-success-foreground">
              {t("adopt.free")}
            </span>
            <StatusBadge tone={status.tone}>{t(status.label)}</StatusBadge>
            {live ? (
              <StatusBadge>
                {left > 0 ? t("adopt.daysLeft", { n: fmt.number(left) }) : t("adopt.lastDay")}
              </StatusBadge>
            ) : null}
          </div>
          <h1 className="font-heading text-3xl leading-tight font-bold tracking-tight text-balance md:text-5xl">
            {post.name}
          </h1>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <MapPin aria-hidden="true" className="size-4" />
                {place}
              </span>
              <time dateTime={post.createdAt.toISOString()}>
                {t("adopt.posted", { date: fmt.date(post.createdAt) })}
              </time>
              {post.interestCount > 0 ? (
                <span className="inline-flex items-center gap-1">
                  <Users aria-hidden="true" className="size-4" />
                  {t("adopt.interests", { n: fmt.number(post.interestCount) })}
                </span>
              ) : null}
            </p>
            {live ? <ShareButton title={post.name} text={t("adopt.share", { name: post.name })} /> : null}
          </div>
        </div>
      </header>

      <div className="container-page grid grid-cols-1 gap-8 py-8 md:py-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="grid min-w-0 gap-6">
          {post.status === "hidden" ? (
            <p className="flex items-center gap-2 rounded-(--radius-xl) bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
              <EyeOff aria-hidden="true" className="size-4 shrink-0" />
              {t("adopt.hiddenBody")}
            </p>
          ) : null}

          {/* Photos: the cover, then the others beside it */}
          {cover ? (
            <div className="grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              {/* eslint-disable-next-line @next/next/no-img-element -- user photo from storage */}
              <img
                src={cover}
                alt={t("adopt.photoOf", { n: fmt.number(1), name: post.name })}
                fetchPriority="high"
                className="aspect-[4/3] w-full rounded-(--radius-2xl) bg-muted object-cover ring-1 ring-foreground/8"
              />
              {more.length > 0 ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-1">
                  {more.map((url, i) => (
                    // eslint-disable-next-line @next/next/no-img-element -- user photo from storage
                    <img
                      key={url}
                      src={url}
                      alt={t("adopt.photoOf", { n: fmt.number(i + 2), name: post.name })}
                      loading="lazy"
                      className="aspect-[4/3] w-full rounded-(--radius-xl) bg-muted object-cover ring-1 ring-foreground/8"
                    />
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="grid aspect-[16/7] place-items-center rounded-(--radius-2xl) bg-muted text-muted-foreground">
              <SpeciesIcon speciesId={post.speciesId} className="size-12" />
            </div>
          )}

          <section aria-labelledby="facts" className="grid gap-3">
            <h2 id="facts" className="sr-only">
              {t("adopt.facts")}
            </h2>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {facts.map((f) => (
                <div key={f.label} className="grid gap-0.5 rounded-(--radius-lg) bg-muted/60 px-3 py-2.5">
                  <dt className="text-xs text-muted-foreground">{f.label}</dt>
                  <dd className="truncate font-semibold">{f.value ?? "—"}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section
            aria-labelledby="about"
            className="grid gap-3 rounded-(--radius-2xl) bg-card p-5 shadow-(--shadow-card) ring-1 ring-foreground/6 sm:p-6"
          >
            <h2 id="about" className="font-heading text-xl font-semibold">
              {t("adopt.about", { name: post.name })}
            </h2>
            <p className="leading-relaxed text-pretty whitespace-pre-wrap">{post.description}</p>
            {viewer && !mine && post.status !== "hidden" ? (
              <div className="justify-self-end">
                <ReportAdoptionButton postId={post.id} />
              </div>
            ) : null}
          </section>

          <AdoptionRulesBanner t={t} locale={locale} />
        </div>

        <aside className="grid gap-4 lg:sticky lg:top-24">
          <section
            aria-labelledby="contact"
            className="grid gap-3 rounded-(--radius-2xl) bg-card p-5 shadow-(--shadow-card) ring-1 ring-foreground/6"
          >
            {live ? (
              <>
                <h2 id="contact" className="font-heading text-lg font-semibold">
                  {t("adopt.contact.title", { name: post.name })}
                </h2>
                {mine ? (
                  <p className="text-sm text-pretty text-muted-foreground">{t("adopt.contact.mine")}</p>
                ) : (
                  <>
                    <p className="text-sm text-pretty text-muted-foreground">{t("adopt.contact.sub")}</p>
                    <ContactReveal
                      postId={post.id}
                      name={post.name}
                      signedIn={Boolean(viewer)}
                      loginHref={loginHref}
                    />
                  </>
                )}
              </>
            ) : (
              <>
                <h2 id="contact" className="flex items-center gap-2 font-heading text-lg font-semibold">
                  {post.status === "adopted" ? (
                    <CircleCheck aria-hidden="true" className="size-5 text-success" />
                  ) : null}
                  {t(status.label)}
                </h2>
                <p className="text-sm text-pretty text-muted-foreground">
                  {post.status === "adopted"
                    ? t("adopt.adoptedBody", { name: post.name })
                    : t("adopt.closedBody")}
                </p>
                <ButtonLink href={localeHref(locale, ROUTES.adopt)} variant="outline" className="w-full">
                  {t("adopt.back")}
                </ButtonLink>
              </>
            )}
            {mine ? (
              <div className="grid gap-3 border-t pt-3">
                <OwnerPostActions postId={post.id} name={post.name} status={post.status} live={live} />
                <div className="flex flex-wrap gap-2">
                  {post.status !== "hidden" && post.status !== "adopted" ? (
                    <ButtonLink
                      href={localeHref(locale, editAdoptionPath(post.id))}
                      variant="outline"
                      size="sm"
                    >
                      <Pencil aria-hidden="true" />
                      {t("common.edit")}
                    </ButtonLink>
                  ) : null}
                  <ButtonLink href={localeHref(locale, ROUTES.myAdoptions)} variant="ghost" size="sm">
                    {t("adopt.contact.manage")}
                  </ButtonLink>
                </div>
              </div>
            ) : null}
          </section>

          <SafetyChecklist who={mine ? "owner" : "adopter"} t={t} locale={locale} />

          {post.status === "adopted" || !mine ? (
            <section className="grid gap-2 rounded-(--radius-2xl) bg-primary/6 p-5 ring-1 ring-primary/15">
              <h2 className="flex items-center gap-2 font-heading text-base font-semibold">
                <Stethoscope aria-hidden="true" className="size-4.5 text-primary" />
                {t("adopt.mine.checkupTitle")}
              </h2>
              <p className="text-sm text-pretty text-muted-foreground">{t("adopt.safe.a3")}</p>
              <ButtonLink
                href={localeHref(locale, ROUTES.vets)}
                variant="outline"
                size="sm"
                className="justify-self-start"
              >
                {t("adopt.mine.findVet")}
              </ButtonLink>
            </section>
          ) : null}
        </aside>
      </div>
    </article>
  );
}

function PostSkeleton() {
  return (
    <div role="status">
      <div className="surface-soft">
        <div className="container-page grid gap-4 pt-6 pb-8 md:pt-8 md:pb-10">
          <Skeleton className="h-8 w-32 rounded-full" />
          <Skeleton className="h-6 w-48 rounded-full" />
          <Skeleton className="h-[1lh] w-56 font-heading text-3xl leading-tight md:text-5xl" />
          <Skeleton className="h-[1lh] w-64 text-sm" />
        </div>
      </div>
      <div className="container-page grid gap-8 py-8 md:py-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-6">
          <Skeleton className="aspect-[4/3] rounded-(--radius-2xl) sm:aspect-[16/8]" />
          <Skeleton className="h-32 rounded-(--radius-2xl)" />
        </div>
        <Skeleton className="h-64 rounded-(--radius-2xl)" />
      </div>
    </div>
  );
}

export default function AdoptionPostPage({ params }: PageProps<"/[locale]/adopt/[id]">) {
  if (!features.adoption) notFound();
  return (
    <Suspense fallback={<PostSkeleton />}>
      <Post params={params} />
    </Suspense>
  );
}
