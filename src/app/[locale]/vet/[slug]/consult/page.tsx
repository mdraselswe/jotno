import { CircleAlert, Clock, LogIn, Repeat, ShieldCheck } from "lucide-react";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Spot } from "@/components/illustrations/spots";
import { StatusBadge } from "@/components/layout/app-ui";
import { ButtonLink } from "@/components/ui/button-link";
import { Skeleton } from "@/components/ui/skeleton";
import { business } from "@/config";
import { consultStartPath, ROUTES } from "@/config/routes";
import { getViewer } from "@/features/auth/server";
import { followUpHref, offerFor, StartConsultForm } from "@/features/consults";
import { followUpQuoteFor, followUpStart, petsWithOtherRx } from "@/features/consults/server";
import { listPets } from "@/features/pets/server";
import { chatPointsCap } from "@/features/referrals/server";
import { VetOfflineNotice, VetPhoto } from "@/features/providers";
import { getProviderBySlug } from "@/features/providers/server";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";
import { taka } from "@/lib/money";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/[locale]/vet/[slug]/consult">) {
  const { slug } = await params;
  const [t, vet] = await Promise.all([getT(), getProviderBySlug(slug)]);
  return {
    title: vet ? t("consult.startTitle", { name: vet.displayName }) : t("vets.title"),
    robots: { index: false },
  };
}

const CARD = "rounded-(--radius-2xl) bg-card shadow-(--shadow-card) ring-1 ring-foreground/6";

async function Start({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const { followUp: followUpParam } = await searchParams;
  const locale = await getLocale();
  const t = await getT();
  const fmt = await getFormatter();
  const vet = await getProviderBySlug(slug);
  if (!vet) notFound();
  const viewer = await getViewer();
  const allPets = viewer ? await listPets(viewer.id) : [];
  // A follow-up of an earlier chat with this vet: same pet, and the vet sees that chat.
  const wantedFollowUp =
    typeof followUpParam === "string" && /^[0-9a-f-]{36}$/.test(followUpParam) ? followUpParam : null;
  const found = viewer && wantedFollowUp ? await followUpStart(wantedFollowUp, viewer.id) : null;
  const followUp = found && found.providerId === vet.id ? found : null;
  const pets = followUp?.patientId != null ? allPets.filter((p) => p.id === followUp.patientId) : allPets;
  // A follow-up may be at the vet's lower price (no points on that).
  const quote = followUp ? await followUpQuoteFor(followUp.id, vet.consultFee) : null;
  const price = quote?.fee ?? vet.consultFee;
  const maxPoints = viewer && !quote?.discounted ? await chatPointsCap(viewer.id, vet.id, vet.consultFee) : 0;
  // Signing in comes back here, follow-up link included.
  const here = wantedFollowUp
    ? followUpHref(locale, slug, wantedFollowUp)
    : localeHref(locale, consultStartPath(slug));
  const fee = taka(fmt, price);
  // Pets with another vet's prescriptions: the owner may share them with this vet.
  const sharePets = viewer && pets.length > 0 ? await petsWithOtherRx(viewer.id, vet.id) : [];
  // What this chat will offer for a follow-up afterwards (a lower-price follow-up offers none).
  const offer = quote?.discounted ? null : offerFor(vet, business.consult.followUp);
  const rules = [
    {
      icon: ShieldCheck,
      tone: "bg-success/12 text-success",
      text: t("consult.rule1", { n: fmt.number(business.consult.replyWindowMinutes) }),
    },
    { icon: Clock, tone: "bg-primary/10 text-primary", text: t("consult.rule2") },
    { icon: CircleAlert, tone: "bg-destructive/10 text-destructive", text: t("consult.rule3") },
  ];

  return (
    <div className="mx-auto grid w-full max-w-xl gap-4">
      <header className={cn(CARD, "flex items-center gap-4 p-4 sm:p-5")}>
        <VetPhoto vet={vet} className="size-16 ring-2 ring-primary/15" />
        <div className="grid min-w-0 gap-1">
          <h1 className="font-heading text-xl leading-tight font-bold tracking-tight text-balance sm:text-2xl">
            {t("consult.startTitle", { name: vet.displayName })}
          </h1>
          <p className="text-sm text-pretty text-muted-foreground">{t("consult.startSub")}</p>
        </div>
      </header>

      <div
        className={cn(
          CARD,
          "flex items-center justify-between gap-4 bg-primary/6 p-4 ring-primary/15 sm:p-5",
        )}
      >
        <div className="grid gap-0.5">
          <p className="text-sm font-semibold">{t("chatui.start.fee")}</p>
          <p className="text-xs text-muted-foreground">{t("chatui.start.feeSub")}</p>
        </div>
        <p className="grid justify-items-end font-heading text-2xl font-bold text-primary tabular-nums">
          {quote?.discounted ? (
            <s className="text-sm font-medium text-muted-foreground">{taka(fmt, vet.consultFee)}</s>
          ) : null}
          {fee}
        </p>
      </div>
      {offer ? (
        <p className="-mt-2 px-1 text-sm text-pretty text-muted-foreground">
          {t("followup.offerSub", {
            name: vet.displayName,
            fee: taka(fmt, offer.fee),
            n: fmt.number(offer.days),
          })}
        </p>
      ) : null}

      {followUp ? (
        <section aria-labelledby="sc-fu" className={cn(CARD, "grid gap-2 p-4 ring-info/20 sm:p-5")}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="grid size-8 shrink-0 place-items-center rounded-(--radius-md) bg-info/12 text-info">
              <Repeat aria-hidden="true" className="size-4" />
            </span>
            <h2 id="sc-fu" className="min-w-0 flex-1 font-heading text-base font-bold">
              {t("followup.startOf", { date: fmt.date(followUp.endedAt) })}
            </h2>
            <StatusBadge tone="info">{t("followup.badge")}</StatusBadge>
          </div>
          <p className="text-sm text-pretty text-muted-foreground">
            {t("followup.startSub", { name: vet.displayName })}
          </p>
          {followUp.diagnosis || followUp.summary ? (
            <p className="line-clamp-2 text-sm">
              {t("followup.lastTime", { text: followUp.diagnosis ?? followUp.summary })}
            </p>
          ) : null}
          {quote?.discounted && quote.until ? (
            <p className="text-sm font-medium text-success">
              {t("followup.discountNote", { date: fmt.date(quote.until) })}
            </p>
          ) : null}
        </section>
      ) : wantedFollowUp && viewer ? (
        <p className="rounded-(--radius-xl) bg-warning/15 px-4 py-3 text-sm text-warning-foreground dark:text-warning">
          {t("followup.notAvailable")}
        </p>
      ) : null}

      {vet.availableNow ? null : <VetOfflineNotice t={t} fmt={fmt} />}

      <section className={cn(CARD, "grid gap-3 p-4 sm:p-5")} aria-labelledby="sc-how">
        <h2 id="sc-how" className="font-heading text-base font-bold">
          {t("chatui.start.how")}
        </h2>
        <ul className="grid gap-3 text-sm">
          {rules.map((r) => (
            <li key={r.text} className="flex items-start gap-3">
              <span className={cn("grid size-8 shrink-0 place-items-center rounded-(--radius-md)", r.tone)}>
                <r.icon aria-hidden="true" className="size-4" />
              </span>
              <span className="pt-1 text-pretty">{r.text}</span>
            </li>
          ))}
        </ul>
      </section>

      {viewer ? (
        <>
          {pets.length === 0 ? (
            <p className="rounded-(--radius-xl) bg-info/10 px-4 py-3 text-sm text-info">
              {t("consult.addPetHint")}
            </p>
          ) : null}
          <StartConsultForm
            providerId={vet.id}
            pets={pets.map((p) => ({ id: p.id, name: p.name }))}
            feeLabel={fee}
            maxPhotos={business.consult.intakePhotos}
            maxPoints={maxPoints}
            sharePets={sharePets}
            followUp={
              followUp
                ? {
                    id: followUp.id,
                    petName: followUp.patientId && pets[0]?.id === followUp.patientId ? pets[0].name : null,
                  }
                : null
            }
          />
          <p className="text-center text-xs text-pretty text-muted-foreground">{t("pay.secure")}</p>
        </>
      ) : (
        <div className={cn(CARD, "grid justify-items-center gap-4 p-6 text-center")}>
          <Spot name="chat" className="w-32" />
          <p className="max-w-xs text-sm text-pretty text-muted-foreground">{t("chatui.start.signInSub")}</p>
          <ButtonLink
            href={`${localeHref(locale, ROUTES.login)}/?next=${encodeURIComponent(here)}` as typeof here}
            size="lg"
            variant="brand"
          >
            <LogIn aria-hidden="true" />
            {t("consult.signIn")}
          </ButtonLink>
        </div>
      )}
    </div>
  );
}

/** Shaped like the page: vet card, fee, rules, the form. */
function StartSkeleton() {
  return (
    <div role="status" className="mx-auto grid w-full max-w-xl gap-4">
      <Skeleton className="h-24 rounded-(--radius-2xl)" />
      <Skeleton className="h-20 rounded-(--radius-2xl)" />
      <Skeleton className="h-36 rounded-(--radius-2xl)" />
      <Skeleton className="h-72 rounded-(--radius-2xl)" />
    </div>
  );
}

export default function StartConsultPage({
  params,
  searchParams,
}: PageProps<"/[locale]/vet/[slug]/consult">) {
  return (
    <div className="container-page py-6 md:py-12">
      <Suspense fallback={<StartSkeleton />}>
        <Start params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
