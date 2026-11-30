"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import type { MessageKey } from "@/i18n";
import { isInAppBrowser } from "../calls";
import { pickVoiceType, recordingOutcome, VOICE_BITS_PER_SECOND, voiceFile } from "../voice";

export interface VoiceClip {
  file: File;
  /** The length we measured (recorded files often don't carry one). */
  ms: number;
  /** A local URL for listening before (and after) sending. */
  url: string;
}

export type RecorderState =
  | { phase: "idle" }
  | { phase: "starting" }
  | { phase: "recording"; startedAt: number }
  | { phase: "review"; clip: VoiceClip };

const noop = () => () => {};
/** Can this browser record at all? (false in server HTML; the mic button appears after hydration.) */
export function useCanRecord(): boolean {
  return useSyncExternalStore(
    noop,
    () =>
      typeof MediaRecorder !== "undefined" &&
      window.isSecureContext &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      pickVoiceType((t) => MediaRecorder.isTypeSupported(t)) !== null,
    () => false,
  );
}

/**
 * Records one voice message with the browser's MediaRecorder: tap to start,
 * stop to listen back, or send straight away. Stops by itself at the length
 * limit and when the page goes to the background (a phone locked mid-message
 * keeps what was said). The microphone is let go as soon as it stops.
 */
export function useVoiceRecorder({
  minSeconds,
  maxSeconds,
  onError,
  onLimit,
}: {
  minSeconds: number;
  maxSeconds: number;
  onError: (key: MessageKey) => void;
  /** It stopped by itself at the length limit. */
  onLimit: () => void;
}) {
  const [state, setState] = useState<RecorderState>({ phase: "idle" });
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  // What to do with the recording once the recorder hands over its last data.
  const after = useRef<"review" | "send" | "discard">("review");
  const onSend = useRef<((clip: VoiceClip) => void) | null>(null);
  const limitTimer = useRef<number | null>(null);
  // Bumped by a cancel or unmount: a start still waiting for the microphone then gives up.
  const attempt = useRef(0);

  const release = () => {
    if (limitTimer.current) window.clearTimeout(limitTimer.current);
    limitTimer.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    recorder.current = null;
  };

  async function start() {
    if (state.phase !== "idle") return;
    if (isInAppBrowser(navigator.userAgent)) return onError("chatui.voice.inApp");
    const type = pickVoiceType((t) => MediaRecorder.isTypeSupported(t));
    if (!type) return onError("chatui.voice.unsupported");
    const mine = ++attempt.current;
    setState({ phase: "starting" });
    let media: MediaStream;
    try {
      media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch (error) {
      if (mine !== attempt.current) return;
      setState({ phase: "idle" });
      const name = error instanceof DOMException ? error.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") return onError("chatui.voice.denied");
      if (name === "NotFoundError" || name === "OverconstrainedError") return onError("chatui.voice.noMic");
      return onError("chatui.voice.failed");
    }
    // Deleted (or the chat left) while the browser was asking for the microphone.
    if (mine !== attempt.current) {
      media.getTracks().forEach((track) => track.stop());
      return;
    }
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(media, { mimeType: type, audioBitsPerSecond: VOICE_BITS_PER_SECOND });
    } catch {
      media.getTracks().forEach((track) => track.stop());
      setState({ phase: "idle" });
      return onError("chatui.voice.unsupported");
    }
    stream.current = media;
    recorder.current = rec;
    chunks.current = [];
    after.current = "review";
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.current.push(e.data);
    };
    rec.onstop = () => finish(rec.mimeType || type);
    rec.onerror = () => {
      after.current = "discard";
      onError("chatui.voice.failed");
    };
    try {
      // Data every second, so a recorder that dies late still leaves most of the message.
      rec.start(1000);
    } catch {
      release();
      setState({ phase: "idle" });
      return onError("chatui.voice.failed");
    }
    startedAt.current = performance.now();
    setState({ phase: "recording", startedAt: Date.now() });
    limitTimer.current = window.setTimeout(() => {
      onLimit();
      stop("review");
    }, maxSeconds * 1000);
  }

  function finish(recordedType: string) {
    const ms = performance.now() - startedAt.current;
    const what = after.current;
    const parts = chunks.current;
    chunks.current = [];
    release();
    if (what === "discard") return setState({ phase: "idle" });
    const outcome = recordingOutcome(ms, { minSeconds, maxSeconds });
    if (!outcome.keep || parts.length === 0) {
      setState({ phase: "idle" });
      return onError("chatui.voice.tooShort");
    }
    const { type, name } = voiceFile(recordedType);
    const file = new File(parts, name, { type });
    const clip: VoiceClip = { file, ms: outcome.ms, url: URL.createObjectURL(file) };
    if (what === "send" && onSend.current) {
      onSend.current(clip);
      onSend.current = null;
      return setState({ phase: "idle" });
    }
    setState({ phase: "review", clip });
  }

  /** Stop recording: listen back first, send at once, or throw it away. */
  function stop(then: "review" | "send" | "discard", send?: (clip: VoiceClip) => void) {
    const rec = recorder.current;
    after.current = then;
    onSend.current = send ?? null;
    if (rec && rec.state !== "inactive") rec.stop();
    else if (then === "discard") {
      attempt.current += 1;
      release();
      setState({ phase: "idle" });
    }
  }

  /** Throw away the clip being reviewed. */
  function discard() {
    if (state.phase === "review") URL.revokeObjectURL(state.clip.url);
    setState({ phase: "idle" });
  }

  /** The reviewed clip was sent: forget it here (the chat keeps its URL for the bubble). */
  function sent() {
    setState({ phase: "idle" });
  }

  // A phone locked (or the tab hidden) mid-message: keep what was said for review.
  const onHidden = useEffectEvent(() => {
    if (document.visibilityState === "hidden" && recorder.current?.state === "recording") stop("review");
  });
  useEffect(() => {
    const handler = () => onHidden();
    document.addEventListener("visibilitychange", handler);
    return () => document.removeEventListener("visibilitychange", handler);
  }, []);

  // Leaving the chat mid-recording: let the microphone go and drop the recording.
  useEffect(
    () => () => {
      const rec = recorder.current;
      attempt.current += 1;
      after.current = "discard";
      if (rec && rec.state !== "inactive") rec.stop();
      stream.current?.getTracks().forEach((track) => track.stop());
      if (limitTimer.current) window.clearTimeout(limitTimer.current);
    },
    [],
  );

  return { state, start, stop, discard, sent };
}
