import "server-only";
import { LifeBuoy, Phone } from "lucide-react";
import Link from "next/link";
import { ButtonAnchor } from "@/components/ui/button-link";
import { ROUTES, vetPath } from "@/config/routes";
import { emergencyContent } from "@/content/emergency";
import { telHref } from "@/features/providers";
import { searchProviders } from "@/features/providers/server";
import { pickLocale } from "@/i18n";
import { getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";

const CHIP =
  "inline-flex min-h-9 items-center rounded-full bg-card px-3 text-sm font-medium ring-1 ring-foreground/10 transition-colors duration-(--motion-fast) hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

/**
 * Owner, while the vet hasn't answered yet: first-aid steps written by Jotno
 * (the emergency page) and Jotno's 24/7 vets nearby with their phone numbers.
 * Nothing new: both come from what Jotno already has.
 */
export async function WhileYouWait({
  locale,
  districtId,
  providerId,
}: {
  locale: string;
  /** The owner's district, so nearby vets come first. */
  districtId: number | null;
  /** This chat's vet (left out of the list). */
  providerId: string;
}) {
  const t = await getT();
  const aid = pickLocale(emergencyContent, locale);
  const { results } = await searchProviders({ emergency: true, districtId, page: 1, pageSize: 4 });
  const vets = results.filter((v) => v.id !== providerId && telHref(v.phonePublic)).slice(0, 3);
  const emergency = localeHref(locale, ROUTES.emergency);

  return (
    <section
      aria-labelledby="wait-h"
      className="grid gap-3 rounded-(--radius-2xl) bg-muted/50 p-4 text-sm ring-1 ring-foreground/6"
    >
      <h2 id="wait-h" className="flex items-center gap-2 font-heading text-base font-bold">
        <LifeBuoy aria-hidden="true" className="size-4 text-primary" />
        {t("followup.waitTitle")}
      </h2>
      <div className="grid gap-2">
        <p className="text-muted-foreground">{t("followup.waitAid")}</p>
        <ul className="flex flex-wrap gap-2">
          {aid.cards.map((c) => (
            <li key={c.id}>
              <Link href={`${emergency}/#${c.id}` as typeof emergency} className={CHIP}>
                {c.title}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      {vets.length > 0 ? (
        <div className="grid gap-2">
          <p className="text-muted-foreground">{t("followup.waitVets")}</p>
          <ul className="grid gap-2">
            {vets.map((v) => {
              const tel = telHref(v.phonePublic);
              return (
                <li
                  key={v.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-(--radius-xl) bg-card px-3 py-2 ring-1 ring-foreground/6"
                >
                  <Link
                    href={localeHref(locale, vetPath(v.slug))}
                    className="min-w-0 flex-1 truncate font-semibold hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {v.displayName}
                    {v.clinicName ? (
                      <span className="font-normal text-muted-foreground"> · {v.clinicName}</span>
                    ) : null}
                  </Link>
                  {tel ? (
                    <ButtonAnchor
                      href={tel}
                      variant="outline"
                      size="sm"
                      aria-label={t("pubui.emg.callVet", { name: v.displayName })}
                    >
                      <Phone aria-hidden="true" />
                      {t("pubui.emg.call")}
                    </ButtonAnchor>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      <p className="text-xs text-pretty text-muted-foreground">{t("followup.waitNote")}</p>
    </section>
  );
}
