"use client";

import { Loader2, Plus, TicketPercent } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { useLocale, useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { createVetCoupon, setVetCouponActive } from "../server/coupon-actions";

/** Vet: make a discount code for their own chats (it comes out of their share). */
export function NewCouponForm({
  owners,
  maxPercent,
  maxDays,
  maxUses,
  example,
}: {
  /** "Your ৳400 chat with 20% off…" worked out on the vet's own fee. */
  example: string;
  /** Owners who chatted with this vet: a code may be for one of them only. */
  owners: { id: string; name: string }[];
  maxPercent: number;
  maxDays: number;
  maxUses: number;
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const id = useId();
  const [code, setCode] = useState("");
  const [kind, setKind] = useState<"percent" | "amount">("percent");
  const [value, setValue] = useState("10");
  const [days, setDays] = useState("14");
  const [uses, setUses] = useState("20");
  const [ownerId, setOwnerId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await createVetCoupon(locale, {
        code,
        kind,
        value: Number(value),
        days: Number(days),
        maxUses: Number(uses),
        ownerId: ownerId || null,
      });
      if (!r.ok) {
        setError(t(r.error, { percent: maxPercent, days: maxDays, uses: maxUses }));
        return;
      }
      toast.success(t("coupon.made"));
      setCode("");
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-code`}>{t("coupon.code")}</Label>
          <Input
            id={`${id}-code`}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            maxLength={16}
            autoComplete="off"
            placeholder="EID20"
            aria-describedby={`${id}-code-hint`}
            required
          />
          <p id={`${id}-code-hint`} className="text-xs text-muted-foreground">
            {t("coupon.codeHint")}
          </p>
        </div>
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">{t("coupon.kind")}</legend>
          <div className="flex gap-2">
            {(["percent", "amount"] as const).map((k) => (
              <Button
                key={k}
                type="button"
                size="sm"
                variant={kind === k ? "brand" : "outline"}
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
              >
                {t(k === "percent" ? "coupon.kindPercent" : "coupon.kindAmount")}
              </Button>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-value`}>
            {t(kind === "percent" ? "coupon.valuePercent" : "coupon.valueAmount")}
          </Label>
          <Input
            id={`${id}-value`}
            type="number"
            inputMode="numeric"
            min={1}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            required
          />
          <p className="text-xs text-muted-foreground">{t("coupon.valueHint", { percent: maxPercent })}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-days`}>{t("coupon.days")}</Label>
            <Input
              id={`${id}-days`}
              type="number"
              inputMode="numeric"
              min={1}
              max={maxDays}
              value={days}
              onChange={(e) => setDays(e.target.value)}
              required
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-uses`}>{t("coupon.uses")}</Label>
            <Input
              id={`${id}-uses`}
              type="number"
              inputMode="numeric"
              min={1}
              max={maxUses}
              value={uses}
              onChange={(e) => setUses(e.target.value)}
              required
            />
          </div>
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor={`${id}-owner`}>{t("coupon.who")}</Label>
          <NativeSelect id={`${id}-owner`} value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
            <option value="">{t("coupon.whoAnyone")}</option>
            {owners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      <p className="rounded-(--radius-lg) bg-muted/60 px-3 py-2 text-xs text-pretty text-muted-foreground">
        {example}
      </p>
      {error ? (
        <p
          role="alert"
          className="rounded-(--radius-lg) bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
      <Button
        type="submit"
        variant="brand"
        className="w-fit"
        disabled={pending || code.length < 3}
        aria-busy={pending}
      >
        {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Plus aria-hidden="true" />}
        {t("coupon.make")}
      </Button>
    </form>
  );
}

/** Vet: stop a code (or start it again). */
export function CouponActiveButton({
  couponId,
  active,
  code,
}: {
  couponId: string;
  active: boolean;
  code: string;
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={pending}
      aria-busy={pending}
      className={cn(!active && "text-primary")}
      onClick={() =>
        start(async () => {
          const r = await setVetCouponActive(locale, couponId, !active);
          if (!r.ok) toast.error(t(r.error));
          else router.refresh();
        })
      }
    >
      {pending ? (
        <Loader2 aria-hidden="true" className="animate-spin" />
      ) : (
        <TicketPercent aria-hidden="true" />
      )}
      {t(active ? "coupon.stop" : "coupon.resume")}
      <span className="sr-only"> {code}</span>
    </Button>
  );
}
