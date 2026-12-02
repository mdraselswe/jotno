import type { ReactNode } from "react";
import { DocLabel, DocSheet, DocStrip } from "@/components/layout/doc-sheet";
import { site } from "@/config";
import { publicEnv } from "@/config/env";
import { rxCheckPath } from "@/config/routes";
import { breedName, speciesName } from "@/content/places";
import { petAge } from "@/features/pets";
import { QrCode } from "@/features/share";
import type { Formatter, Translate } from "@/i18n";
import { localeHref } from "@/lib/locale-href";
import { withTrailingSlash } from "@/lib/trailing-slash";
import { followUpDay } from "../../prescription";

/** What the printed prescription shows (the server's PrescriptionView fits it). */
export interface PrescriptionDoc {
  consultId: string;
  updatedAt: Date;
  diagnosis: string;
  summary: string;
  advice: string | null;
  followUpDays: number | null;
  items: readonly {
    name: string;
    dose: string;
    frequency: string;
    days?: number | null;
    note?: string | null;
  }[];
  vet: {
    displayName: string;
    title: string | null;
    qualifications: string | null;
    registrationBody: string;
    registrationNo: string | null;
    clinicName: string | null;
    address: string | null;
    phonePublic: string | null;
  };
  ownerName: string | null;
  pet: {
    name: string;
    speciesId: number | null;
    breedId: number | null;
    sex: string | null;
    birthDate: string | null;
    weightGrams: number | null;
  } | null;
  /** A follow-up: the earlier visit's date and reference, printed under the date. */
  followUpOf?: { at: Date; ref: string } | null;
}

/**
 * The prescription as a printed form: the vet's letterhead and the patient
 * strip on every page, then complaint and diagnosis, the ℞ list, advice,
 * follow-up and the signature. A long list runs onto a second page under
 * the same letterhead and footer; no medicine is split between pages.
 * Server-safe; `itemExtra` adds screen-only bits to a medicine (shop links).
 */
export function PrescriptionSheet<Item extends PrescriptionDoc["items"][number]>({
  rx,
  items,
  locale,
  t,
  fmt,
  today,
  itemExtra,
}: {
  rx: Omit<PrescriptionDoc, "items">;
  items: readonly Item[];
  locale: string;
  t: Translate;
  fmt: Formatter;
  /** Today in Dhaka (YYYY-MM-DD), for the pet's age. */
  today: string;
  itemExtra?: (item: Item) => ReactNode;
}) {
  const ref = rx.consultId.slice(0, 8).toUpperCase();
  // The QR code opens the public check (a pharmacy scans it to see the paper is real).
  const check = new URL(
    withTrailingSlash(localeHref(locale, rxCheckPath(rx.consultId))),
    publicEnv.NEXT_PUBLIC_SITE_URL ?? site.url,
  );
  const age = rx.pet ? petAge(rx.pet.birthDate, today) : null;
  const follow = followUpDay(rx.updatedAt, rx.followUpDays);
  const kind = rx.pet
    ? [speciesName(rx.pet.speciesId, locale), breedName(rx.pet.breedId, locale)].filter(Boolean).join(" · ")
    : "";
  // One paragraph per line, so a long advice text can run onto the next page between lines.
  const [firstAdvice, ...moreAdvice] = (rx.advice ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const sex =
    rx.pet?.sex === "female" ? t("pets.sexFemale") : rx.pet?.sex === "male" ? t("pets.sexMale") : null;

  const strip = [
    rx.pet
      ? {
          label: t("rx.patient"),
          value: (
            <>
              {rx.pet.name}
              {kind ? <span className="font-normal text-muted-foreground"> ({kind})</span> : null}
            </>
          ),
        }
      : null,
    age
      ? {
          label: t("rx.age"),
          value: t(age.unit === "years" ? "pets.age" : "pets.ageMonths", { n: fmt.number(age.n) }),
        }
      : null,
    sex ? { label: t("pets.sex"), value: sex } : null,
    rx.pet?.weightGrams
      ? { label: t("rx.weight"), value: `${fmt.number(rx.pet.weightGrams / 1000)} kg` }
      : null,
    rx.ownerName ? { label: t("rx.owner"), value: rx.ownerName } : null,
  ].filter((x) => x !== null);

  return (
    <DocSheet
      kind={t("rx.title")}
      meta={[
        { label: t("rx.date"), value: fmt.date(rx.updatedAt, { dateStyle: "long" }) },
        { label: t("rx.ref"), value: ref },
        ...(rx.followUpOf
          ? [
              {
                label: t("rx.followUpOfLabel"),
                value: `${fmt.date(rx.followUpOf.at, { dateStyle: "medium" })} · ${rx.followUpOf.ref}`,
              },
            ]
          : []),
      ]}
      head={
        <>
          <h1 id="rx-heading" className="title-display text-xl">
            {rx.vet.displayName}
          </h1>
          {rx.vet.qualifications ? (
            <p className="text-sm font-medium paper:line-clamp-1">{rx.vet.qualifications}</p>
          ) : null}
          <p className="text-sm paper:line-clamp-1">
            {rx.vet.title && rx.vet.title !== rx.vet.qualifications ? (
              <span className="text-muted-foreground">{rx.vet.title} · </span>
            ) : null}
            {rx.vet.registrationNo
              ? t("rx.reg", { body: rx.vet.registrationBody, no: rx.vet.registrationNo })
              : t("rx.noReg")}
          </p>
          {rx.vet.clinicName || rx.vet.address || rx.vet.phonePublic ? (
            <p className="text-sm text-muted-foreground paper:line-clamp-2">
              {[rx.vet.clinicName, rx.vet.address].filter(Boolean).join(", ")}
              {rx.vet.phonePublic ? (
                <span className="tabular-nums">
                  {rx.vet.clinicName || rx.vet.address ? " · " : ""}
                  {rx.vet.phonePublic}
                </span>
              ) : null}
            </p>
          ) : null}
        </>
      }
      strip={strip.length > 0 ? <DocStrip items={strip} /> : null}
      footer={
        <>
          <span className="font-medium text-foreground">{t("rx.issuedOnline")}</span> · {t("rx.disclaimer")}
        </>
      }
      docRef={`${t("rx.ref")} ${ref}`}
    >
      <div data-doc-block className="grid gap-5 sm:grid-cols-2 paper:grid-cols-2">
        <section className="grid content-start gap-1">
          <DocLabel>{t("rx.complaint")}</DocLabel>
          <p className="whitespace-pre-wrap">{rx.summary}</p>
        </section>
        <section className="grid content-start gap-1">
          <DocLabel>{t("rx.diagnosisPrint")}</DocLabel>
          <p className="font-medium whitespace-pre-wrap">{rx.diagnosis}</p>
        </section>
      </div>

      <section className="grid gap-3">
        <h2 data-doc-block="keep" className="flex items-baseline gap-2 border-b border-border pb-2">
          <span aria-hidden="true" className="font-heading text-3xl leading-none font-semibold">
            ℞
          </span>
          <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {t("rx.medicines")}
          </span>
        </h2>
        {items.length === 0 ? (
          <p data-doc-block className="text-sm text-muted-foreground">
            {t("rx.noMedicines")}
          </p>
        ) : (
          <ol className="grid">
            {items.map((it, i) => (
              <li
                key={`${it.name}-${i}`}
                data-doc-block
                className="grid break-inside-avoid grid-cols-[1.75rem_1fr] gap-x-2 gap-y-0.5 border-b border-dashed border-border py-3 first:pt-1 last:border-0 paper:py-2"
              >
                <span aria-hidden="true" className="pt-px font-semibold text-muted-foreground tabular-nums">
                  {fmt.number(i + 1)}.
                </span>
                <div className="grid min-w-0 gap-0.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold break-words">{it.name}</span>
                    {itemExtra?.(it)}
                  </div>
                  <p className="text-sm paper:text-[10pt]">
                    {it.dose} · {it.frequency}
                    {it.days ? ` · ${t("rx.forDays", { n: fmt.number(it.days) })}` : ""}
                  </p>
                  {it.note ? <p className="text-sm text-muted-foreground">{it.note}</p> : null}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {firstAdvice ? (
        <section className="grid gap-1">
          {/* The caption never ends a page alone: it stays with the first line. */}
          <div data-doc-block className="grid break-inside-avoid gap-1">
            <DocLabel>{t("rx.advice")}</DocLabel>
            <p>{firstAdvice}</p>
          </div>
          {moreAdvice.map((line, i) => (
            <p key={i} data-doc-block>
              {line}
            </p>
          ))}
        </section>
      ) : null}

      {/* QR code, follow-up and signature stay together at the end, on one page. */}
      <div data-doc-block className="flex break-inside-avoid flex-wrap items-end justify-between gap-6 pt-2">
        <div className="flex min-w-0 items-end gap-3">
          <QrCode
            value={check.toString()}
            label={t("rx.qrLabel", { ref })}
            className="size-24 shrink-0 p-1 ring-1 ring-foreground/10 paper:size-[24mm]"
          />
          <div className="grid min-w-0 gap-2">
            {follow ? (
              <p className="w-fit rounded-(--radius-md) border border-border px-3 py-2 text-sm font-medium">
                {t("rx.followUpOn", {
                  date: fmt.date(new Date(`${follow}T00:00:00Z`), { dateStyle: "long" }),
                })}
              </p>
            ) : null}
            <p className="grid gap-0.5 text-xs">
              <span className="font-medium">{t("rx.qr")}</span>
              <span className="max-w-56 break-all text-muted-foreground">
                {`${check.host}${check.pathname}`}
              </span>
            </p>
          </div>
        </div>
        <div className="ms-auto grid justify-items-center text-center">
          <div className="h-12 paper:h-10" />
          <div className="w-52 border-t border-foreground/50 pt-1 text-xs text-muted-foreground">
            {t("rx.signature")}
          </div>
          <div className="text-sm font-semibold">{rx.vet.displayName}</div>
          {rx.vet.registrationNo ? (
            <div className="text-xs text-muted-foreground tabular-nums">
              {t("rx.reg", { body: rx.vet.registrationBody, no: rx.vet.registrationNo })}
            </div>
          ) : null}
        </div>
      </div>
    </DocSheet>
  );
}
