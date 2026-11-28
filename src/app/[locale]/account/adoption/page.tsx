import { HeartHandshake, ImageOff, Pencil, Plus, Stethoscope, Users } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState, PageHeader, StatusBadge, type BadgeTone } from "@/components/layout/app-ui";
import { ButtonLink } from "@/components/ui/button-link";
import { Skeleton } from "@/components/ui/skeleton";
import { features } from "@/config";
import { adoptPath, editAdoptionPath, ROUTES } from "@/config/routes";
import {
  adoptionFacts,
  daysLeft,
  isLive,
  OwnerPostActions,
  SafetyChecklist,
  SpeciesIcon,
} from "@/features/adoption";
import { myAdoptions, type AdoptionStatus } from "@/features/adoption/server";
import { requireViewer } from "@/features/auth/server";
import type { MessageKey } from "@/i18n";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata() {
  const t = await getT();
  return pageMetadata(t("adopt.navMine"), t("adopt.mine.sub"), ROUTES.myAdoptions, await getLocale());
}

const STATUS: Record<AdoptionStatus, { label: MessageKey; tone: BadgeTone }> = {
  available: { label: "adopt.status.available", tone: "success" },
  adopted: { label: "adopt.status.adopted", tone: "primary" },
  closed: { label: "adopt.status.closed", tone: "neutral" },
  hidden: { label: "adopt.status.hidden", tone: "danger" },
};

async function MyPosts() {
  const [locale, t, fmt] = await Promise.all([getLocale(), getT(), getFormatter()]);
  const viewer = await requireViewer(locale, localeHref(locale, ROUTES.myAdoptions));
  const posts = await myAdoptions(viewer.id);
  const now = new Date();
  const newHref = localeHref(locale, ROUTES.newAdoption);
  const anyAdopted = posts.some((p) => p.status === "adopted");

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t("adopt.navMine")}
        sub={t("adopt.mine.sub")}
        icon={HeartHandshake}
        actions={
          posts.length > 0 ? (
            <ButtonLink href={newHref} variant="brand" className="max-sm:w-full">
              <Plus aria-hidden="true" />
              {t("adopt.post")}
            </ButtonLink>
          ) : undefined
        }
      />
      {posts.length === 0 ? (
        <EmptyState
          icon={HeartHandshake}
          title={t("adopt.mine.emptyTitle")}
          body={t("adopt.mine.emptyBody")}
          action={
            <ButtonLink href={newHref} variant="brand" size="lg">
              <Plus aria-hidden="true" />
              {t("adopt.post")}
            </ButtonLink>
          }
        />
      ) : (
        <ul className="grid gap-3">
          {posts.map((p) => {
            const live = isLive(p, now);
            const status = STATUS[live || p.status !== "available" ? p.status : "closed"];
            const left = daysLeft(p.expiresAt, now);
            return (
              <li
                key={p.id}
                className="grid gap-4 rounded-(--radius-2xl) bg-card p-4 shadow-(--shadow-card) ring-1 ring-foreground/6 sm:p-5"
              >
                <div className="flex gap-4">
                  <Link
                    href={localeHref(locale, adoptPath(p.id))}
                    className="relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-(--radius-xl) bg-muted text-muted-foreground sm:size-24"
                    aria-label={p.name}
                  >
                    {p.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- user photo from storage
                      <img src={p.photoUrl} alt="" loading="lazy" className="size-full object-cover" />
                    ) : p.hasPhotos ? (
                      <SpeciesIcon speciesId={p.speciesId} className="size-8" />
                    ) : (
                      <ImageOff aria-hidden="true" className="size-6" />
                    )}
                  </Link>
                  <div className="grid min-w-0 flex-1 content-start gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={localeHref(locale, adoptPath(p.id))}
                        className="truncate font-heading text-lg font-semibold hover:text-primary"
                      >
                        {p.name}
                      </Link>
                      <StatusBadge tone={status.tone}>{t(status.label)}</StatusBadge>
                    </div>
                    <p className="truncate text-sm text-muted-foreground">
                      {adoptionFacts(p, locale, t, fmt)}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Users aria-hidden="true" className="size-3.5" />
                        {t("adopt.interests", { n: fmt.number(p.interestCount) })}
                      </span>
                      {live ? (
                        <span>
                          {left > 0 ? t("adopt.daysLeft", { n: fmt.number(left) }) : t("adopt.lastDay")}
                        </span>
                      ) : p.endedAt ? (
                        <span>{t("adopt.mine.endedOn", { date: fmt.date(p.endedAt) })}</span>
                      ) : null}
                      {!p.hasPhotos ? <span>{t("adopt.mine.photosGone")}</span> : null}
                    </p>
                    {p.status === "hidden" ? (
                      <p className="text-sm text-destructive">{t("adopt.mine.hiddenNote")}</p>
                    ) : null}
                  </div>
                </div>
                {p.status !== "hidden" ? (
                  <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                    <OwnerPostActions postId={p.id} name={p.name} status={p.status} live={live} />
                    {p.status !== "adopted" ? (
                      <ButtonLink
                        href={localeHref(locale, editAdoptionPath(p.id))}
                        variant="outline"
                        size="sm"
                      >
                        <Pencil aria-hidden="true" />
                        {t("common.edit")}
                      </ButtonLink>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {anyAdopted ? (
        <section className="flex gap-3 rounded-(--radius-2xl) bg-primary/6 p-5 ring-1 ring-primary/15">
          <Stethoscope aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
          <div className="grid gap-2">
            <h2 className="font-heading text-base font-semibold">{t("adopt.mine.checkupTitle")}</h2>
            <p className="text-sm text-pretty text-muted-foreground">{t("adopt.mine.checkup")}</p>
            <ButtonLink
              href={localeHref(locale, ROUTES.vets)}
              variant="outline"
              size="sm"
              className="justify-self-start"
            >
              {t("adopt.mine.findVet")}
            </ButtonLink>
          </div>
        </section>
      ) : null}

      <SafetyChecklist who="owner" t={t} locale={locale} />
    </div>
  );
}

function MyPostsSkeleton() {
  return (
    <div role="status" className="grid gap-6">
      <div className="grid gap-2">
        <Skeleton className="h-[1lh] w-56 font-heading text-2xl" />
        <Skeleton className="h-[1lh] w-80 max-w-full text-sm" />
      </div>
      <div className="grid gap-3">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="flex gap-4 rounded-(--radius-2xl) bg-card p-4 ring-1 ring-foreground/6 sm:p-5"
          >
            <Skeleton className="size-20 shrink-0 rounded-(--radius-xl) sm:size-24" />
            <div className="grid flex-1 content-start gap-2">
              <Skeleton className="h-[1lh] w-40 font-heading text-lg" />
              <Skeleton className="h-[1lh] w-56 text-sm" />
              <Skeleton className="h-[1lh] w-32 text-xs" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function MyAdoptionsPage() {
  if (!features.adoption) notFound();
  return (
    <Suspense fallback={<MyPostsSkeleton />}>
      <MyPosts />
    </Suspense>
  );
}
