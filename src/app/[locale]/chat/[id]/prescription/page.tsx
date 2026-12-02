import { ArrowLeft, Repeat } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Private } from "@/components/layout/private-page";
import { ButtonLink } from "@/components/ui/button-link";
import { chatPath, productPath } from "@/config/routes";
import { requireViewer } from "@/features/auth/server";
import { followUpHref, RxBuyButton, RxPrintButton } from "@/features/consults";
import { followUpVetSlug, getPrescription, PrescriptionSheet } from "@/features/consults/server";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { dhakaDay } from "@/lib/dhaka";
import { localeHref } from "@/lib/locale-href";
import { taka } from "@/lib/money";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("rx.title"), robots: { index: false } };
}

async function Prescription({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, locale, t, fmt] = await Promise.all([params, getLocale(), getT(), getFormatter()]);
  const viewer = await requireViewer(locale, localeHref(locale, `${chatPath(id)}/prescription`));
  const rx = await getPrescription(id, viewer);
  if (!rx) notFound();
  const followSlug = rx.role === "owner" ? await followUpVetSlug(id, viewer.id) : null;
  const buyable =
    rx.role === "owner" ? rx.items.flatMap((i) => (i.product?.inStock ? [i.product.id] : [])) : [];

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href={localeHref(locale, chatPath(id))}
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-card ps-3 pe-4 text-sm font-medium text-foreground/80 shadow-(--shadow-control) ring-1 ring-foreground/8 transition-colors duration-(--motion-fast) hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
          {t("rx.back")}
        </Link>
        <div className="flex flex-wrap gap-2">
          {followSlug ? (
            <ButtonLink href={followUpHref(locale, followSlug, id)} variant="outline">
              <Repeat aria-hidden="true" />
              {t("followup.cta")}
            </ButtonLink>
          ) : null}
          <RxBuyButton productIds={buyable} all />
          <RxPrintButton variant={buyable.length > 0 ? "soft" : "brand"} />
        </div>
      </div>

      <PrescriptionSheet
        rx={rx}
        items={rx.items}
        locale={locale}
        t={t}
        fmt={fmt}
        today={dhakaDay(new Date())}
        itemExtra={(it) =>
          rx.role === "owner" && it.product ? (
            it.product.inStock ? (
              <span className="flex items-center gap-2 paper:hidden">
                <Link
                  href={localeHref(locale, productPath(it.product.slug))}
                  className="text-xs text-primary hover:underline"
                >
                  {taka(fmt, it.product.price)}
                </Link>
                <RxBuyButton productIds={[it.product.id]} />
              </span>
            ) : (
              <span className="text-xs text-muted-foreground paper:hidden">{t("rx.outOfStock")}</span>
            )
          ) : null
        }
      />
    </div>
  );
}

export default function PrescriptionPage({ params }: PageProps<"/[locale]/chat/[id]/prescription">) {
  return (
    <div className="container-page py-4 md:py-8 print:p-0">
      <Private rows={6}>
        <Prescription params={params} />
      </Private>
    </div>
  );
}
