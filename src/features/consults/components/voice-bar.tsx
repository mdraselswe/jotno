"use client";

import { SendHorizontal, Square, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { business } from "@/config";
import { useFormatter, useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { clock } from "../calls";
import type { RecorderState, VoiceClip } from "./use-voice-recorder";
import { VoicePlayer } from "./voice-player";

const round = "size-10 shrink-0 rounded-full";

/**
 * The message box while a voice message is being recorded or listened back:
 * delete, the running clock (or the player), stop, send. Takes the place of
 * the text row so nothing else can be sent half-way through.
 */
export function VoiceBar({
  state,
  onDiscard,
  onStop,
  onSend,
  moveFocus,
}: {
  state: Exclude<RecorderState, { phase: "idle" }>;
  onDiscard: () => void;
  /** Stop and listen back. */
  onStop: () => void;
  /** Send: the reviewed clip, or stop and send at once. */
  onSend: (clip: VoiceClip | null) => void;
  /** Move focus to the new controls (a keyboard and mouse; on a phone it would pop the keyboard up). */
  moveFocus: boolean;
}) {
  const t = useT();
  const stopButton = useRef<HTMLButtonElement>(null);
  const sendButton = useRef<HTMLButtonElement>(null);
  const phase = state.phase;
  const reviewing = phase === "review";

  // The mic button that had focus is gone: keep focus on the bar (stop while recording, send to review).
  useEffect(() => {
    if (!moveFocus) return;
    if (phase === "recording") stopButton.current?.focus();
    else if (phase === "review") sendButton.current?.focus();
  }, [phase, moveFocus]);

  return (
    <div className="flex items-center gap-1.5">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={cn(round, "text-destructive hover:bg-destructive/10 hover:text-destructive")}
        aria-label={t("chatui.voice.discard")}
        onClick={onDiscard}
      >
        <Trash2 aria-hidden="true" className="size-5" />
      </Button>
      <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-[1.375rem] bg-muted/70 px-3 ring-1 ring-foreground/8">
        {reviewing ? (
          <>
            <span className="sr-only" role="status">
              {t("chatui.voice.ready")}
            </span>
            <VoicePlayer messageId={null} src={state.clip.url} ms={state.clip.ms} mine={false} />
          </>
        ) : (
          <RecordingClock startedAt={state.phase === "recording" ? state.startedAt : null} />
        )}
      </div>
      {!reviewing ? (
        <Button
          ref={stopButton}
          type="button"
          variant="outline"
          size="icon"
          className={cn(round)}
          aria-label={t("chatui.voice.stop")}
          disabled={state.phase !== "recording"}
          onClick={onStop}
        >
          <Square aria-hidden="true" className="size-4 fill-current" />
        </Button>
      ) : null}
      <Button
        ref={sendButton}
        type="button"
        size="icon"
        variant="brand"
        className={cn(round)}
        aria-label={t("chatui.voice.send")}
        disabled={state.phase === "starting"}
        onClick={() => onSend(reviewing ? state.clip : null)}
      >
        <SendHorizontal aria-hidden="true" className="size-5 rtl:rotate-180" />
      </Button>
    </div>
  );
}

/** A red dot and the time so far, against the limit ("0:12 / 2:00"). */
function RecordingClock({ startedAt }: { startedAt: number | null }) {
  const t = useT();
  const fmt = useFormatter();
  const num = (n: number) => fmt.number(n, { useGrouping: false });
  const [now, setNow] = useState(() => startedAt ?? 0);

  useEffect(() => {
    if (startedAt === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [startedAt]);

  const seconds = startedAt === null ? 0 : Math.max(0, (now - startedAt) / 1000);
  return (
    <span className="flex items-center gap-2 text-sm">
      <span
        aria-hidden="true"
        className="size-2.5 shrink-0 rounded-full bg-destructive motion-safe:animate-pulse"
      />
      {/* Announced once; a live clock would talk over the person recording. */}
      <span role="status" className="font-medium">
        {startedAt === null ? t("chatui.voice.starting") : t("chatui.voice.recording")}
      </span>
      <span aria-hidden="true" className="ms-auto text-muted-foreground tabular-nums">
        {clock(seconds, num)} / {clock(business.consult.voice.maxSeconds, num)}
      </span>
    </span>
  );
}
