import "server-only";
import { ArrowRightLeft, Clock, ShieldCheck } from "lucide-react";
import { ButtonLink } from "@/components/ui/button-link";
import { business } from "@/config";
import { chatPath } from "@/config/routes";
import { orderChoices, transferMoney } from "@/features/payments";
import { switchCandidates } from "@/features/payments/server";
import { getFormatter, getT } from "@/i18n/server";
import { usesGateway } from "@/infrastructure/payments";
import { mediaUrl } from "@/infrastructure/storage";
import { localeHref } from "@/lib/locale-href";
import { taka } from "@/lib/money";
import { HandOffButton, RefundNowButton, SwitchVetList, type SwitchOption } from "../components/switch-vet";

/**
 * Owner, no reply yet (after the wait, or the vet said they can't): keep
 * waiting, move the chat to a vet online now, or take the money back. The
 * owner always chooses; nothing moves until they do.
 */
export async function SwitchVetPanel({
  consultId,
  ownerId,
  providerId,
  vetName,
  paid,
  openedAt,
  handoffAt,
  handoffTo,
}: {
  consultId: string;
  ownerId: string;
  providerId: string;
  vetName: string;
  paid: number;
  openedAt: Date;
  handoffAt: Date | null;
  handoffTo: string[];
}) {
  const [t, fmt] = await Promise.all([getT(), getFormatter()]);
  const vets = orderChoices(
    await switchCandidates({ ownerId, exceptProviderId: providerId, suggested: handoffTo }),
    paid,
    handoffTo,
  ).slice(0, 6);
  const options: SwitchOption[] = vets.map((v) => {
    const { due, back } = transferMoney(paid, v.fee);
    return {
      id: v.id,
      name: v.displayName,
      clinicName: v.clinicName,
      photoUrl: mediaUrl(v.photoPath),
      feeLabel: taka(fmt, v.fee),
      deltaLabel:
        due > 0
          ? t("switch.due", { amount: taka(fmt, due) })
          : back > 0
            ? t("switch.back", { amount: taka(fmt, back) })
            : t("switch.same"),
      free: due === 0,
      suggestedLabel: v.suggested ? t("switch.suggested", { name: vetName }) : null,
      rating: v.rating,
    };
  });
  const refundBy = new Date(openedAt.getTime() + business.consult.replyWindowMinutes * 60_000);
  const anyDue = options.some((o) => !o.free);

  return (
    <section
      aria-labelledby="switch-h"
      className="mb-4 grid gap-4 rounded-(--radius-2xl) bg-warning/8 p-4 ring-1 ring-warning/20"
    >
      <div className="grid gap-1">
        <h2 id="switch-h" className="flex items-center gap-2 font-heading text-base font-bold">
          <ArrowRightLeft aria-hidden="true" className="size-4 text-primary" />
          {handoffAt ? t("switch.titleHandoff", { name: vetName }) : t("switch.title")}
        </h2>
        <p className="text-sm text-pretty text-muted-foreground">{t("switch.intro")}</p>
      </div>
      <p className="flex items-start gap-2 text-sm">
        <Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <span>
          <span className="font-semibold">{t("switch.wait")}: </span>
          {t("switch.waitNote", {
            time: fmt.date(refundBy, { timeStyle: "short" }),
          })}
        </span>
      </p>
      <div className="grid gap-2">
        <h3 className="text-sm font-semibold">{t("switch.other")}</h3>
        {options.length > 0 ? (
          <SwitchVetList consultId={consultId} options={options} />
        ) : (
          <p className="text-sm text-muted-foreground">{t("switch.none")}</p>
        )}
        {anyDue && !usesGateway() ? (
          <p className="text-xs text-muted-foreground">{t("switch.dueNote")}</p>
        ) : null}
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0" />
          {t("switch.privacy")}
        </p>
      </div>
      <RefundNowButton consultId={consultId} amountLabel={taka(fmt, paid)} />
    </section>
  );
}

/** Vet, before the first reply: "I can't take this now" with online vets to suggest. */
export async function HandOffAction({
  consultId,
  ownerId,
  providerId,
}: {
  consultId: string;
  ownerId: string;
  providerId: string;
}) {
  const fmt = await getFormatter();
  const vets = await switchCandidates({ ownerId, exceptProviderId: providerId });
  return (
    <div className="mb-4">
      <HandOffButton
        consultId={consultId}
        candidates={vets
          .slice(0, 8)
          .map((v) => ({ id: v.id, name: v.displayName, feeLabel: taka(fmt, v.fee) }))}
      />
    </div>
  );
}

/** The chat moved to another vet: the owner opens the new one; its old vet just sees that it moved. */
export async function MovedNotice({
  role,
  movedTo,
  locale,
}: {
  role: "owner" | "vet" | "admin";
  movedTo: { id: string; vetName: string } | null;
  locale: string;
}) {
  const t = await getT();
  return (
    <div className="mb-4 grid gap-3 rounded-(--radius-2xl) bg-info/8 p-4 text-sm ring-1 ring-info/20">
      <p className="flex items-center gap-2 font-semibold">
        <ArrowRightLeft aria-hidden="true" className="size-4 text-info" />
        {role === "owner" && movedTo
          ? t("switch.movedNotice", { name: movedTo.vetName })
          : t("switch.movedVet")}
      </p>
      {role === "owner" && movedTo ? (
        <ButtonLink href={localeHref(locale, chatPath(movedTo.id))} size="sm" className="w-fit">
          {t("switch.openNew")}
        </ButtonLink>
      ) : null}
    </div>
  );
}
