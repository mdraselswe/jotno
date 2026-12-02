import { BadgeCheck, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { Private } from "@/components/layout/private-page";
import { vetPath } from "@/config/routes";
import { breedName, speciesName } from "@/content/places";
import { getPrescriptionCheck } from "@/features/consults/server";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("rx.check.title"), robots: { index: false, follow: false } };
}

/**
 * What the QR code on a printed prescription opens: is it real, who wrote it,
 * when it last changed and which medicines it lists, so a pharmacy can match
 * the paper. No sign-in; nothing medical beyond the medicines.
 */
async function Check({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, locale, t, fmt] = await Promise.all([params, getLocale(), getT(), getFormatter()]);
  const rx = await getPrescriptionCheck(id);

  if (!rx) {
    return (
      <section
        aria-labelledby="rx-check-heading"
        className="grid justify-items-center gap-3 rounded-(--radius-2xl) bg-card p-6 text-center shadow-(--shadow-card) ring-1 ring-foreground/8 sm:p-10"
      >
        <span className="grid size-14 place-items-center rounded-full bg-destructive/10 text-destructive">
          <ShieldAlert aria-hidden="true" className="size-7" />
        </span>
        <h1 id="rx-check-heading" className="title-display text-2xl">
          {t("rx.check.notFound")}
        </h1>
        <p className="max-w-md text-pretty text-muted-foreground">{t("rx.check.notFoundSub")}</p>
      </section>
    );
  }

  const ref = rx.consultId.slice(0, 8).toUpperCase();
  const date = fmt.date(rx.updatedAt, { dateStyle: "long" });
  const kind = rx.pet
    ? [speciesName(rx.pet.speciesId, locale), breedName(rx.pet.breedId, locale)].filter(Boolean).join(" · ")
    : "";

  return (
    <article
      aria-labelledby="rx-check-heading"
      className="grid gap-6 rounded-(--radius-2xl) bg-card p-5 shadow-(--shadow-card) ring-1 ring-foreground/8 sm:p-8"
    >
      <header className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-success text-success-foreground">
          <BadgeCheck aria-hidden="true" className="size-6" />
        </span>
        <div className="grid gap-1">
          <h1 id="rx-check-heading" className="title-display text-2xl">
            {t("rx.check.valid")}
          </h1>
          <p className="text-pretty text-muted-foreground">{t("rx.check.validSub")}</p>
        </div>
      </header>

      <dl className="grid gap-x-6 gap-y-4 rounded-(--radius-xl) border border-border p-4 sm:grid-cols-2">
        <div className="grid content-start gap-0.5 sm:row-span-3">
          <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t("rx.check.vet")}
          </dt>
          <dd className="grid gap-0.5">
            <span className="font-semibold">{rx.vet.displayName}</span>
            {rx.vet.qualifications ? <span className="text-sm">{rx.vet.qualifications}</span> : null}
            <span className="text-sm text-muted-foreground tabular-nums">
              {rx.vet.registrationNo
                ? t("rx.reg", { body: rx.vet.registrationBody, no: rx.vet.registrationNo })
                : t("rx.noReg")}
            </span>
            {rx.vet.slug ? (
              <Link
                href={localeHref(locale, vetPath(rx.vet.slug))}
                className="w-fit text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {t("rx.check.profile")}
              </Link>
            ) : null}
          </dd>
        </div>
        <div className="grid content-start gap-0.5">
          <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t("rx.date")}
          </dt>
          <dd className="font-medium">{date}</dd>
        </div>
        <div className="grid content-start gap-0.5">
          <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t("rx.ref")}
          </dt>
          <dd className="font-medium tabular-nums">{ref}</dd>
        </div>
        {rx.pet ? (
          <div className="grid content-start gap-0.5">
            <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {t("rx.patient")}
            </dt>
            <dd className="font-medium">
              {rx.pet.name}
              {kind ? <span className="font-normal text-muted-foreground"> ({kind})</span> : null}
            </dd>
          </div>
        ) : null}
      </dl>

      <section aria-labelledby="rx-check-meds" className="grid gap-2">
        <h2
          id="rx-check-meds"
          className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
        >
          {t("rx.medicines")}
        </h2>
        {rx.items.length === 0 ? (
          <p className="text-muted-foreground">{t("rx.noMedicines")}</p>
        ) : (
          <ol className="grid">
            {rx.items.map((it, i) => (
              <li
                key={`${it.name}-${i}`}
                className="grid grid-cols-[1.75rem_1fr] gap-x-2 border-b border-dashed border-border py-3 last:border-0"
              >
                <span aria-hidden="true" className="font-semibold text-muted-foreground tabular-nums">
                  {fmt.number(i + 1)}.
                </span>
                <div className="grid min-w-0 gap-0.5">
                  <span className="font-semibold break-words">{it.name}</span>
                  <span className="text-sm">
                    {it.dose} · {it.frequency}
                    {it.days ? ` · ${t("rx.forDays", { n: fmt.number(it.days) })}` : ""}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <div className="grid gap-1 border-t border-border pt-4 text-sm text-muted-foreground">
        <p className="text-pretty">{t("rx.check.matchDate", { date })}</p>
        <p className="text-pretty">{t("rx.check.private")}</p>
      </div>
    </article>
  );
}

export default function RxCheckPage({ params }: PageProps<"/[locale]/rx/[id]">) {
  return (
    <div className="container-page py-6 md:py-10">
      <div className="mx-auto w-full max-w-2xl">
        <Private rows={3}>
          <Check params={params} />
        </Private>
      </div>
    </div>
  );
}
