"use client";

import {
  ArrowDown,
  ChevronDown,
  FilePenLine,
  FileText,
  History,
  PawPrint,
  ShieldAlert,
  UserRound,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import { Companion } from "@/components/brand/companion";
import { GroupCaption, IconTile } from "@/components/layout/grouped-list";
import { Button } from "@/components/ui/button";
import { business, site } from "@/config";
import { prescriptionPath } from "@/config/routes";
import { PushPrompt } from "@/features/notifications";
import { useUpload } from "@/features/uploads";
import { useLocale, useT } from "@/i18n/client";
import { localeHref } from "@/lib/locale-href";
import { cn } from "@/lib/utils";
import { countsAsReply, parseCallLine } from "../calls";
import type { RxInput, RxPrevious } from "../prescription";
import { markRead, sendMessage } from "../server/actions";
import type { ChatMessage } from "../server/queries";
import { ConsultCall, type CallPlacer, type CallSignals } from "./call/consult-call";
import { ChatComposer, ChatReadOnlyBar } from "./chat-composer";
import { ChatHeader, ChatMenu, type ChatPerson } from "./chat-header";
import { buildThread, countFromOthers, mergeMessages } from "./chat-thread";
import {
  ChatAvatar,
  MessageBubble,
  OutgoingFooter,
  SystemRow,
  TypingBubble,
  DayPill,
} from "./chat-thread-view";
import { ReplyCountdown } from "./consult-forms";
import { RxEditor } from "./rx/rx-editor";
import { useConsultChannel, type MessageRow } from "./use-consult-channel";
import type { VoiceClip } from "./use-voice-recorder";

const fromRow = (r: MessageRow): ChatMessage => ({
  id: r.id,
  senderId: r.sender_id,
  body: r.body,
  hasImage: Boolean(r.image_path),
  audioMs: r.audio_path ? (r.audio_ms ?? 0) : null,
  readAt: r.read_at,
  createdAt: new Date(r.created_at).toISOString(),
});

/** A message I sent that the server hasn't confirmed yet (or that failed). */
interface Outgoing {
  key: string;
  body: string;
  file: File | null;
  preview: string | null;
  /** Set once the photo is uploaded, so a retry doesn't upload it again. */
  imagePath: string | null;
  /** A voice message (then no text or photo), and its stored path once uploaded. */
  voice: (VoiceClip & { path: string | null }) | null;
  state: "sending" | "failed";
  createdAt: string;
}

/** Desktop (Tailwind `lg`): the case moves from under the header to the side panel. */
const WIDE = "(min-width: 64rem)";
const subscribeWide = (cb: () => void) => {
  const mq = window.matchMedia(WIDE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
/** The case is rendered in one place only (no duplicate text for screen readers or tests). */
function useWide() {
  return useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}

/** Closer than this to the bottom counts as "reading the latest". */
const NEAR_BOTTOM_PX = 120;
const scrollBehavior = (): ScrollBehavior =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

const isEndLine = (m: ChatMessage) =>
  m.senderId === null &&
  (m.body === "system:closed" ||
    m.body === "system:refunded" ||
    m.body === "system:refunded:admin" ||
    m.body === "system:moved");
/** Lines that change what the page shows without ending the chat (the vet handed it off). */
const isStateLine = (m: ChatMessage) => m.senderId === null && m.body === "system:handoff";

export function ChatRoom({
  consultId,
  viewerId,
  role,
  status,
  canWrite,
  live,
  callable,
  initial,
  today,
  other,
  backHref,
  stateLine,
  details,
  replyDeadline,
  canClose,
  rx,
  readOnlyReason,
  selfLabel,
  intro,
  history,
  pinnedNote,
  children,
  waitingHelp,
}: {
  consultId: string;
  viewerId: string;
  role: "owner" | "vet" | "admin";
  status: "pending_payment" | "active" | "closed" | "refunded" | "cancelled" | "transferred";
  canWrite: boolean;
  /** Joins the live channel (participants only; the admin view is a snapshot). */
  live: boolean;
  /** Audio/video calls are possible (an open consult, a participant). */
  callable: boolean;
  initial: ChatMessage[];
  /** Today's day key in the site's time zone, from the server (same text on both sides). */
  today: string;
  other: ChatPerson;
  backHref: string;
  /** "Open until 3:40 PM" / "Ended": the header line when nobody is typing or online. */
  stateLine: string;
  /** The pet and the owner's description, pinned under the header. */
  details: { pet: string | null; summary: string; notes: string | null };
  /** Owner: the vet must answer before this (ISO), or the consult is refunded. */
  replyDeadline: string | null;
  /** Vet: may end the chat now. */
  canClose: boolean;
  /** Vet: may write or change the prescription now. */
  rx: {
    initial: RxInput | null;
    linkedNames: Record<string, string>;
    /** The vet's last prescription for this pet, to copy medicines from. */
    previous?: RxPrevious | null;
  } | null;
  /** Why nobody can write here (shown instead of the message box). */
  readOnlyReason: string | null;
  /** Admin view: the owner's name (their bubbles are on the right). */
  selfLabel?: string;
  /** Above the conversation (a follow-up's earlier chat). */
  intro?: ReactNode;
  /** Inside the pinned case, under the summary (the vet's earlier chats with this pet). */
  history?: ReactNode;
  /** A short line in the pinned case's summary row ("Follow-up of the chat on 12 Nov"). */
  pinnedNote?: string | null;
  /** Under the conversation (the owner's review form). */
  children?: ReactNode;
  /** Owner, until the vet's first reply: help while waiting (hidden once the vet answers). */
  waitingHelp?: ReactNode;
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  // A refetch (router.refresh after a reconnect) brings a new `initial`: merge it in.
  const [lastInitial, setLastInitial] = useState(initial);
  if (lastInitial !== initial) {
    setLastInitial(initial);
    setMessages((prev) => mergeMessages(prev, initial));
  }
  const [loadedIds] = useState(() => new Set(initial.map((m) => m.id)));
  const [outgoing, setOutgoing] = useState<Outgoing[]>([]);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<{ file: File; preview: string } | null>(null);
  const [otherTyping, setOtherTyping] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [anchor, setAnchor] = useState<number | null>(null);
  const [rxOpen, setRxOpen] = useState(false);
  const wide = useWide();
  const { upload, error: uploadError } = useUpload("chat");
  const { upload: uploadVoice, error: voiceError } = useUpload("chatVoice");

  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const firstScroll = useRef(true);
  const everReady = useRef(false);
  const lastTyping = useRef(0);
  const typingTimer = useRef<number | null>(null);
  const seq = useRef(0);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const callSignals: CallSignals = useRef(null);
  const placeCall: CallPlacer = useRef(null);

  // The consult can end while the page is open (the vet ends it, time runs out).
  const endedHere = messages.some(isEndLine);
  const open = status === "active" && !endedHere;
  const writable = canWrite && open;
  const refunded =
    status === "refunded" ||
    messages.some((m) => m.senderId === null && (m.body?.startsWith("system:refunded") ?? false));
  const canCall = callable && open;
  // A call both sides talked on long enough counts as the reply (no text needed).
  const talked = messages.some((m) => {
    const call = m.senderId === null ? parseCallLine(m.body) : null;
    return call !== null && countsAsReply(call.status, call.seconds, business.consult.call.replySeconds);
  });
  const anyCall = messages.some((m) => m.senderId === null && parseCallLine(m.body) !== null);
  const otherReplied = talked || messages.some((m) => m.senderId !== null && m.senderId !== viewerId);
  const mineSent = messages.some((m) => m.senderId === viewerId);
  const hasRx =
    Boolean(rx?.initial) || messages.some((m) => m.body === "system:rx" || m.body === "system:rx:updated");

  const channel = useConsultChannel({
    consultId,
    viewerId,
    enabled: live,
    onMessage: (row) => {
      const m = fromRow(row);
      if (m.senderId === viewerId) {
        // The live copy of a message I'm still sending: drop its "sending" twin.
        setOutgoing((list) => {
          const i = list.findIndex(
            (o) =>
              o.state === "sending" &&
              o.body === (m.body ?? "") &&
              Boolean(o.file) === m.hasImage &&
              Boolean(o.voice) === (m.audioMs !== null),
          );
          return i === -1 ? list : list.filter((_, j) => j !== i);
        });
      }
      setMessages((prev) => mergeMessages(prev, [m]));
      if (m.senderId && m.senderId !== viewerId) {
        setOtherTyping(false);
        if (document.visibilityState === "visible") void markRead(consultId);
      }
    },
    onBroadcast: (event, payload) => {
      if (event === "typing") {
        setOtherTyping(true);
        if (typingTimer.current) window.clearTimeout(typingTimer.current);
        typingTimer.current = window.setTimeout(() => setOtherTyping(false), 4000);
      } else if (event === "call") {
        callSignals.current?.(payload);
      }
    },
  });

  // Mark read on open and whenever the tab comes back to the front.
  useEffect(() => {
    if (!live) return;
    void markRead(consultId);
    const onVisible = () => {
      if (document.visibilityState === "visible") void markRead(consultId);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [consultId, live]);

  // Realtime doesn't replay what was missed while offline: refetch after a reconnect.
  useEffect(() => {
    if (!channel.ready) return;
    if (everReady.current) router.refresh();
    everReady.current = true;
  }, [channel.ready, router]);

  // It just ended here: refresh the server parts (status, review form).
  useEffect(() => {
    if (endedHere && status === "active") router.refresh();
  }, [endedHere, status, router]);

  // The vet handed it off while the page was open: show the owner's choices.
  const stateLines = messages.filter(isStateLine).length;
  const seenStateLines = useRef(stateLines);
  useEffect(() => {
    if (stateLines <= seenStateLines.current) return;
    seenStateLines.current = stateLines;
    router.refresh();
  }, [stateLines, router]);

  useEffect(
    () => () => {
      if (typingTimer.current) window.clearTimeout(typingTimer.current);
    },
    [],
  );

  // Stay at the latest message only if the reader is already there; open at the bottom.
  const contentSize = messages.length + outgoing.length + (otherTyping ? 1 : 0);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (firstScroll.current) {
      firstScroll.current = false;
      el.scrollTop = el.scrollHeight;
      return;
    }
    if (stick.current) el.scrollTo({ top: el.scrollHeight, behavior: scrollBehavior() });
  }, [contentSize]);

  // The keyboard opening (or the box growing) shrinks the list: keep the latest in view.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (stick.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  function onScroll() {
    const el = scroller.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    stick.current = near;
    if (near !== atBottom) {
      setAtBottom(near);
      setAnchor(near ? null : messages.length);
    }
  }

  function toLatest() {
    stick.current = true;
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: scrollBehavior() });
  }

  function typing() {
    const now = Date.now();
    if (now - lastTyping.current < 2500) return;
    lastTyping.current = now;
    void channel.send("typing");
  }

  const patch = (key: string, p: Partial<Outgoing>) =>
    setOutgoing((list) => list.map((o) => (o.key === key ? { ...o, ...p } : o)));

  async function deliver(item: Outgoing) {
    try {
      let imagePath = item.imagePath;
      if (item.file && !imagePath) {
        imagePath = await upload(item.file);
        if (!imagePath) {
          patch(item.key, { state: "failed" });
          return;
        }
        patch(item.key, { imagePath });
      }
      let voice = item.voice;
      if (voice && !voice.path) {
        const path = await uploadVoice(voice.file);
        if (!path) {
          patch(item.key, { state: "failed" });
          return;
        }
        voice = { ...voice, path };
        patch(item.key, { voice });
      }
      const r = await sendMessage(
        locale,
        consultId,
        voice?.path
          ? { audio: { path: voice.path, ms: voice.ms } }
          : { body: item.body || undefined, imagePath },
      );
      if (!r.ok) {
        patch(item.key, { state: "failed" });
        toast.error(t(r.error));
        return;
      }
      const preview = item.preview ?? item.voice?.url ?? null;
      if (preview) setPreviews((p) => ({ ...p, [r.message.id]: preview }));
      setMessages((prev) => mergeMessages(prev, [r.message]));
      setOutgoing((list) => list.filter((o) => o.key !== item.key));
    } catch {
      patch(item.key, { state: "failed" });
    }
  }

  // One at a time, in the order they were written.
  const enqueue = (item: Outgoing) => {
    queue.current = queue.current.then(() => deliver(item));
  };

  function send() {
    const body = text.trim();
    if (!writable || (!body && !draft)) return;
    seq.current += 1;
    const item: Outgoing = {
      key: `out-${seq.current}`,
      body,
      file: draft?.file ?? null,
      preview: draft?.preview ?? null,
      imagePath: null,
      voice: null,
      state: "sending",
      createdAt: new Date().toISOString(),
    };
    stick.current = true;
    setOutgoing((list) => [...list, item]);
    setText("");
    setDraft(null);
    enqueue(item);
  }

  function sendVoice(clip: VoiceClip) {
    if (!writable) return;
    seq.current += 1;
    stick.current = true;
    const item: Outgoing = {
      key: `out-${seq.current}`,
      body: "",
      file: null,
      preview: null,
      imagePath: null,
      voice: { ...clip, path: null },
      state: "sending",
      createdAt: new Date().toISOString(),
    };
    setOutgoing((list) => [...list, item]);
    enqueue(item);
  }

  function retry(key: string) {
    const item = outgoing.find((o) => o.key === key);
    if (!item) return;
    patch(key, { state: "sending" });
    enqueue({ ...item, state: "sending" });
  }

  function discard(key: string) {
    const item = outgoing.find((o) => o.key === key);
    if (item?.preview) URL.revokeObjectURL(item.preview);
    if (item?.voice) URL.revokeObjectURL(item.voice.url);
    setOutgoing((list) => list.filter((o) => o.key !== key));
  }

  function pick(file: File) {
    if (draft) URL.revokeObjectURL(draft.preview);
    setDraft({ file, preview: URL.createObjectURL(file) });
  }

  function clearDraft() {
    if (draft) URL.revokeObjectURL(draft.preview);
    setDraft(null);
  }

  const rows = buildThread(messages, viewerId, site.i18n.timeZone);
  const lastMineId = messages.findLast((m) => m.senderId === viewerId)?.id;
  const lastMine = messages.find((m) => m.id === lastMineId);
  const newCount = anchor === null ? 0 : countFromOthers(messages, viewerId, anchor);
  const otherForBubble = { name: other.name, photoUrl: other.photoUrl };
  const onCallBack = canCall && live ? (media: "audio" | "video") => placeCall.current?.(media) : undefined;

  const headerStatus = otherTyping
    ? { text: t("chatui.typing"), tone: "primary" as const }
    : live && channel.otherOnline
      ? { text: t("chatui.activeNow"), tone: "success" as const }
      : { text: stateLine, tone: "muted" as const };

  const rxHref = hasRx ? localeHref(locale, prescriptionPath(consultId)) : null;
  // Phones and tablets: what the owner wrote, the vet's notes and earlier visits, folded under the header.
  const caseBody = (
    <>
      {pinnedNote ? (
        <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
          <History aria-hidden="true" className="size-3.5" />
          {pinnedNote}
        </p>
      ) : null}
      <p className="leading-relaxed whitespace-pre-wrap text-foreground/85">{details.summary}</p>
      {details.notes ? <p className="whitespace-pre-wrap text-muted-foreground">{details.notes}</p> : null}
      {history}
    </>
  );

  return (
    // Desktop: the conversation plus a side panel with the person, the case and the prescription.
    <div className="flex min-h-0 flex-1 gap-4">
      <section
        aria-label={other.name}
        className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-t-(--radius-2xl) bg-background sm:rounded-(--radius-2xl) sm:bg-card sm:shadow-(--shadow-card)"
      >
        <ChatHeader
          backHref={backHref}
          other={other}
          status={headerStatus.text}
          statusTone={headerStatus.tone}
          online={live && channel.otherOnline}
          calls={
            live ? (
              // Room for the two call buttons before hydration (no jump in the header).
              <span className={cn("flex shrink-0 justify-end", canCall && "min-w-21")}>
                <ConsultCall
                  consultId={consultId}
                  otherName={other.name}
                  otherPhoto={other.photoUrl}
                  enabled={canCall}
                  otherOnline={channel.otherOnline}
                  ready={channel.ready}
                  send={channel.send}
                  signalsRef={callSignals}
                  placeRef={placeCall}
                />
              </span>
            ) : null
          }
          menu={
            <ChatMenu
              consultId={consultId}
              profileHref={other.href}
              rxHref={rxHref}
              rx={rx ? { editing: Boolean(rx.initial), onOpen: () => setRxOpen(true) } : null}
              canClose={role === "vet" && open && (canClose || mineSent || talked)}
              canReport={role !== "admin"}
            />
          }
        />

        {/* Pinned under the header: the case, the reply clock, notices. */}
        <div className="grid shrink-0 border-b bg-card">
          {role === "admin" ? (
            <p className="flex items-center gap-2 bg-soft-amber px-3 py-1.5 text-xs font-medium text-ink-amber">
              <ShieldAlert aria-hidden="true" className="size-4 shrink-0" />
              {t("consult.adminView")}
            </p>
          ) : null}
          {/* Phones and tablets: the case folds under the header (the side panel shows it on desktop). */}
          <div className="flex items-start gap-2 px-3 py-2 lg:hidden">
            <details className="group min-w-0 flex-1">
              <summary className="flex cursor-pointer list-none items-center gap-2 rounded-(--radius-md) text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-tile-blue text-white">
                  <PawPrint aria-hidden="true" className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-semibold">{details.pet ?? t("chatui.details")}</span>
                  <span className="text-muted-foreground"> · {details.summary}</span>
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground transition-transform duration-(--motion-fast) group-open:rotate-180"
                />
              </summary>
              {wide ? null : (
                <div className="grid max-h-[50dvh] gap-1.5 overflow-y-auto ps-9 pt-2 pb-1 text-sm">
                  {caseBody}
                </div>
              )}
            </details>
            {rx ? (
              <Button
                size="sm"
                variant="outline"
                className="shrink-0 rounded-full"
                onClick={() => setRxOpen(true)}
              >
                <FilePenLine aria-hidden="true" />
                <span className="max-sm:sr-only">{t(rx.initial ? "rx.edit" : "rx.write")}</span>
              </Button>
            ) : null}
          </div>
          {role === "owner" && replyDeadline && open && !otherReplied ? (
            <ReplyCountdown deadline={replyDeadline} className="border-t" />
          ) : null}
          {live && canCall ? <PushPrompt className="m-2 mt-0" /> : null}
        </div>

        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            ref={scroller}
            onScroll={onScroll}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-background px-2.5 pt-1 pb-4 sm:px-5"
          >
            {intro}
            {/* The log role sits on a wrapper: on the <ol> itself it hides the list from screen readers. */}
            <div role="log" aria-live="polite" aria-relevant="additions" aria-label={t("consult.messages")}>
              <ol className="mx-auto flex max-w-2xl flex-col">
                {rows.map((row) => {
                  if (row.kind === "day") return <DayPill key={row.key} day={row.day} today={today} />;
                  if (row.kind === "system")
                    return (
                      <SystemRow
                        key={row.key}
                        message={row.message}
                        consultId={consultId}
                        onCallBack={onCallBack}
                      />
                    );
                  const m = row.message;
                  return (
                    <MessageBubble
                      key={row.key}
                      message={m}
                      mine={row.mine}
                      position={row.position}
                      other={otherForBubble}
                      selfLabel={selfLabel}
                      fresh={!loadedIds.has(m.id)}
                      preview={previews[m.id] ?? null}
                      receipt={
                        row.mine && m.id === lastMineId && outgoing.length === 0
                          ? lastMine?.readAt
                            ? "seen"
                            : "sent"
                          : null
                      }
                    />
                  );
                })}
                {outgoing.map((o) => (
                  <MessageBubble
                    key={o.key}
                    message={{
                      id: o.key,
                      body: o.body,
                      hasImage: false,
                      audioMs: o.voice?.ms ?? null,
                      createdAt: o.createdAt,
                    }}
                    mine
                    position="single"
                    other={otherForBubble}
                    selfLabel={selfLabel}
                    fresh
                    pending
                    preview={o.voice?.url ?? o.preview}
                    footer={
                      <OutgoingFooter
                        state={o.state}
                        onRetry={() => retry(o.key)}
                        onDiscard={() => discard(o.key)}
                      />
                    }
                  />
                ))}
              </ol>
            </div>
            {!otherReplied && !mineSent && !anyCall && outgoing.length === 0 ? (
              <div className="mx-auto mt-8 grid max-w-xs justify-items-center gap-3 text-center">
                <span className="grid place-items-center rounded-full p-2 companion-glow">
                  <Companion size="4.5rem" />
                </span>
                <p className="text-sm text-pretty text-muted-foreground">
                  {/* Only an open chat invites a first message; a closed one says why it's empty. */}
                  {writable
                    ? t(role === "vet" ? "chatui.emptyThreadVet" : "chatui.emptyThread")
                    : t(refunded ? "chatui.emptyRefunded" : "chatui.emptyReadOnly")}
                </p>
              </div>
            ) : null}
            {otherTyping ? (
              <div className="mx-auto max-w-2xl">
                <TypingBubble other={otherForBubble} />
              </div>
            ) : null}
            {waitingHelp && role === "owner" && replyDeadline && open && !otherReplied ? (
              <div className="mx-auto mt-6 max-w-2xl">{waitingHelp}</div>
            ) : null}
            {children ? <div className="mx-auto mt-6 max-w-2xl">{children}</div> : null}
          </div>

          {!atBottom ? (
            <button
              type="button"
              onClick={toLatest}
              aria-label={
                newCount > 0
                  ? `${t("chatui.toLatest")} (${t("chatui.newCount", { n: newCount })})`
                  : t("chatui.toLatest")
              }
              className={cn(
                "absolute end-3 bottom-3 flex h-10 items-center gap-1.5 rounded-full bg-card px-3 text-sm font-semibold text-foreground shadow-(--shadow-card) ring-1 ring-foreground/10 transition-transform duration-(--motion-fast) ease-(--ease-press) hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none active:scale-95 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-90",
                newCount === 0 && "w-10 justify-center px-0",
              )}
            >
              {newCount > 0 ? (
                <span className="rounded-full bg-primary px-1.5 text-xs leading-5 text-primary-foreground tabular-nums">
                  {t("chatui.newCount", { n: newCount })}
                </span>
              ) : null}
              <ArrowDown aria-hidden="true" className="size-4.5" />
            </button>
          ) : null}
        </div>

        {writable ? (
          <ChatComposer
            value={text}
            onChange={(v) => {
              setText(v);
              typing();
            }}
            onSend={send}
            draft={draft}
            onPick={pick}
            onClearDraft={clearDraft}
            onSendVoice={business.consult.voice.enabled ? sendVoice : undefined}
            error={
              uploadError
                ? t(uploadError, { mb: 10 })
                : voiceError
                  ? t(voiceError, { mb: business.consult.voice.maxMb })
                  : null
            }
          />
        ) : (
          <ChatReadOnlyBar
            reason={readOnlyReason ?? t(endedHere ? "chatui.closedBar" : "consult.closedNote")}
          />
        )}

        {rx ? (
          <RxEditor
            consultId={consultId}
            initial={rx.initial}
            linkedNames={rx.linkedNames}
            previous={rx.previous ?? null}
            patient={{ pet: details.pet, owner: other.name, complaint: details.summary }}
            open={rxOpen}
            onOpenChange={setRxOpen}
          />
        ) : null}
      </section>

      <aside
        aria-label={t("chatui.details")}
        className="hidden w-80 shrink-0 flex-col gap-5 overflow-y-auto overscroll-contain pb-1 lg:flex"
      >
        {/* Who I'm talking to */}
        <div className="grid justify-items-center gap-2 rounded-(--radius-2xl) bg-card p-5 text-center shadow-(--shadow-card)">
          <ChatAvatar name={other.name} photoUrl={other.photoUrl} className="size-16 text-xl" />
          <div className="grid gap-0.5">
            <p className="font-heading text-lg leading-snug font-bold text-balance">{other.name}</p>
            <p className="text-xs text-muted-foreground">{stateLine}</p>
          </div>
          {other.href ? (
            <Link
              href={other.href as Route}
              className="mt-1 inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-3.5 text-sm font-semibold text-accent-foreground transition-colors duration-(--motion-fast) hover:bg-accent/80 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <UserRound aria-hidden="true" className="size-4" />
              {t("chatui.viewProfile")}
            </Link>
          ) : null}
        </div>

        {/* The case: pet, what the owner wrote, the vet's notes and earlier visits */}
        <section aria-labelledby="chat-case-h" className="grid">
          <GroupCaption id="chat-case-h">{t("chatui.details")}</GroupCaption>
          <div className="grid gap-3 rounded-(--radius-2xl) bg-card p-4 text-sm shadow-(--shadow-card)">
            <p className="flex items-start gap-2.5">
              <IconTile icon={PawPrint} tone="blue" size="sm" />
              <span className="min-w-0 self-center font-semibold text-pretty">
                {details.pet ?? t("consult.petInfo")}
              </span>
            </p>
            {/* The summary shows before the page is interactive too; the earlier-chat note and
                history appear once the panel is known to be the visible copy (no duplicates). */}
            {wide && pinnedNote ? (
              <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                <History aria-hidden="true" className="size-3.5" />
                {pinnedNote}
              </p>
            ) : null}
            <p className="leading-relaxed whitespace-pre-wrap text-foreground/85">{details.summary}</p>
            {details.notes ? (
              <p className="whitespace-pre-wrap text-muted-foreground">{details.notes}</p>
            ) : null}
            {wide ? history : null}
          </div>
        </section>

        {/* The prescription: write it (vet), or open it once there is one */}
        {rx || rxHref ? (
          <section aria-labelledby="chat-rx-h" className="grid">
            <GroupCaption id="chat-rx-h">{t("rx.title")}</GroupCaption>
            <div className="grid gap-2 rounded-(--radius-2xl) bg-card p-3 shadow-(--shadow-card)">
              {rx ? (
                <Button variant="soft" className="w-full justify-start" onClick={() => setRxOpen(true)}>
                  <FilePenLine aria-hidden="true" />
                  {t(rx.initial ? "rx.edit" : "rx.write")}
                </Button>
              ) : null}
              {rxHref ? (
                <Link
                  href={rxHref as Route}
                  className="flex min-h-11 items-center gap-2.5 rounded-(--radius-lg) px-3 text-sm font-semibold text-primary transition-colors duration-(--motion-fast) hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <FileText aria-hidden="true" className="size-4" />
                  {t("chatui.viewRx")}
                </Link>
              ) : null}
            </div>
          </section>
        ) : null}
      </aside>
    </div>
  );
}
