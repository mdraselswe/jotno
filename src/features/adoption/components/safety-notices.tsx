import { BadgeCheck, CircleAlert, HandHeart, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { ROUTES } from "@/config/routes";
import type { Translate } from "@/i18n";
import { localeHref } from "@/lib/locale-href";
import { cn } from "@/lib/utils";

/**
 * The two notes every adoption page shows where they can't be missed: adoption
 * is free (no money, gifts or fees) and Jotno is only a notice board, not part
 * of the adoption and not responsible for it (docs/adr/0013).
 */
export function AdoptionRulesBanner({
  t,
  locale,
  className,
}: {
  t: Translate;
  locale: string;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-3 md:grid-cols-2", className)}>
      <section
        aria-labelledby="adopt-free"
        className="flex gap-3 rounded-(--radius-2xl) bg-success/10 p-4 ring-2 ring-success/35 sm:p-5"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-success text-success-foreground">
          <HandHeart aria-hidden="true" className="size-5" />
        </span>
        <div className="grid gap-1">
          <h2 id="adopt-free" className="font-heading text-base font-bold">
            {t("adopt.banner.title")}
          </h2>
          <p className="text-sm text-pretty text-foreground/85">{t("adopt.banner.body")}</p>
        </div>
      </section>
      <section
        aria-labelledby="adopt-board"
        className="flex gap-3 rounded-(--radius-2xl) bg-warning/15 p-4 ring-2 ring-warning/45 sm:p-5"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-warning text-warning-foreground">
          <ShieldAlert aria-hidden="true" className="size-5" />
        </span>
        <div className="grid gap-1">
          <h2 id="adopt-board" className="font-heading text-base font-bold">
            {t("adopt.disclaimer.title")}
          </h2>
          <p className="text-sm text-pretty text-foreground/85">
            {t("adopt.disclaimer.body")}{" "}
            <Link
              href={localeHref(locale, ROUTES.adoptionRules)}
              className="font-semibold text-foreground underline underline-offset-2 hover:text-primary"
            >
              {t("adopt.rulesLink")}
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}

const ADOPTER = ["adopt.safe.a1", "adopt.safe.a2", "adopt.safe.a3", "adopt.safe.a4"] as const;
const OWNER = ["adopt.safe.o1", "adopt.safe.o2", "adopt.safe.o3", "adopt.safe.o4"] as const;

/** Safety steps for the adopter (post page) or the person giving the pet (form, own posts). */
export function SafetyChecklist({
  who,
  t,
  locale,
  className,
}: {
  who: "adopter" | "owner";
  t: Translate;
  locale: string;
  className?: string;
}) {
  const items = who === "adopter" ? ADOPTER : OWNER;
  return (
    <section
      aria-labelledby={`safe-${who}`}
      className={cn(
        "grid gap-3 rounded-(--radius-2xl) bg-card p-5 shadow-(--shadow-card) ring-2 ring-warning/45",
        className,
      )}
    >
      <h2 id={`safe-${who}`} className="flex items-center gap-2 font-heading text-base font-bold">
        <CircleAlert aria-hidden="true" className="size-5 text-warning-foreground dark:text-warning" />
        {t(who === "adopter" ? "adopt.safe.adopterTitle" : "adopt.safe.ownerTitle")}
      </h2>
      <ul className="grid gap-2.5">
        {items.map((key) => (
          <li key={key} className="flex gap-2.5 text-sm text-pretty">
            <BadgeCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
            <span>{t(key)}</span>
          </li>
        ))}
      </ul>
      {who === "owner" ? (
        <p className="rounded-(--radius-lg) bg-warning/20 px-3.5 py-3 text-sm font-semibold text-pretty">
          {t("adopt.safe.ownerDuty")}
        </p>
      ) : null}
      <Link
        href={localeHref(locale, ROUTES.adoptionRules)}
        className="justify-self-start text-sm font-medium text-primary underline-offset-2 hover:underline"
      >
        {t("adopt.rulesLink")}
      </Link>
    </section>
  );
}
