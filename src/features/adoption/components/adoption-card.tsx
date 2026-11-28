import { Cat, Dog, MapPin, Rabbit, Syringe } from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/components/layout/app-ui";
import { Skeleton } from "@/components/ui/skeleton";
import { adoptPath } from "@/config/routes";
import { speciesName, speciesSlug } from "@/content/places";
import { ageLabel, SEX_KEYS } from "@/features/pets";
import type { Formatter, Translate } from "@/i18n";
import { dhakaDay } from "@/lib/dhaka";
import { localeHref } from "@/lib/locale-href";
import type { AdoptionCardData } from "../server";

const SPECIES_ICON = { cat: Cat, dog: Dog, rabbit: Rabbit } as const;

/** The animal's icon (cat, dog, rabbit), for a post without a photo. */
export function SpeciesIcon({ speciesId, className }: { speciesId: number; className?: string }) {
  const slug = speciesSlug(speciesId);
  const Icon = slug && slug in SPECIES_ICON ? SPECIES_ICON[slug as keyof typeof SPECIES_ICON] : Cat;
  return <Icon aria-hidden="true" className={className} />;
}

/** "Cat · Female · 4 months" in the page language. */
export function adoptionFacts(
  item: Pick<AdoptionCardData, "speciesId" | "sex" | "birthDate">,
  locale: string,
  t: Translate,
  fmt: Formatter,
): string {
  const age = ageLabel(t, fmt, item.birthDate, dhakaDay(new Date()));
  return [speciesName(item.speciesId, locale), item.sex === "unknown" ? null : t(SEX_KEYS[item.sex]), age]
    .filter(Boolean)
    .join(" · ");
}

/** One pet looking for a home, as a card that opens its post. */
export function AdoptionCard({
  item,
  place,
  locale,
  t,
  fmt,
}: {
  item: AdoptionCardData;
  place: string;
  locale: string;
  t: Translate;
  fmt: Formatter;
}) {
  return (
    <Link
      href={localeHref(locale, adoptPath(item.id))}
      className="group grid overflow-hidden rounded-(--radius-2xl) bg-card shadow-(--shadow-card) ring-1 ring-foreground/6 transition-shadow duration-(--motion-base) ease-(--ease-ui) hover:shadow-(--shadow-card-hover) focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-muted">
        {item.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- user photo from storage, lazy below the fold
          <img
            src={item.photoUrl}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover transition-transform duration-(--motion-slow) ease-(--ease-ui) group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
        ) : (
          <span className="grid size-full place-items-center text-muted-foreground">
            <SpeciesIcon speciesId={item.speciesId} className="size-10" />
          </span>
        )}
        <span className="absolute start-2.5 top-2.5 rounded-full bg-success px-2.5 py-1 text-xs font-bold text-success-foreground shadow-(--shadow-control)">
          {t("adopt.free")}
        </span>
      </div>
      <div className="grid gap-1.5 p-4">
        <h3 className="truncate font-heading text-lg leading-tight font-semibold group-hover:text-primary">
          {item.name}
        </h3>
        <p className="truncate text-sm text-muted-foreground">{adoptionFacts(item, locale, t, fmt)}</p>
        <p className="flex items-center gap-1 truncate text-sm text-muted-foreground">
          <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="truncate">{place}</span>
        </p>
        {item.vaccinated || item.neutered ? (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {item.vaccinated ? (
              <StatusBadge tone="info">
                <Syringe aria-hidden="true" className="-ms-0.5 size-3" />
                {t("adopt.vaccinated")}
              </StatusBadge>
            ) : null}
            {item.neutered ? <StatusBadge>{t("adopt.neutered")}</StatusBadge> : null}
          </div>
        ) : null}
      </div>
    </Link>
  );
}

export function AdoptionGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="overflow-hidden rounded-(--radius-2xl) bg-card ring-1 ring-foreground/6">
          <Skeleton className="aspect-[4/3] rounded-none" />
          <div className="grid gap-2 p-4">
            <Skeleton className="h-[1lh] w-1/2 font-heading text-lg leading-tight" />
            <Skeleton className="h-[1lh] w-3/4 text-sm" />
            <Skeleton className="h-[1lh] w-2/3 text-sm" />
          </div>
        </li>
      ))}
    </ul>
  );
}
