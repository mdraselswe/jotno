import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { DocLabel, DocSheet, DocStrip } from "@/components/layout/doc-sheet";
import { districtName } from "@/content/places";
import type { Formatter, Translate } from "@/i18n";
import { taka } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { OrderStatus } from "../status";

export interface InvoiceOrder {
  number: number;
  createdAt: Date;
  status: OrderStatus;
  subtotal: number;
  discount: number;
  couponCode: string | null;
  deliveryFee: number;
  total: number;
  paymentMethod: string | null;
  name: string;
  phone: string;
  address: string;
  districtId: number | null;
  note: string | null;
  items: readonly { id: string; name: string; price: number; qty: number }[];
}

const SETTLED: readonly OrderStatus[] = ["paid", "processing", "shipped", "delivered"];

/** Where the money stands, as the stamp on the invoice says it. */
export function invoiceStanding(o: Pick<InvoiceOrder, "status" | "paymentMethod">) {
  if (o.status === "cancelled") return "cancelled" as const;
  if (o.paymentMethod === "cod") return o.status === "delivered" ? ("paid" as const) : ("cod" as const);
  return SETTLED.includes(o.status) ? ("paid" as const) : ("due" as const);
}

const STAMP = {
  paid: "border-success text-success",
  due: "border-warning text-warning",
  cod: "border-info text-info",
  cancelled: "border-destructive text-destructive",
} as const;

/**
 * The shop invoice: letterhead, bill-to, the lines as a table, totals and a
 * paid / due stamp, on the shared document sheet. Prints on one A4 page for
 * a usual order. Server-safe; the page around it adds the print button.
 */
export function InvoiceSheet({
  order: o,
  locale,
  t,
  fmt,
  payment,
}: {
  order: InvoiceOrder;
  locale: string;
  t: Translate;
  fmt: Formatter;
  /** How it was paid (a wallet mark), shown in the totals. */
  payment?: ReactNode;
}) {
  const standing = invoiceStanding(o);
  // Points (and anything else the total took off) that aren't a coupon discount.
  const other = o.subtotal - o.discount + o.deliveryFee - o.total;
  const place = [o.address, districtName(o.districtId, locale)].filter(Boolean).join(", ");
  return (
    <DocSheet
      kind={t("shopAdmin.invoice")}
      meta={[
        { label: t("invoice.no"), value: `#${fmt.number(o.number, { useGrouping: false })}` },
        { label: t("invoice.date"), value: fmt.date(o.createdAt, { dateStyle: "long" }) },
      ]}
      head={
        <>
          <Logo locale={locale} className="[&_svg]:size-9 [&>span:last-child]:text-2xl" />
          <p className="text-sm text-muted-foreground">{t("invoice.seller")}</p>
        </>
      }
      strip={
        <DocStrip
          items={[
            { label: t("invoice.billTo"), value: o.name },
            { label: t("invoice.phone"), value: <span className="tabular-nums">{o.phone}</span> },
            { label: t("invoice.address"), value: place },
          ]}
        />
      }
      footer={t("invoice.thanks")}
      docRef={`${t("invoice.no")} #${fmt.number(o.number, { useGrouping: false })}`}
    >
      <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0 paper:mx-0 paper:overflow-visible paper:px-0">
        <table className="w-full min-w-[18rem] text-sm">
          <caption className="sr-only">{t("shopAdmin.items")}</caption>
          <thead>
            <tr className="border-y-2 border-foreground/70 bg-muted/50 text-xs text-muted-foreground paper:bg-transparent">
              <th scope="col" className="w-8 py-2.5 ps-3 text-start font-semibold">
                #
              </th>
              <th scope="col" className="py-2.5 pe-3 text-start font-semibold">
                {t("invoice.item")}
              </th>
              <th scope="col" className="py-2.5 pe-3 text-end font-semibold">
                {t("shopAdmin.qty")}
              </th>
              <th
                scope="col"
                className="hidden py-2.5 pe-3 text-end font-semibold sm:table-cell paper:table-cell"
              >
                {t("invoice.unit")}
              </th>
              <th scope="col" className="py-2.5 pe-3 text-end font-semibold">
                {t("invoice.amount")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {o.items.map((i, n) => (
              <tr key={i.id} data-doc-block>
                <td className="py-3 ps-3 text-muted-foreground tabular-nums">{fmt.number(n + 1)}</td>
                <td className="py-3 pe-3 font-medium">{i.name}</td>
                <td className="py-3 pe-3 text-end tabular-nums">{fmt.number(i.qty)}</td>
                <td className="hidden py-3 pe-3 text-end whitespace-nowrap tabular-nums sm:table-cell paper:table-cell">
                  {taka(fmt, i.price)}
                </td>
                <td className="py-3 pe-3 text-end font-semibold whitespace-nowrap tabular-nums">
                  {taka(fmt, i.price * i.qty)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Note, stamp and totals stay together on the last page. */}
      <div
        data-doc-block
        className="flex break-inside-avoid flex-wrap items-start justify-between gap-6 paper:flex-nowrap"
      >
        <div className="grid max-w-sm min-w-0 flex-1 basis-56 content-start justify-items-start gap-4 text-sm">
          <p
            className={cn(
              "-rotate-3 rounded-(--radius-md) border-2 px-3 py-1 font-heading text-sm font-bold tracking-wider uppercase",
              STAMP[standing],
            )}
          >
            {t(`invoice.status.${standing}`)}
          </p>
          {o.note ? (
            <div className="grid gap-1">
              <DocLabel>{t("invoice.note")}</DocLabel>
              <p className="text-pretty text-muted-foreground">“{o.note}”</p>
            </div>
          ) : null}
        </div>
        <dl className="grid w-full max-w-xs gap-1.5 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{t("shop.subtotal")}</dt>
            <dd className="tabular-nums">{taka(fmt, o.subtotal)}</dd>
          </div>
          {o.discount > 0 ? (
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">
                {t("shop.discount")} {o.couponCode ? `(${o.couponCode})` : ""}
              </dt>
              <dd className="tabular-nums">−{taka(fmt, o.discount)}</dd>
            </div>
          ) : null}
          {other > 0 ? (
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{t("invoice.points")}</dt>
              <dd className="tabular-nums">−{taka(fmt, other)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{t("shop.deliveryFee")}</dt>
            <dd className="tabular-nums">{taka(fmt, o.deliveryFee)}</dd>
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-3 rounded-(--radius-md) bg-primary/8 px-3 py-2">
            <dt className="font-semibold">{t("shop.total")}</dt>
            <dd className="font-heading text-xl font-bold tabular-nums">{taka(fmt, o.total)}</dd>
          </div>
          {payment ? (
            <div className="flex items-center justify-between gap-3 pt-1">
              <dt className="text-muted-foreground">{t("shop.payBy")}</dt>
              <dd>{payment}</dd>
            </div>
          ) : null}
        </dl>
      </div>
    </DocSheet>
  );
}
