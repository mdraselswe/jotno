import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Private } from "@/components/layout/private-page";
import { orderInvoicePath, orderPath } from "@/config/routes";
import { requireViewer } from "@/features/auth/server";
import { WalletMark } from "@/features/payments";
import { InvoiceSheet, PrintButton } from "@/features/shop";
import { myOrder } from "@/features/shop/server";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("shopAdmin.invoice"), robots: { index: false } };
}

async function Invoice({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [locale, t, fmt] = await Promise.all([getLocale(), getT(), getFormatter()]);
  const viewer = await requireViewer(locale, localeHref(locale, orderInvoicePath(id)));
  const o = await myOrder(id, viewer.id);
  if (!o) notFound();
  const method =
    o.paymentMethod === "bkash" || o.paymentMethod === "nagad" || o.paymentMethod === "cod"
      ? o.paymentMethod
      : null;

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href={localeHref(locale, orderPath(id))}
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-card ps-3 pe-4 text-sm font-medium text-foreground/80 shadow-(--shadow-control) ring-1 ring-foreground/8 transition-colors duration-(--motion-fast) hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ArrowLeft aria-hidden="true" className="size-4 rtl:rotate-180" />
          {t("invoice.back")}
        </Link>
        <PrintButton label={t("invoice.print")} />
      </div>
      <InvoiceSheet
        order={o}
        locale={locale}
        t={t}
        fmt={fmt}
        payment={method ? <WalletMark method={method} label={t(`pay.method.${method}`)} /> : undefined}
      />
    </div>
  );
}

export default function InvoicePage({ params }: PageProps<"/[locale]/account/orders/[id]/invoice">) {
  return (
    <Private rows={6}>
      <Invoice params={params} />
    </Private>
  );
}
