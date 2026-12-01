import {
  ArrowLeft,
  CalendarDays,
  Clock,
  GraduationCap,
  Home,
  MapPin,
  MessageCircle,
  MessagesSquare,
  Repeat,
  ShieldCheck,
  Siren,
  Star,
  Stethoscope,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { Suspense, type CSSProperties } from "react";
import { EmptyState, SectionCard, StatusBadge } from "@/components/layout/app-ui";
import { IconTile } from "@/components/layout/grouped-list";
import { bandTone } from "@/components/layout/section-band";
import { ButtonLink } from "@/components/ui/button-link";
import { JsonLd } from "@/components/ui/json-ld";
import { Skeleton } from "@/components/ui/skeleton";
import { business, site } from "@/config";
import { localePath } from "@/config/locale";
import { bookPath, consultStartPath, pageUrl, ROUTES, vetPath } from "@/config/routes";
import type { OpeningHours as Hours } from "@/features/appointments";
import { getHours } from "@/features/appointments/server";
import { offerFor } from "@/features/consults";
import { speciesNames, VetContactButtons, VetOfflineNotice, VetPhoto, vetPlace } from "@/features/providers";
import { getProviderBySlug, recordStat, type ProviderPublic } from "@/features/providers/server";
import { ShareButton } from "@/features/share";
import type { Formatter, Translate } from "@/i18n";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { dhakaDay, dhakaWeekday } from "@/lib/dhaka";
import { localeHref } from "@/lib/locale-href";
import { pageAlternates } from "@/lib/metadata";
import {
  breadcrumbLd,
  openingHoursLd,
  ORGANIZATION_ID,
  priceRangeLd,
  registrationLd,
  reviewsLd,
} from "@/lib/structured-data";
import { ogImages } from "@/lib/og";
import { taka } from "@/lib/money";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/[locale]/vet/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getLocale();
  const vet = await getProviderBySlug(slug);
  if (!vet) return { title: "Vet", robots: { index: false } };
  const place = vetPlace(vet, locale);
  const description = [vet.title, place, vet.bio?.slice(0, 120)].filter(Boolean).join(" · ");
  const url = pageUrl(localePath(locale, vetPath(slug)));
  // "Dr. Rahim, Veterinarian, Mirpur, Dhaka": what people search for.
  const t = await getT();
  const title = [vet.displayName, vet.title ?? t("pubui.vet.jobTitle"), place].filter(Boolean).join(", ");
  return {
    title,
    description,
    alternates: pageAlternates(vetPath(slug), locale),
    openGraph: {
      title: vet.displayName,
      description,
      url,
      type: "profile",
      images: ogImages(vet.photoUrl),
    },
    robots: vet.isDemo ? { index: false } : undefined,
  };
}

const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5]; // Saturday first, as Bangladesh weeks go
const SERVICE_TONES = ["blue", "orange", "green", "red"] as const;
const DAY_KEYS = [
  "appt.sun",
  "appt.mon",
  "appt.tue",
  "appt.wed",
  "appt.thu",
  "appt.fri",
  "appt.sat",
] as const;

/** Minutes after Dhaka midnight → "5:00 PM" in the page language. */
const clock = (fmt: Formatter, minute: number) =>
  fmt.date(new Date(Date.UTC(2000, 0, 2, 0, minute)), {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  });

function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("flex items-center gap-0.5", className)}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          className={cn(
            "size-4",
            i < Math.round(value) ? "fill-tile-amber text-tile-amber" : "text-muted-foreground/35",
          )}
        />
      ))}
    </span>
  );
}

async function OpeningHours({
  vet,
  hoursPromise,
  t,
  fmt,
}: {
  vet: ProviderPublic;
  hoursPromise: Promise<Hours[]>;
  t: Translate;
  fmt: Formatter;
}) {
  const hours = await hoursPromise;
  const today = dhakaWeekday(dhakaDay(new Date()));
  return (
    <SectionCard title={t("pubui.vet.hours")} description={t("pubui.vet.hoursNote")} icon={Clock}>
      <div className="grid gap-4">
        <p
          className={cn(
            "flex items-center gap-2 rounded-full px-3.5 py-2.5 text-sm font-semibold",
            vet.availableNow ? "bg-soft-green text-ink-green" : "bg-secondary text-muted-foreground",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "size-2.5 shrink-0 rounded-full",
              vet.availableNow ? "live-dot bg-tile-green" : "bg-muted-foreground/50",
            )}
          />
          {vet.availableNow ? t("pubui.vet.onlineNow") : t("pubui.vet.offlineNow")}
        </p>
        {hours.length === 0 ? (
          <p className="text-sm text-pretty text-muted-foreground">{t("pubui.vet.noSchedule")}</p>
        ) : (
          <dl className="grouped grid text-sm [--inset:0.75rem]">
            {WEEK_ORDER.map((day) => {
              const blocks = hours.filter((h) => h.weekday === day);
              const isToday = day === today;
              return (
                <div
                  key={day}
                  className={cn(
                    "flex items-baseline justify-between gap-3 rounded-(--radius-lg) px-3 py-2",
                    isToday && "bg-accent font-semibold text-accent-foreground",
                  )}
                >
                  <dt className="shrink-0">
                    {t(DAY_KEYS[day] ?? "appt.sun")}
                    {isToday ? <span className="sr-only"> ({t("common.today")})</span> : null}
                  </dt>
                  <dd className="text-end tabular-nums">
                    {blocks.length === 0 ? (
                      <span className="text-muted-foreground">{t("pubui.vet.closed")}</span>
                    ) : (
                      blocks.map((b) => (
                        <span key={b.startMinute} className="block">
                          {clock(fmt, b.startMinute)} – {clock(fmt, b.endMinute)}
                        </span>
                      ))
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
      </div>
    </SectionCard>
  );
}

/** The profile's JSON-LD, sent once the clinic hours are in (they share the page's one query). */
async function VetJsonLd({
  data,
  hoursPromise,
}: {
  data: Record<string, unknown>;
  hoursPromise: Promise<Hours[]>;
}) {
  const hours = openingHoursLd(await hoursPromise);
  return <JsonLd data={hours.length > 0 ? { ...data, openingHoursSpecification: hours } : data} />;
}

function OpeningHoursSkeleton() {
  return <Skeleton className="h-80 rounded-(--radius-3xl)" />;
}

const STAT_COLS: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3" };

async function VetProfile({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const locale = await getLocale();
  const t = await getT();
  const fmt = await getFormatter();
  const vet = await getProviderBySlug(slug);
  if (!vet) notFound();
  after(() => recordStat(vet.id, "views"));
  const hoursPromise = getHours(vet.id);

  const place = vetPlace(vet, locale);
  const animals = speciesNames(vet.species, locale);
  const chatHref = localeHref(locale, consultStartPath(vet.slug));
  const bookHref = localeHref(locale, bookPath(vet.slug));
  const chatLabel = t("vets.startChat", { fee: taka(fmt, vet.consultFee) });
  const followUpOffer = offerFor(vet, business.consult.followUp);
  const profileUrl = `${site.url}${pageUrl(localePath(locale, vetPath(vet.slug)))}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "VeterinaryCare",
    "@id": `${profileUrl}#vet`,
    name: vet.clinicName ?? vet.displayName,
    url: profileUrl,
    description: vet.bio ?? undefined,
    image: vet.photoUrl ?? undefined,
    isPartOf: { "@id": ORGANIZATION_ID() },
    knowsLanguage: ["bn", "en"],
    telephone: vet.phonePublic ?? undefined,
    address:
      vet.address || place
        ? {
            "@type": "PostalAddress",
            streetAddress: vet.address ?? undefined,
            addressLocality: place || undefined,
            addressRegion: (locale === "bn" ? vet.districtBn : vet.districtEn) ?? undefined,
            addressCountry: "BD",
          }
        : undefined,
    priceRange: priceRangeLd([vet.consultFee, vet.visitFee]),
    geo:
      vet.lat !== null && vet.lon !== null
        ? { "@type": "GeoCoordinates", latitude: vet.lat, longitude: vet.lon }
        : undefined,
    employee: {
      "@type": "Person",
      name: vet.displayName,
      jobTitle: vet.title ?? t("pubui.vet.jobTitle"),
      ...(vet.registrationNo
        ? {
            hasCredential: registrationLd(
              vet.registrationBody,
              vet.registrationNo,
              t("vets.registration", { body: vet.registrationBody, no: vet.registrationNo }),
            ),
          }
        : {}),
    },
    areaServed: place || "Bangladesh",
    ...(animals.length > 0 ? { knowsAbout: animals } : {}),
    aggregateRating:
      vet.ratingCount > 0 && vet.rating !== null
        ? { "@type": "AggregateRating", ratingValue: vet.rating, reviewCount: vet.ratingCount }
        : undefined,
    ...(vet.reviews.length > 0 ? { review: reviewsLd(vet.reviews, t("menu.roleOwner")) } : {}),
  };

  const services = [
    { icon: MessageCircle, label: t("pubui.vet.chatCard"), on: true },
    { icon: CalendarDays, label: t("pubui.vet.visitCard"), on: vet.hasSchedule },
    { icon: Home, label: t("vets.homeVisit"), on: vet.homeVisit },
    { icon: Siren, label: t("vets.emergency"), on: vet.emergency24x7 },
  ].filter((s) => s.on);

  const stats = [
    vet.rating !== null
      ? {
          key: "rating",
          value: fmt.number(vet.rating),
          label: t("pubui.vet.reviewsCount", { n: fmt.number(vet.ratingCount) }),
          icon: Star,
        }
      : null,
    vet.consultCount > 0
      ? {
          key: "consults",
          value: fmt.number(vet.consultCount),
          label: t("pubui.vet.statConsults"),
          icon: MessagesSquare,
        }
      : null,
    vet.experienceYears
      ? {
          key: "exp",
          value: fmt.number(vet.experienceYears),
          label: t("pubui.vet.statYears"),
          icon: GraduationCap,
        }
      : null,
  ].filter((s) => s !== null);

  const badges = (
    <>
      <StatusBadge tone="primary">{t("common.verified")}</StatusBadge>
      {vet.availableNow ? <StatusBadge tone="success">{t("vets.onlineNow")}</StatusBadge> : null}
      {vet.emergency24x7 ? <StatusBadge tone="danger">{t("vets.emergency")}</StatusBadge> : null}
      {vet.featured ? <StatusBadge tone="warning">{t("common.sponsored")}</StatusBadge> : null}
      {vet.isDemo ? <StatusBadge>{t("common.demo")}</StatusBadge> : null}
    </>
  );

  const crumbs = breadcrumbLd(locale, [
    { name: t("nav.home"), route: ROUTES.home },
    { name: t("nav.vets"), route: ROUTES.vets },
    { name: vet.displayName, route: vetPath(vet.slug) },
  ]);

  return (
    <article>
      <Suspense fallback={null}>
        <VetJsonLd data={jsonLd} hoursPromise={hoursPromise} />
      </Suspense>
      <JsonLd data={crumbs} />

      {/* Profile hero: a full-width band like the listing pages' heroes, so who the vet is reads as
          its own section; the figures sit in one card beside the name on desktop. */}
      <header data-no-reveal className={bandTone("blue")}>
        <div className="container-page grid gap-6 pt-6 pb-8 md:pt-8 md:pb-12 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-x-10">
          <nav className="lg:col-span-2">
            <Link
              href={localeHref(locale, ROUTES.vets)}
              className="inline-flex h-9 press items-center gap-1.5 rounded-full bg-card px-3.5 text-sm font-semibold text-muted-foreground shadow-(--shadow-control) transition-colors duration-(--motion-fast) hover:text-foreground"
            >
              <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
              {t("pubui.vet.back")}
            </Link>
          </nav>
          {/* Phones: photo and name side by side, the rest full width under them.
              From md: the big photo on the left, everything else beside it. */}
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-4 md:gap-x-8 md:gap-y-3">
            <div className="relative w-fit md:row-span-2 md:self-center">
              <VetPhoto
                vet={vet}
                className="size-22 shadow-(--shadow-card) ring-4 ring-card sm:size-28 md:size-36"
              />
              {vet.availableNow ? (
                <span className="live-dot absolute end-0.5 bottom-0.5 size-4.5 rounded-full border-3 border-card bg-tile-green sm:end-1.5 sm:bottom-1.5 md:end-2.5 md:bottom-2.5 md:size-5">
                  <span className="sr-only">{t("vets.onlineNow")}</span>
                </span>
              ) : null}
            </div>
            <div className="grid min-w-0 gap-1.5 md:gap-3 md:self-end">
              <div className="flex flex-wrap gap-2 max-md:hidden">{badges}</div>
              <h1 className="title-display text-[1.75rem] sm:text-4xl md:text-5xl">{vet.displayName}</h1>
              {vet.title ? (
                <p className="text-sm text-pretty text-foreground/80 sm:text-base md:text-lg">{vet.title}</p>
              ) : null}
            </div>
            <div className="col-span-2 grid min-w-0 gap-3 md:col-span-1 md:col-start-2 md:self-start">
              <div className="flex flex-wrap gap-1.5 md:hidden">{badges}</div>
              {place || vet.clinicName ? (
                <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                  <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  <span>{[vet.clinicName, place].filter(Boolean).join(", ")}</span>
                </p>
              ) : null}
              {/* No chat or book buttons here: phones have the bottom bar, tablets and desktops the price
                  cards (one blue action per screen). */}
              <VetContactButtons providerId={vet.id} phone={vet.phonePublic} lat={vet.lat} lon={vet.lon}>
                <ShareButton
                  variant="ghost"
                  title={vet.displayName}
                  text={t("share.vetText", { name: vet.displayName })}
                />
              </VetContactButtons>
            </div>
          </div>
          {stats.length > 0 ? (
            <dl
              className={cn(
                "grid divide-x divide-border/60 rounded-(--radius-2xl) bg-card py-3 shadow-(--shadow-card) sm:max-w-xl lg:w-[26rem] rtl:divide-x-reverse",
                STAT_COLS[stats.length] ?? "grid-cols-3",
              )}
            >
              {stats.map((s) => (
                <div key={s.key} className="grid gap-0.5 px-3 sm:px-5">
                  <dt className="order-2 text-xs leading-snug text-pretty text-muted-foreground">
                    {s.label}
                  </dt>
                  <dd className="flex items-center gap-1.5 font-heading text-xl font-bold tabular-nums sm:text-2xl">
                    <s.icon
                      aria-hidden="true"
                      className={cn(
                        "size-4 shrink-0",
                        s.key === "rating" ? "fill-tile-amber text-tile-amber" : "text-primary",
                      )}
                    />
                    {s.value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      </header>

      <div className="container-page grid grid-cols-1 gap-6 py-8 md:py-12 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start">
        {/* Prices and hours: first on phones (what owners decide on), a sticky side column on desktop */}
        <aside className="grid gap-4 lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1">
          <h2 className="sr-only">{t("pubui.vet.actions")}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <section className="grid content-start gap-3 rounded-(--radius-3xl) bg-card p-5 shadow-(--shadow-card) companion-glow">
              <div className="flex items-start justify-between gap-3">
                <h3 className="flex items-center gap-2.5 font-heading text-[1.0625rem] font-bold">
                  <IconTile icon={MessageCircle} size="sm" />
                  {t("pubui.vet.chatCard")}
                </h3>
                <p className="grid text-end leading-tight">
                  <span className="font-heading text-2xl font-bold tabular-nums">
                    {taka(fmt, vet.consultFee)}
                  </span>
                  <span className="text-xs text-muted-foreground">{t("pubui.vet.perChat")}</span>
                </p>
              </div>
              <p className="text-sm text-pretty text-muted-foreground">
                {t("pubui.vet.chatCardSub", { window: fmt.number(business.consult.replyWindowMinutes) })}
              </p>
              {followUpOffer ? (
                <p className="flex items-center gap-2 rounded-full bg-soft-green px-3 py-1.5 text-sm font-semibold text-ink-green">
                  <Repeat aria-hidden="true" className="size-4 shrink-0" />
                  {t("followup.offer", {
                    n: fmt.number(followUpOffer.days),
                    fee: taka(fmt, followUpOffer.fee),
                  })}
                </p>
              ) : null}
              {vet.availableNow ? null : <VetOfflineNotice t={t} fmt={fmt} />}
              <ButtonLink href={chatHref} className="w-full">
                {t("vets.chatNow")}
              </ButtonLink>
            </section>
            <section className="grid content-start gap-3 rounded-(--radius-3xl) bg-card p-5 shadow-(--shadow-card)">
              <div className="flex items-start justify-between gap-3">
                <h3 className="flex items-center gap-2.5 font-heading text-[1.0625rem] font-bold">
                  <IconTile icon={CalendarDays} tone="orange" size="sm" />
                  {t("pubui.vet.visitCard")}
                </h3>
                <p className="grid text-end leading-tight">
                  <span className="font-heading text-2xl font-bold tabular-nums">
                    {taka(fmt, vet.visitFee)}
                  </span>
                  <span className="text-xs text-muted-foreground">{t("pubui.vet.atClinic")}</span>
                </p>
              </div>
              {vet.hasSchedule ? (
                <>
                  <p className="text-sm text-pretty text-muted-foreground">
                    {t("pubui.vet.visitCardSub", { booking: taka(fmt, business.appointment.bookingFee) })}
                  </p>
                  <ButtonLink href={bookHref} variant="soft" className="w-full">
                    {t("vets.book")}
                  </ButtonLink>
                </>
              ) : (
                <p className="text-sm text-pretty text-muted-foreground">{t("pubui.vet.noSchedule")}</p>
              )}
            </section>
          </div>
          <Suspense fallback={<OpeningHoursSkeleton />}>
            <OpeningHours vet={vet} hoursPromise={hoursPromise} t={t} fmt={fmt} />
          </Suspense>
        </aside>

        <div className="grid min-w-0 gap-6 lg:col-start-1 lg:row-start-1">
          <SectionCard title={t("vets.about")} icon={Stethoscope}>
            <div className="grid gap-5">
              {vet.bio ? (
                <p className="max-w-prose leading-relaxed text-pretty whitespace-pre-wrap">{vet.bio}</p>
              ) : (
                <p className="text-muted-foreground">{t("pubui.vet.noBio")}</p>
              )}
              {animals.length > 0 ? (
                <div className="grid gap-2">
                  <h3 className="text-sm font-semibold">{t("vets.treats")}</h3>
                  <ul className="flex flex-wrap gap-2">
                    {animals.map((name) => (
                      <li
                        key={name}
                        className="rounded-full bg-accent px-3 py-1 text-sm leading-[1.4] font-semibold text-accent-foreground"
                      >
                        {name}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="grid gap-2">
                <h3 className="text-sm font-semibold">{t("pubui.vet.services")}</h3>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {services.map(({ icon, label }, i) => (
                    <li
                      key={label}
                      className="flex rv items-center gap-2.5 text-sm font-medium"
                      style={{ "--i": i } as CSSProperties}
                    >
                      <IconTile
                        icon={icon}
                        size="sm"
                        tone={SERVICE_TONES[i % SERVICE_TONES.length] ?? "blue"}
                      />
                      {label}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </SectionCard>

          <SectionCard title={t("pubui.vet.qualifications")} icon={GraduationCap}>
            <div className="grid gap-4">
              {vet.qualifications ? (
                <p className="leading-relaxed text-pretty whitespace-pre-wrap">{vet.qualifications}</p>
              ) : null}
              <div className="flex gap-3 rounded-(--radius-2xl) bg-soft-green p-4">
                <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-ink-green" />
                <div className="grid gap-1 text-sm">
                  <p className="font-semibold">{t("pubui.vet.checkedTitle")}</p>
                  <p className="text-pretty text-muted-foreground">{t("pubui.vet.checkedBody")}</p>
                  {vet.registrationNo ? (
                    <p className="font-medium tabular-nums">
                      {t("vets.registration", { body: vet.registrationBody, no: vet.registrationNo })}
                    </p>
                  ) : null}
                  {vet.verifiedAt ? (
                    <p className="text-xs text-muted-foreground">
                      {t("vets.verifiedOn", { date: fmt.date(vet.verifiedAt) })}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
          </SectionCard>

          {vet.address || place ? (
            <SectionCard title={t("pubui.vet.location")} icon={MapPin}>
              <p className="grid gap-0.5 text-pretty">
                {vet.clinicName ? <span className="font-semibold">{vet.clinicName}</span> : null}
                {vet.address ? <span>{vet.address}</span> : null}
                {place ? <span className="text-sm text-muted-foreground">{place}</span> : null}
              </p>
            </SectionCard>
          ) : null}

          <SectionCard
            title={t("vets.reviews")}
            icon={Star}
            actions={
              vet.rating !== null ? (
                <span className="flex items-center gap-2 text-sm">
                  <Stars value={vet.rating} />
                  <span className="font-semibold tabular-nums">{fmt.number(vet.rating)}</span>
                  <span className="text-muted-foreground">
                    ({t("pubui.vet.reviewsCount", { n: fmt.number(vet.ratingCount) })})
                  </span>
                </span>
              ) : null
            }
          >
            {vet.reviews.length === 0 ? (
              <EmptyState
                icon={Star}
                title={t("vets.noReviews")}
                className="border-none bg-transparent py-6"
              />
            ) : (
              <ul className="grid gap-3 md:grid-cols-2">
                {vet.reviews.map((r) => (
                  <li key={r.id} className="grid content-start gap-2 rounded-(--radius-2xl) bg-secondary p-4">
                    <span className="flex items-center justify-between gap-2">
                      <Stars value={r.rating} />
                      <span className="sr-only">{t("consult.stars", { n: r.rating })}</span>
                      <time dateTime={r.createdAt.toISOString()} className="text-xs text-muted-foreground">
                        {fmt.date(r.createdAt)}
                      </time>
                    </span>
                    {r.body ? <p className="text-sm text-pretty">{r.body}</p> : null}
                    <span className="text-xs font-medium text-muted-foreground">
                      {r.ownerName ?? t("menu.roleOwner")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
          <p className="text-xs text-muted-foreground">{t("footer.notAdvice")}</p>
        </div>
      </div>

      {/* Phones: the main actions stay in reach above the tab bar while the profile is on screen */}
      <div className="sticky bottom-(--tabbar-space) z-30 px-3 pb-2 md:hidden print:hidden">
        <div className="mx-auto flex max-w-xl gap-2 rounded-full bg-card/90 p-1.5 shadow-(--shadow-overlay) backdrop-blur-xl">
          <ButtonLink href={chatHref} size="lg" className="min-w-0 flex-1">
            <MessageCircle aria-hidden="true" />
            <span className="truncate">{chatLabel}</span>
          </ButtonLink>
          {vet.hasSchedule ? (
            <ButtonLink href={bookHref} variant="soft" size="lg" aria-label={t("vets.book")}>
              <CalendarDays aria-hidden="true" />
              <span className="max-[380px]:sr-only">{t("pubui.card.book")}</span>
            </ButtonLink>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function VetProfileSkeleton() {
  return (
    <div role="status">
      <div className={bandTone("blue")}>
        <div className="container-page grid gap-6 pt-6 pb-8 md:pt-8 md:pb-12 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-x-10">
          <Skeleton className="h-8 w-24 rounded-full lg:col-span-2" />
          <div className="grid gap-6 md:grid-cols-[auto_minmax(0,1fr)] md:items-center md:gap-8">
            <Skeleton className="size-28 rounded-full md:size-36" />
            <div className="grid gap-3">
              <Skeleton className="h-6 w-28 rounded-full" />
              <Skeleton className="h-[1lh] w-3/4 font-heading text-3xl leading-tight md:text-5xl" />
              <Skeleton className="h-[1lh] w-1/2 text-lg" />
              <Skeleton className="h-[1lh] w-2/5 text-sm" />
              <Skeleton className="h-(--control-h-lg) w-56 rounded-(--control-radius) max-md:hidden" />
            </div>
          </div>
          <Skeleton className="h-19 rounded-(--radius-2xl) sm:max-w-xl lg:w-[26rem]" />
        </div>
      </div>
      <div className="container-page grid gap-6 py-8 md:py-12 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="grid gap-4 sm:grid-cols-2 lg:col-start-2 lg:row-start-1 lg:grid-cols-1">
          <Skeleton className="h-44 rounded-(--radius-2xl)" />
          <Skeleton className="h-44 rounded-(--radius-2xl)" />
        </div>
        <div className="grid gap-6 lg:col-start-1 lg:row-start-1">
          <Skeleton className="h-64 rounded-(--radius-2xl)" />
          <Skeleton className="h-40 rounded-(--radius-2xl)" />
        </div>
      </div>
    </div>
  );
}

export default function VetPage({ params }: PageProps<"/[locale]/vet/[slug]">) {
  return (
    <Suspense fallback={<VetProfileSkeleton />}>
      <VetProfile params={params} />
    </Suspense>
  );
}
