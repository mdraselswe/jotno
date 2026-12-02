import "server-only";
import { ArrowRightLeft, Clock, ShieldCheck } from "lucide-react";
import { ButtonLink } from "@/components/ui/button-link";
import { business } from "@/config";
import { chatPath } from "@/config/routes";
import { orderChoices, transferMoney } from "@/features/payments";
import { switchCandidates, type SwitchChoice } from "@/features/payments/server";
import { getFormatter, getT } from "@/i18n/server";
import { usesGateway } from "@/infrastructure/payments";
import { mediaUrl } from "@/infrastructure/storage";
import { localeHref } from "@/lib/locale-href";
import { taka } from "@/lib/money";
import {
  HandOffButton,
  RefundNowButton,
  SwitchVetList,
  WaitLongerButton,
  type SwitchOption,
} from "../components/switch-vet";
import { nextWait, refundDeadline } from "../rules";

type T = Awaited<ReturnType<typeof getT>>;
type Fmt = Awaited<ReturnType<typeof getFormatter>>;

/** One vet to pick, with what it costs compared with what was paid. */
function optionFor(v: SwitchChoice, paid: number, t: T, fmt: Fmt, firstVet: string | null): SwitchOption {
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
    suggestedLabel: v.suggested && firstVet ? t("switch.suggested", { name: firstVet }) : null,
    rating: v.rating,
  };
}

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
  refundAfter = null,
}: {
  consultId: string;
  ownerId: string;
  providerId: string;
  vetName: string;
  paid: number;
  openedAt: Date;
  handoffAt: Date | null;
  handoffTo: string[];
  /** The owner already chose to wait longer (the refund moved to then). */
  refundAfter?: Date | null;
}) {
  const [t, fmt] = await Promise.all([getT(), getFormatter()]);
  const vets = orderChoices(
    await switchCandidates({ ownerId, exceptProviderId: providerId, suggested: handoffTo }),
    paid,
    handoffTo,
  ).slice(0, 6);
  const options = vets.map((v) => optionFor(v, paid, t, fmt, vetName));
  const refundBy = refundDeadline({ openedAt, refundAfter }, business.consult.replyWindowMinutes) ?? openedAt;
  // The vet said they can't: waiting longer for them makes no sense.
  const canWait =
    nextWait(
      {
        status: "active",
        kind: "full",
        openedAt,
        refundAfter,
        handoffAt,
        firstReplyAt: null,
        closesAt: null,
      },
      new Date(),
      business.consult,
    ) !== null;
  const anyDue = options.some((o) => !o.free);

  return (
    <section aria-labelledby="switch-h" className="mb-4 grid gap-4 rounded-(--radius-2xl) bg-soft-amber p-4">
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
      {canWait ? (
        <div className="grid gap-1.5 ps-6">
          <WaitLongerButton consultId={consultId} />
          <p className="text-xs text-pretty text-muted-foreground">{t("switch.waitMoreHint")}</p>
        </div>
      ) : null}
      <div className="grid gap-2">
        <h3 className="text-sm font-semibold">{t("switch.other")}</h3>
        {options.length > 0 ? (
          <SwitchVetList target={{ kind: "chat", id: consultId }} options={options} />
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

/**
 * Owner, a quick-help question nobody has taken yet: what they paid counts
 * toward a full chat with a vet online now (only the rest is paid), or they
 * keep waiting. Taken by a vet first, nothing moves and the extra goes back.
 */
export async function QuickToChatPanel({
  requestId,
  ownerId,
  paid,
}: {
  requestId: string;
  ownerId: string;
  paid: number;
}) {
  const [t, fmt] = await Promise.all([getT(), getFormatter()]);
  const vets = orderChoices(await switchCandidates({ ownerId }), paid).slice(0, 6);
  const options = vets.map((v) => optionFor(v, paid, t, fmt, null));
  return (
    <section aria-labelledby="quick-move-h" className="grid gap-4 rounded-(--radius-2xl) bg-soft-amber p-4">
      <div className="grid gap-1">
        <h2 id="quick-move-h" className="flex items-center gap-2 font-heading text-base font-bold">
          <ArrowRightLeft aria-hidden="true" className="size-4 text-primary" />
          {t("quick.convertTitle")}
        </h2>
        <p className="text-sm text-pretty text-muted-foreground">
          {t("quick.convertBody", { fee: taka(fmt, paid) })}
        </p>
      </div>
      {options.length > 0 ? (
        <SwitchVetList target={{ kind: "quick", id: requestId }} options={options} />
      ) : (
        <p className="text-sm text-muted-foreground">{t("switch.none")}</p>
      )}
      {options.some((o) => !o.free) && !usesGateway() ? (
        <p className="text-xs text-muted-foreground">{t("switch.dueNote")}</p>
      ) : null}
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0" />
        {t("quick.convertPrivacy")}
      </p>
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
    <div className="mb-4 grid gap-3 rounded-(--radius-2xl) bg-soft-blue p-4 text-sm">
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
