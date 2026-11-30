"use client";

import { AlertCircle, ExternalLink, Loader2, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useFormatter, useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { clock } from "../calls";
import { chatAudioUrl } from "../server/actions";
import { nextSpeed, voiceDuration, type VoiceSpeed } from "../voice";

/** Only one voice message plays at a time: starting one pauses the one before. */
let playing: HTMLAudioElement | null = null;

/**
 * A voice message in a bubble: play/pause, a bar to seek, the time, and a
 * speed button. Nothing downloads until play is tapped (a chat full of voice
 * messages opens as fast as a text chat). The short-lived signed URL is asked
 * for then, and asked for again once if it expired.
 */
export function VoicePlayer({
  messageId,
  src: localSrc,
  ms,
  mine,
}: {
  /** The stored message (null while it's still sending). */
  messageId: string | null;
  /** A local recording (my own, just sent): plays without asking the server. */
  src?: string | null;
  /** The length measured while recording. */
  ms: number;
  /** In my own (coloured) bubble. */
  mine: boolean;
}) {
  const t = useT();
  const fmt = useFormatter();
  const audio = useRef<HTMLAudioElement>(null);
  const [url, setUrl] = useState<string | null>(localSrc ?? null);
  const [status, setStatus] = useState<"idle" | "loading" | "playing" | "paused" | "error" | "unsupported">(
    "idle",
  );
  const [at, setAt] = useState(0);
  const [mediaSeconds, setMediaSeconds] = useState(Number.NaN);
  const [speed, setSpeed] = useState<VoiceSpeed>(1);
  const retried = useRef(false);
  const total = voiceDuration(mediaSeconds, ms);
  const num = (n: number) => fmt.number(n, { useGrouping: false });

  // A pause from elsewhere (another voice message started) shows here too.
  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    const onPause = () => setStatus((s) => (s === "playing" ? "paused" : s));
    const onPlay = () => setStatus("playing");
    const onEnded = () => {
      setStatus("paused");
      setAt(0);
      el.currentTime = 0;
    };
    const onTime = () => setAt(el.currentTime);
    const onMeta = () => setMediaSeconds(el.duration);
    // It loaded: a later expired link may be fetched again.
    const onLoaded = () => {
      retried.current = false;
    };
    el.addEventListener("loadeddata", onLoaded);
    el.addEventListener("pause", onPause);
    el.addEventListener("play", onPlay);
    el.addEventListener("ended", onEnded);
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("durationchange", onMeta);
    return () => {
      el.removeEventListener("pause", onPause);
      el.removeEventListener("play", onPlay);
      el.removeEventListener("ended", onEnded);
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("durationchange", onMeta);
      el.removeEventListener("loadeddata", onLoaded);
      if (playing === el) playing = null;
    };
  }, []);

  async function load(): Promise<string | null> {
    if (url) return url;
    if (!messageId) return null;
    setStatus("loading");
    const fresh = await chatAudioUrl(messageId).catch(() => null);
    if (!fresh) {
      setStatus("error");
      return null;
    }
    setUrl(fresh);
    return fresh;
  }

  async function play() {
    const el = audio.current;
    if (!el) return;
    const src = await load();
    if (!src) return;
    if (el.src !== src) {
      el.src = src;
      // Sought before the first play: start there.
      if (at > 0) el.currentTime = at;
    }
    el.playbackRate = speed;
    if (playing && playing !== el) playing.pause();
    playing = el;
    try {
      await el.play();
    } catch (error) {
      const name = error instanceof DOMException ? error.name : "";
      // A tap that started loading and then paused again is not an error; a file
      // that won't load is handled by the element's error event (onFail), once.
      if (name === "AbortError" || name === "NotSupportedError") return;
      setStatus("error");
    }
  }

  function onFail() {
    const el = audio.current;
    const code = el?.error?.code;
    // The browser can't play this kind of file (an old iPhone and a voice recorded in Chrome).
    if (code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED && (localSrc || retried.current)) {
      setStatus("unsupported");
      return;
    }
    // The signed URL may have expired (the page was open a while): ask for a new one once.
    if (!localSrc && !retried.current) {
      retried.current = true;
      const resumeAt = el?.currentTime ?? 0;
      setUrl(null);
      setStatus("idle");
      void (async () => {
        if (!messageId) return;
        const fresh = await chatAudioUrl(messageId).catch(() => null);
        if (!fresh || !audio.current) return setStatus("error");
        setUrl(fresh);
        audio.current.src = fresh;
        audio.current.currentTime = resumeAt;
        audio.current.playbackRate = speed;
        audio.current.play().catch((error: unknown) => {
          const name = error instanceof DOMException ? error.name : "";
          if (name !== "AbortError" && name !== "NotSupportedError") setStatus("error");
        });
      })();
      return;
    }
    setStatus(code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED ? "unsupported" : "error");
  }

  function toggle() {
    const el = audio.current;
    if (!el) return;
    if (status === "playing") el.pause();
    else {
      if (status === "error") retried.current = false;
      void play();
    }
  }

  function seek(seconds: number) {
    const el = audio.current;
    setAt(seconds);
    if (el && el.src) el.currentTime = seconds;
  }

  function changeSpeed() {
    const next = nextSpeed(speed);
    setSpeed(next);
    if (audio.current) audio.current.playbackRate = next;
  }

  const progress = total > 0 ? Math.min(1, at / total) : 0;
  const shown = status === "playing" || at > 0 ? at : total;
  const busy = status === "loading";

  if (status === "unsupported")
    return (
      <span className="flex max-w-64 items-start gap-2 px-1 py-1 text-xs">
        <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span className="grid gap-1">
          {t("chatui.voice.cantPlay")}
          {url ? (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
            >
              <ExternalLink aria-hidden="true" className="size-3.5" />
              {t("chatui.voice.openFile")}
            </a>
          ) : null}
        </span>
      </span>
    );

  return (
    <span className="flex w-60 max-w-full items-center gap-2 py-0.5">
      {/* preload="none": nothing downloads until play. */}
      <audio ref={audio} preload="none" onError={onFail} className="hidden" />
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-label={
          status === "playing" ? t("chatui.voice.pause") : t("chatui.voice.play", { time: clock(total, num) })
        }
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-full transition-transform duration-(--motion-fast) ease-(--ease-press) focus-visible:ring-3 focus-visible:outline-none active:scale-95",
          mine
            ? "bg-primary-foreground text-primary focus-visible:ring-primary-foreground/50"
            : "bg-primary text-primary-foreground focus-visible:ring-ring/50",
        )}
      >
        {busy ? (
          <Loader2 aria-hidden="true" className="size-4.5 motion-safe:animate-spin" />
        ) : status === "playing" ? (
          <Pause aria-hidden="true" className="size-4.5 fill-current" />
        ) : (
          <Play aria-hidden="true" className="size-4.5 translate-x-px fill-current" />
        )}
      </button>
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="group/seek relative flex h-5 items-center">
          <span
            aria-hidden="true"
            className={cn(
              "h-1 w-full overflow-hidden rounded-full",
              mine ? "bg-primary-foreground/30" : "bg-foreground/15",
            )}
          >
            <span
              className={cn(
                "block h-full w-full origin-left rounded-full rtl:origin-right",
                mine ? "bg-primary-foreground" : "bg-primary",
              )}
              style={{ transform: `scaleX(${progress})` }}
            />
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(total, 0.1)}
            step={0.1}
            value={Math.min(at, total)}
            onChange={(e) => seek(Number(e.target.value))}
            aria-label={t("chatui.voice.position")}
            aria-valuetext={t("chatui.voice.positionText", {
              at: clock(at, num),
              total: clock(total, num),
            })}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
          {/* The knob rides a full-width layer moved by transform (no layout work while playing). */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex translate-x-[calc(var(--p)*100%)] items-center rtl:translate-x-[calc(var(--p)*-100%)]"
            style={{ "--p": progress } as CSSProperties}
          >
            <span
              className={cn(
                "size-3 -translate-x-1/2 rounded-full shadow-(--shadow-control) group-has-[:focus-visible]/seek:ring-3 rtl:translate-x-1/2",
                mine
                  ? "bg-primary-foreground group-has-[:focus-visible]/seek:ring-primary-foreground/50"
                  : "bg-primary group-has-[:focus-visible]/seek:ring-ring/50",
              )}
            />
          </span>
        </span>
        <span
          className={cn(
            "flex items-center justify-between text-[0.6875rem] tabular-nums",
            mine ? "text-primary-foreground/80" : "text-muted-foreground",
          )}
        >
          <span>
            {status === "error" ? (
              <span role="alert">{t("chatui.voice.playFailed")}</span>
            ) : (
              clock(shown, num)
            )}
          </span>
          <button
            type="button"
            onClick={changeSpeed}
            aria-label={t("chatui.voice.speed", { n: fmt.number(speed) })}
            className={cn(
              "rounded-full px-1.5 font-semibold focus-visible:ring-2 focus-visible:outline-none",
              mine
                ? "bg-primary-foreground/15 focus-visible:ring-primary-foreground/60"
                : "bg-foreground/8 focus-visible:ring-ring",
            )}
          >
            {fmt.number(speed)}×
          </button>
        </span>
      </span>
    </span>
  );
}
