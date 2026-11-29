import "server-only";
import { TicketPercent } from "lucide-react";
import { SectionCard, StatusBadge } from "@/components/layout/app-ui";
import { business } from "@/config";
import { getFormatter, getT } from "@/i18n/server";
import { taka } from "@/lib/money";
import { commissionFor } from "../ledger";
import { couponDiscount } from "../coupon";
import { CouponActiveButton, NewCouponForm } from "../components/vet-coupons";
import { vetCoupons, vetPastOwners } from "./coupons";

/** Read once per request (outside the component body, see lib/time.ts). */
const requestNow = () => new Date();

/**
 * Vet: their own discount codes for chats. The discount comes out of their
 * share; Jotno's commission stays on the full fee.
 */
export async function VetCouponsSection({ providerId, fee }: { providerId: string; fee: number }) {
  if (!business.vetCoupon.enabled) return null;
  const [t, fmt, list, owners] = await Promise.all([
    getT(),
    getFormatter(),
    vetCoupons(providerId),
    vetPastOwners(providerId),
  ]);
  const now = requestNow();
  const policy = business.vetCoupon;
  // A worked example on the vet's own fee (standard commission, 20% off).
  const rate = business.consult.commissionBps;
  const commission = commissionFor(fee, rate);
  const off = Math.min(20, policy.maxBps / 100);
  const cut = couponDiscount(fee, commission, { kind: "percent", value: off * 100 }, policy);
  const example = t("coupon.whoPays", {
    fee: taka(fmt, fee),
    off: fmt.number(off),
    pay: taka(fmt, fee - cut),
    rate: fmt.number(rate / 100),
    commission: taka(fmt, commission),
    earn: taka(fmt, fee - cut - commission),
  });
  return (
    <SectionCard
      title={t("coupon.title")}
      description={t("coupon.sub", { percent: policy.maxBps / 100 })}
      icon={TicketPercent}
      bodyClassName="grid gap-5"
    >
      <NewCouponForm
        owners={owners.map((o) => ({ id: o.id, name: o.name ?? t("coupon.owner") }))}
        maxPercent={policy.maxBps / 100}
        maxDays={policy.maxDays}
        maxUses={policy.maxUses}
        example={example}
      />
      {list.length > 0 ? (
        <section aria-labelledby="coupon-list-h" className="grid gap-2">
          <h3 id="coupon-list-h" className="text-sm font-semibold">
            {t("coupon.yours")}
          </h3>
          <ul className="grid gap-2">
            {list.map(({ c, ownerName, paidChats }) => {
              const live = c.active && c.expiresAt > now && c.uses < c.maxUses;
              return (
                <li
                  key={c.id}
                  className="flex flex-wrap items-center gap-3 rounded-(--radius-xl) bg-muted/40 px-3 py-2.5 ring-1 ring-foreground/6"
                >
                  <div className="grid min-w-0 flex-1 gap-0.5">
                    <p className="flex flex-wrap items-center gap-2 font-mono font-semibold">
                      {c.code}
                      <StatusBadge tone={live ? "success" : "neutral"}>
                        {t(
                          live
                            ? "coupon.live"
                            : !c.active
                              ? "coupon.stopped"
                              : c.expiresAt <= now
                                ? "coupon.ended"
                                : "coupon.usedUpShort",
                        )}
                      </StatusBadge>
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {c.kind === "percent"
                        ? t("coupon.offPercent", { n: fmt.number(c.value / 100) })
                        : t("coupon.offAmount", { amount: taka(fmt, c.value) })}
                      {" · "}
                      {t("coupon.usedOf", { n: c.uses, max: c.maxUses })}
                      {" · "}
                      {t("coupon.until", { date: fmt.date(c.expiresAt, { dateStyle: "medium" }) })}
                      {ownerName ? ` · ${t("coupon.onlyFor", { name: ownerName })}` : ""}
                      {paidChats > 0 ? ` · ${t("coupon.paidChats", { n: paidChats })}` : ""}
                    </p>
                  </div>
                  {c.expiresAt > now ? (
                    <CouponActiveButton couponId={c.id} active={c.active} code={c.code} />
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </SectionCard>
  );
}
