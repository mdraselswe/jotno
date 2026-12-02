"use client";

import { ArrowRightLeft, Hand, Hourglass, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useLocale, useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { handOff, quickToChat, refundNow, switchVet, waitLonger } from "../server/switch-actions";

/** Re-reads the page at a moment (when the owner may start switching vets). */
export function RefreshAt({ at }: { at: string }) {
  const router = useRouter();
  useEffect(() => {
    const wait = Date.parse(at) - Date.now();
    if (!(wait > 0) || wait > 3 * 3_600_000) return;
    const id = window.setTimeout(() => router.refresh(), wait + 1_000);
    return () => window.clearTimeout(id);
  }, [at, router]);
  return null;
}

export interface SwitchOption {
  id: string;
  name: string;
  clinicName: string | null;
  photoUrl: string | null;
  feeLabel: string;
  /** "Pay ৳100 more", "৳50 comes back", "No extra to pay". */
  deltaLabel: string;
  /** Costs nothing more (starts at once). */
  free: boolean;
  /** "Suggested by Dr …". */
  suggestedLabel: string | null;
  rating: number | null;
}

/** What the money is moving from: a chat with no reply, or an unanswered quick-help question. */
export type SwitchTarget = { kind: "chat" | "quick"; id: string };

/** Owner: pick an online vet for this chat (the money moves with it). */
export function SwitchVetList({ target, options }: { target: SwitchTarget; options: SwitchOption[] }) {
  const t = useT();
  const locale = useLocale();
  const [pending, start] = useTransition();
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <ul className="grid gap-2">
      {options.map((o) => (
        <li
          key={o.id}
          className="flex flex-wrap items-center gap-3 rounded-(--radius-xl) bg-card px-3 py-2.5"
        >
          <Avatar className="size-10">
            {o.photoUrl ? <AvatarImage src={o.photoUrl} alt="" /> : null}
            <AvatarFallback>{o.name.slice(0, 1)}</AvatarFallback>
          </Avatar>
          <div className="grid min-w-0 flex-1 gap-0.5">
            <p className="truncate font-semibold">
              {o.name}
              {o.clinicName ? (
                <span className="font-normal text-muted-foreground"> · {o.clinicName}</span>
              ) : null}
            </p>
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
              <span>{o.feeLabel}</span>
              <span aria-hidden="true">·</span>
              <span className={cn("font-medium", o.free ? "text-foreground" : "text-foreground/80")}>
                {o.deltaLabel}
              </span>
              {o.rating !== null ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>★ {o.rating}</span>
                </>
              ) : null}
            </p>
            {o.suggestedLabel ? (
              <p className="flex items-center gap-1 text-xs font-medium text-primary">
                <Sparkles aria-hidden="true" className="size-3.5" />
                {o.suggestedLabel}
              </p>
            ) : null}
          </div>
          <Button
            type="button"
            size="sm"
            variant={o.free ? "brand" : "outline"}
            disabled={pending}
            aria-busy={pending && picked === o.id}
            onClick={() => {
              setPicked(o.id);
              start(async () => {
                const r =
                  target.kind === "quick"
                    ? await quickToChat(locale, target.id, o.id)
                    : await switchVet(locale, target.id, o.id);
                // Success redirects (to the new chat or the payment).
                if (r && !r.ok) toast.error(t(r.error));
              });
            }}
          >
            {pending && picked === o.id ? (
              <Loader2 aria-hidden="true" className="animate-spin" />
            ) : (
              <ArrowRightLeft aria-hidden="true" />
            )}
            {t("switch.choose")}
            <span className="sr-only"> {o.name}</span>
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** Owner: "I'll wait longer for this vet" (the automatic refund moves an hour later). */
export function WaitLongerButton({ consultId }: { consultId: string }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="w-fit"
      disabled={pending}
      aria-busy={pending}
      onClick={() =>
        start(async () => {
          const r = await waitLonger(locale, consultId);
          if (!r.ok) {
            toast.error(t(r.error));
            return;
          }
          toast.success(t("switch.waitedToast"));
          router.refresh();
        })
      }
    >
      {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Hourglass aria-hidden="true" />}
      {t("switch.waitMore")}
    </Button>
  );
}

/** Owner: close the chat and get all the money back now. */
export function RefundNowButton({ consultId, amountLabel }: { consultId: string; amountLabel: string }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button type="button" variant="outline" size="sm" className="w-fit">
            <RotateCcw aria-hidden="true" />
            {t("switch.refund")}
          </Button>
        }
      />
      <DialogContent className="gap-5 rounded-(--radius-2xl) p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading text-lg font-bold tracking-tight">
            {t("switch.refundTitle")}
          </DialogTitle>
          <DialogDescription>{t("switch.refundBody", { amount: amountLabel })}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:flex-row sm:justify-end">
          <DialogClose render={<Button variant="outline">{t("switch.keep")}</Button>} />
          <Button
            variant="destructive"
            disabled={pending}
            aria-busy={pending}
            onClick={() =>
              start(async () => {
                const r = await refundNow(locale, consultId);
                if (!r.ok) {
                  toast.error(t(r.error));
                  return;
                }
                toast.success(t("switch.refundedToast"));
                setOpen(false);
                router.refresh();
              })
            }
          >
            {pending ? (
              <Loader2 aria-hidden="true" className="animate-spin" />
            ) : (
              <RotateCcw aria-hidden="true" />
            )}
            {t("switch.refund")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Vet, before replying: "I can't take this now", with optional suggestions. */
export function HandOffButton({
  consultId,
  candidates,
}: {
  consultId: string;
  candidates: { id: string; name: string; feeLabel: string }[];
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picks, setPicks] = useState<string[]>([]);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button type="button" variant="outline" size="sm" className="w-fit">
            <Hand aria-hidden="true" />
            {t("switch.cant")}
          </Button>
        }
      />
      <DialogContent className="gap-5 rounded-(--radius-2xl) p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading text-lg font-bold tracking-tight">
            {t("switch.cantTitle")}
          </DialogTitle>
          <DialogDescription>{t("switch.cantBody")}</DialogDescription>
        </DialogHeader>
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-semibold">{t("switch.suggest")}</legend>
          {candidates.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("switch.none")}</p>
          ) : (
            candidates.map((c) => {
              const on = picks.includes(c.id);
              return (
                <label
                  key={c.id}
                  className="flex items-center gap-3 rounded-(--radius-lg) px-2 py-1.5 text-sm hover:bg-muted"
                >
                  <Checkbox
                    checked={on}
                    disabled={!on && picks.length >= 3}
                    onCheckedChange={(v) =>
                      setPicks((list) =>
                        v === true ? [...list, c.id].slice(0, 3) : list.filter((x) => x !== c.id),
                      )
                    }
                    aria-labelledby={`handoff-${c.id}`}
                  />
                  <span id={`handoff-${c.id}`} className="min-w-0 flex-1 truncate font-medium">
                    {c.name}
                  </span>
                  <span className="text-muted-foreground">{c.feeLabel}</span>
                </label>
              );
            })
          )}
        </fieldset>
        <DialogFooter className="gap-2 sm:flex-row sm:justify-end">
          <DialogClose render={<Button variant="outline">{t("switch.keepIt")}</Button>} />
          <Button
            variant="destructive"
            disabled={pending}
            aria-busy={pending}
            onClick={() =>
              start(async () => {
                const r = await handOff(locale, consultId, picks);
                if (!r.ok) {
                  toast.error(t(r.error));
                  return;
                }
                toast.success(t("switch.handedOffToast"));
                setOpen(false);
                router.refresh();
              })
            }
          >
            {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Hand aria-hidden="true" />}
            {t("switch.handOff")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
