import { Siren } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { breedName, speciesName } from "@/content/places";
import { business, site } from "@/config";
import { adminConsultPath, chatPath, ROUTES, vetPath } from "@/config/routes";
import { requireViewer } from "@/features/auth/server";
import {
  canFollowUp,
  canWriteRx,
  ChatRoom,
  chatDayKey,
  mayAskFollowUp,
  mayHandOff,
  maySwitch,
  refundDeadline,
  RefreshAt,
  RequestFollowUpButton,
  ReviewForm,
} from "@/features/consults";
import {
  consultStartedAt,
  FollowUpCta,
  followUpsOf,
  getConsult,
  HandOffAction,
  MovedNotice,
  pastVisits,
  PastVisitsList,
  PreviousChatCard,
  previousRxForVet,
  rxForVet,
  SharedRxList,
  SwitchVetPanel,
  VetGoneNotice,
  WhileYouWait,
} from "@/features/consults/server";
import { UpgradeQuickButton } from "@/features/quick";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("nav.chat"), robots: { index: false } };
}

async function Chat({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const locale = await getLocale();
  const t = await getT();
  const fmt = await getFormatter();
  const viewer = await requireViewer(locale, localeHref(locale, chatPath(id)));
  const c = await getConsult(id, viewer);
  if (!c) {
    // The team reads a conversation only after giving a reason (logged):
    // without a current read grant getConsult returns nothing, so send an
    // admin to the consult's admin page, where they can give one.
    if (viewer.role === "admin" && /^[0-9a-f-]{36}$/.test(id))
      redirect(localeHref(locale, adminConsultPath(id)) as never);
    notFound();
  }

  const now = new Date();
  const isVet = c.role === "vet";
  const participant = c.role !== "admin";
  // The vet writes the prescription from here while they still may.
  const mayRx = isVet && canWriteRx(c, now);
  // Vet, after an ended chat: ask the owner to book a follow-up (until one is booked).
  const mayAsk =
    isVet && (mayAskFollowUp(c, now, business.consult.followUp.maxDays) || c.followUpAskedAt !== null);
  const [rx, previousRx, visits, parentStartedAt, children] = await Promise.all([
    mayRx ? rxForVet(c.id, viewer.id) : null,
    // A follow-up (or a later visit for the same pet) can start from the last prescription.
    mayRx
      ? previousRxForVet(
          {
            id: c.id,
            providerId: c.vet.id,
            patientId: c.pet?.id ?? null,
            followUpOf: c.followUpOf,
            createdAt: c.createdAt,
          },
          viewer.id,
        )
      : null,
    // The vet's own earlier chats with this owner and pet.
    isVet
      ? pastVisits({ id: c.id, providerId: c.vet.id, ownerId: c.ownerId, patientId: c.pet?.id ?? null })
      : [],
    c.followUpOf ? consultStartedAt(c.followUpOf) : null,
    mayAsk ? followUpsOf(c.id) : [],
  ]);
  const askFollowUp = mayAsk && children.length === 0;
  const followUpAllowed =
    c.role === "owner" &&
    canFollowUp(
      {
        ownerId: c.ownerId,
        providerId: c.vet.id,
        patientId: c.pet?.id ?? null,
        status: c.status,
        firstReplyAt: c.firstReplyAt,
      },
      viewer.id,
    );
  const followable = followUpAllowed && c.vet.verified;
  const back = localeHref(
    locale,
    c.role === "vet" ? ROUTES.vetConsults : c.role === "admin" ? adminConsultPath(c.id) : ROUTES.consults,
  );
  const due =
    c.status === "active" && !c.firstReplyAt ? refundDeadline(c, business.consult.replyWindowMinutes) : null;
  const deadline = due ? due.toISOString() : null;

  // No reply yet: the owner may switch vets or take the money back (after the wait, or
  // at once when the vet says they can't); the vet may say "can't now" until they reply.
  const switchAfter = business.consult.switchAfterMinutes;
  const switchable = c.role === "owner" && maySwitch(c, now, switchAfter);
  const switchFrom =
    c.role === "owner" &&
    !switchable &&
    c.status === "active" &&
    !c.firstReplyAt &&
    c.openedAt &&
    c.kind === "full"
      ? new Date(c.openedAt.getTime() + switchAfter * 60_000).toISOString()
      : null;
  const handOffable = isVet && mayHandOff(c);
  const handedOff = isVet && c.status === "active" && c.handoffAt !== null;

  const quick = c.kind === "quick";
  // Quick help: the owner has a few follow-ups after the vet's answer.
  const followUpsLeft =
    quick && c.openedAt
      ? Math.max(
          0,
          business.quick.ownerMessages -
            c.messages.filter(
              (m) =>
                m.senderId === c.ownerId && new Date(m.createdAt).getTime() > (c.openedAt?.getTime() ?? 0),
            ).length,
        )
      : null;

  const today = chatDayKey(now, site.i18n.timeZone);
  const stateLine =
    c.status === "active" && c.closesAt
      ? t("consult.closesAt", {
          time:
            chatDayKey(c.closesAt, site.i18n.timeZone) === today
              ? fmt.date(c.closesAt, { timeStyle: "short" })
              : fmt.date(c.closesAt, { weekday: "short", hour: "numeric", minute: "2-digit" }),
        })
      : t(`consult.status.${c.status}`);
  const readOnlyReason = !participant
    ? t("chatui.adminBar")
    : handedOff
      ? t("switch.handedOffBar")
      : c.status === "active"
        ? null
        : c.status === "transferred"
          ? t(isVet ? "switch.movedVet" : "consult.status.transferred")
          : c.status === "refunded"
            ? t("chatui.refundedBar")
            : c.status === "pending_payment"
              ? t("chatui.unpaidBar")
              : t("chatui.closedBar");
  const pet = c.pet
    ? [
        c.pet.name,
        speciesName(c.pet.speciesId, locale),
        breedName(c.pet.breedId, locale),
        c.pet.weightGrams ? `${fmt.number(c.pet.weightGrams / 1000)} kg` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : null;

  return (
    <ChatRoom
      consultId={c.id}
      // The admin reads it from the owner's side: owner on the right, vet on the left.
      viewerId={participant ? viewer.id : c.ownerId}
      selfLabel={participant ? undefined : (c.ownerName ?? undefined)}
      role={c.role}
      status={c.status}
      canWrite={c.status === "active" && participant && !handedOff}
      live={participant}
      callable={c.status === "active" && participant && !quick && !handedOff}
      initial={c.messages}
      today={today}
      other={
        isVet
          ? { name: c.ownerName ?? "—", photoUrl: c.ownerPhotoUrl, href: null }
          : {
              name: c.vet.displayName,
              photoUrl: c.vet.photoUrl,
              href: localeHref(locale, vetPath(c.vet.slug)),
            }
      }
      backHref={back}
      stateLine={stateLine}
      details={{ pet, summary: c.summary, notes: isVet ? (c.pet?.notes ?? null) : null }}
      replyDeadline={isVet ? null : deadline}
      canClose={isVet && c.status === "active" && Boolean(c.firstReplyAt)}
      rx={
        mayRx
          ? {
              initial: rx
                ? {
                    diagnosis: rx.diagnosis,
                    items: rx.items.map((i) => ({ ...i, note: i.note ?? "" })),
                    advice: rx.advice ?? "",
                    followUpDays: rx.followUpDays,
                  }
                : null,
              linkedNames: Object.fromEntries(
                (rx?.items ?? []).flatMap((i) => (i.productId ? [[i.productId, i.name]] : [])),
              ),
              previous: previousRx
                ? {
                    date: fmt.date(previousRx.at, { dateStyle: "medium" }),
                    items: previousRx.items.map((i) => ({ ...i, note: i.note ?? "" })),
                  }
                : null,
            }
          : null
      }
      readOnlyReason={readOnlyReason}
      pinnedNote={
        parentStartedAt
          ? t("followup.previousShort", { date: fmt.date(parentStartedAt) })
          : c.transferredFrom
            ? t("switch.fromOther")
            : null
      }
      intro={
        c.followUpOf ? (
          <PreviousChatCard
            parentId={c.followUpOf}
            locale={locale}
            role={c.role}
            otherName={isVet ? (c.ownerName ?? "—") : c.vet.displayName}
          />
        ) : null
      }
      waitingHelp={
        c.role === "owner" && deadline && !quick ? (
          <WhileYouWait locale={locale} districtId={viewer.homeDistrictId} providerId={c.vet.id} />
        ) : null
      }
      history={
        isVet ? (
          <>
            <PastVisitsList visits={visits} locale={locale} />
            {c.shareHistory ? <SharedRxList consultId={c.id} /> : null}
          </>
        ) : null
      }
    >
      {c.status === "transferred" ? <MovedNotice role={c.role} movedTo={c.movedTo} locale={locale} /> : null}
      {switchable && c.openedAt ? (
        <SwitchVetPanel
          consultId={c.id}
          ownerId={c.ownerId}
          providerId={c.vet.id}
          vetName={c.vet.displayName}
          paid={c.paid}
          openedAt={c.openedAt}
          handoffAt={c.handoffAt}
          handoffTo={c.handoffTo}
          refundAfter={c.refundAfter}
        />
      ) : null}
      {switchFrom ? <RefreshAt at={switchFrom} /> : null}
      {handOffable ? <HandOffAction consultId={c.id} ownerId={c.ownerId} providerId={c.vet.id} /> : null}
      {quick ? (
        <div className="mb-4 grid gap-3 rounded-(--radius-2xl) bg-soft-red p-4">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Siren aria-hidden="true" className="size-4 text-destructive" />
            {t("quick.chatBadge")}
          </p>
          <p className="text-sm text-pretty text-muted-foreground">
            {c.role === "owner" && followUpsLeft !== null
              ? t("quick.chatOwnerNote", { n: fmt.number(followUpsLeft) })
              : t("quick.chatVetNote", { n: business.quick.ownerMessages })}
          </p>
          {c.role === "owner" && c.status === "active" ? (
            <div>
              <UpgradeQuickButton consultId={c.id} label={t("quick.upgrade")} />
            </div>
          ) : null}
        </div>
      ) : null}
      {followable ? (
        <FollowUpCta consultId={c.id} vetSlug={c.vet.slug} vetFee={c.vet.consultFee} locale={locale} />
      ) : followUpAllowed ? (
        <VetGoneNotice locale={locale} />
      ) : null}
      {askFollowUp ? <RequestFollowUpButton consultId={c.id} asked={c.followUpAskedAt !== null} /> : null}
      {c.role === "owner" && c.firstReplyAt && c.status !== "refunded" && !c.reviewed ? (
        <ReviewForm consultId={c.id} />
      ) : null}
    </ChatRoom>
  );
}

/** Shaped like the chat: top bar, pinned case, a few bubbles, the message box. */
function ChatSkeleton() {
  return (
    <div role="status" className="flex min-h-0 flex-1 gap-4">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-(--radius-2xl) bg-background sm:rounded-(--radius-2xl) sm:bg-card">
        <div className="flex items-center gap-2 border-b px-2 py-2">
          <Skeleton className="size-10 rounded-full" />
          <Skeleton className="size-10 rounded-full" />
          <div className="grid flex-1 gap-1.5">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="size-10 rounded-full" />
          <Skeleton className="size-10 rounded-full" />
        </div>
        <Skeleton className="m-3 h-7 w-2/3 rounded-full" />
        <div className="grid flex-1 content-end gap-2 bg-muted/35 p-3">
          <Skeleton className="h-10 w-3/5 rounded-(--radius-2xl)" />
          <Skeleton className="h-14 w-2/3 justify-self-end rounded-(--radius-2xl)" />
          <Skeleton className="h-10 w-1/2 rounded-(--radius-2xl)" />
          <Skeleton className="h-10 w-2/5 justify-self-end rounded-(--radius-2xl)" />
        </div>
        <div className="flex items-center gap-2 border-t p-2">
          <Skeleton className="size-10 rounded-full" />
          <Skeleton className="h-10 flex-1 rounded-full" />
          <Skeleton className="size-10 rounded-full" />
        </div>
      </div>
      {/* The desktop side panel: person, case, prescription. */}
      <div className="hidden w-80 shrink-0 content-start gap-5 lg:grid">
        <Skeleton className="h-44 rounded-(--radius-2xl)" />
        <Skeleton className="h-52 rounded-(--radius-2xl)" />
      </div>
    </div>
  );
}

export default function ChatPage({ params }: PageProps<"/[locale]/chat/[id]">) {
  // Fills the screen under the site header like a messaging app; data-app-fullscreen
  // hides the bottom tab bar and the footer (globals.css).
  return (
    <div
      data-app-fullscreen
      className="container-page flex h-[calc(100dvh-4rem)] flex-col max-sm:px-2 max-sm:pt-2 sm:h-[calc(100dvh-4.25rem)] sm:py-3 md:py-4"
    >
      {/* Desktop is wider: the conversation keeps a readable column and the case sits beside it. */}
      <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col lg:max-w-6xl">
        <Suspense fallback={<ChatSkeleton />}>
          <Chat params={params} />
        </Suspense>
      </div>
    </div>
  );
}
