import { ArrowLeft, BadgeCheck } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { DocSheet } from "@/components/layout/doc-sheet";
import { Private } from "@/components/layout/private-page";
import { ROUTES, vetPath } from "@/config/routes";
import { requireVet } from "@/features/providers/server";
import { ensureCode, siteLink } from "@/features/referrals/server";
import { QrCode } from "@/features/share";
import { PrintButton } from "@/features/shop";
import { getLocale, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";
import { withTrailingSlash } from "@/lib/trailing-slash";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("promote.poster"), robots: { index: false } };
}

async function Poster() {
  const locale = await getLocale();
  const t = await getT();
  const { viewer, provider } = await requireVet(locale, localeHref(locale, ROUTES.vetPoster));
  if (provider.status !== "verified") redirect(localeHref(locale, ROUTES.vetPromote));
  const code = await ensureCode(viewer.id);
  const link = siteLink(withTrailingSlash(localeHref(locale, vetPath(provider.slug))), code);
  const shown = siteLink(localeHref(locale, vetPath(provider.slug))).replace(/^https?:\/\//, "");

  return (
    <div className="mx-auto grid w-full max-w-2xl gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href={localeHref(locale, ROUTES.vetPromote)}
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-card ps-3 pe-4 text-sm font-medium text-foreground/80 shadow-(--shadow-control) ring-1 ring-foreground/8 transition-colors duration-(--motion-fast) hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
          {t("promote.title")}
        </Link>
        <PrintButton label={t("promote.print")} />
      </div>

      {/* The sheet: high-contrast over a faint mark, so it prints well on A4, in colour or not. */}
      <DocSheet centered footer={t("promote.posterFooter")}>
        <div data-doc-block className="grid justify-items-center gap-6 py-2 text-center sm:py-6">
          <Logo locale={locale} className="[&_svg]:size-10 [&>span:last-child]:text-3xl" />
          <h1 className="title-display text-3xl sm:text-4xl">
            {t("promote.posterTitle", { name: provider.displayName })}
          </h1>
          {provider.clinicName ? (
            <p className="inline-flex items-center gap-1.5 text-lg font-medium">
              <BadgeCheck aria-hidden="true" className="size-5 text-primary" />
              {provider.clinicName}
            </p>
          ) : null}
          <QrCode
            value={link}
            label={t("promote.qr", { name: provider.displayName })}
            className="w-64 p-3 shadow-(--shadow-card) ring-1 ring-foreground/10 sm:w-72"
          />
          <p className="max-w-md text-lg text-pretty">{t("promote.posterSub")}</p>
          <p className="text-base font-semibold">{t("promote.posterSteps")}</p>
          <p className="font-mono text-sm break-all text-muted-foreground">{shown}</p>
        </div>
      </DocSheet>
    </div>
  );
}

export default function PosterPage() {
  return (
    <Private rows={1}>
      <Poster />
    </Private>
  );
}
