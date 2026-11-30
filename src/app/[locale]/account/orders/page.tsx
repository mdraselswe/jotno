import { ChevronRight, Package, ShoppingBag, Wallet } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/layout/app-ui";
import { Private, PrivateHeading } from "@/components/layout/private-page";
import { ButtonLink } from "@/components/ui/button-link";
import { orderPath, ROUTES } from "@/config/routes";
import { requireViewer } from "@/features/auth/server";
import { OrderStatusBadge, ProductThumb } from "@/features/shop";
import { myOrders, productThumbs } from "@/features/shop/server";
import { plural } from "@/i18n";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";
import { taka } from "@/lib/money";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("account.orders"), robots: { index: false } };
}

async function Orders() {
  const locale = await getLocale();
  const t = await getT();
  const fmt = await getFormatter();
  const viewer = await requireViewer(locale, localeHref(locale, ROUTES.orders));
  const orders = await myOrders(viewer.id);
  // Photos for the first items of each order (every one looked up, hidden products too).
  const products = await productThumbs(
    orders.flatMap((o) => o.items.slice(0, 3).flatMap((i) => (i.productId ? [i.productId] : []))),
  );
  const photo = (id: string | null) => (id ? products.get(id) : undefined);

  return (
    <div className="grid gap-6">
      <PrivateHeading
        title={t("account.orders")}
        sub={t("shopui.ordersSub")}
        icon={Package}
        action={
          orders.length > 0 ? (
            // Same header action as the other account lists: one blue pill, full width on phones.
            <ButtonLink href={localeHref(locale, ROUTES.shop)} variant="brand" className="max-sm:w-full">
              <ShoppingBag aria-hidden="true" />
              {t("shop.browse")}
            </ButtonLink>
          ) : null
        }
      />
      {orders.length === 0 ? (
        <EmptyState
          icon={Package}
          title={t("shop.noOrders")}
          body={t("shopui.noOrdersSub")}
          action={
            <ButtonLink href={localeHref(locale, ROUTES.shop)} variant="brand">
              <ShoppingBag aria-hidden="true" />
              {t("shop.browse")}
            </ButtonLink>
          }
        />
      ) : (
        // Two columns of order cards on wide screens instead of 1000px-wide rows.
        <ul className="grid gap-2.5 xl:grid-cols-2 xl:gap-3">
          {orders.map((o) => {
            const count = o.items.reduce((n, i) => n + i.qty, 0);
            const first = o.items[0];
            const more = o.items.length - 1;
            const toPay = o.status === "pending_payment";
            return (
              <li key={o.id}>
                <Link
                  href={localeHref(locale, orderPath(o.id))}
                  className="group grid press gap-3 rounded-(--radius-3xl) bg-card p-4 shadow-(--shadow-card) transition-[box-shadow,scale] duration-(--motion-base) ease-(--ease-ui) hover:shadow-(--shadow-card-hover) focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:p-5"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-heading text-base font-bold">
                      {t("shop.orderNo", { n: o.number })}
                    </span>
                    <OrderStatusBadge status={o.status} t={t} />
                    <span className="ms-auto text-xs text-muted-foreground">{fmt.date(o.createdAt)}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="flex shrink-0 -space-x-3">
                      {o.items.slice(0, 3).map((i) => {
                        const p = photo(i.productId);
                        return (
                          <ProductThumb
                            key={i.id}
                            imageUrl={p?.imageUrl ?? null}
                            category={p?.category ?? ""}
                            className="size-12 rounded-(--radius-xl) ring-2 ring-card"
                          />
                        );
                      })}
                    </span>
                    <span className="grid min-w-0 flex-1 gap-0.5">
                      <span className="truncate text-sm font-medium">
                        {first?.name}
                        {more > 0 ? (
                          <span className="text-muted-foreground">
                            {" "}
                            {t("shopui.andMore", { n: fmt.number(more) })}
                          </span>
                        ) : null}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t(plural(locale, count, "shopui.itemsCountOne", "shopui.itemsCount"), {
                          n: fmt.number(count),
                        })}
                      </span>
                    </span>
                    <span className="grid justify-items-end gap-0.5">
                      <span className="font-heading text-lg leading-tight font-bold tabular-nums">
                        {taka(fmt, o.total)}
                      </span>
                      {toPay ? (
                        <span className="flex items-center gap-1 text-xs font-semibold text-primary">
                          <Wallet aria-hidden="true" className="size-3.5" />
                          {t("shop.payNow")}
                        </span>
                      ) : null}
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      className="size-5 shrink-0 text-muted-foreground transition-transform duration-(--motion-fast) group-hover:translate-x-0.5"
                    />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Private>
      <Orders />
    </Private>
  );
}
