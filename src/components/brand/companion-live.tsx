"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Makes the companion feel alive: its eyes follow a fine pointer (mouse,
 * pen) and it hops when tapped. Writes two CSS variables and one data
 * attribute on the element, never React state, so it costs no re-render and
 * the server HTML is unchanged. Nothing moves under reduced motion (the CSS
 * keeps the eyes still) and touch-only screens skip the pointer listener.
 */
export function CompanionLive({ children }: { children: ReactNode }) {
  const root = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const host = root.current;
    const el = host?.querySelector<HTMLElement>(".companion");
    if (!host || !el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let timer = 0;

    const look = (e: PointerEvent) => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const r = el.getBoundingClientRect();
        const x = (e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2);
        const y = (e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2);
        el.style.setProperty("--lx", Math.max(-1, Math.min(1, x)).toFixed(2));
        el.style.setProperty("--ly", Math.max(-1, Math.min(1, y)).toFixed(2));
      });
    };
    const hop = () => {
      if (reduce) return;
      el.dataset.mood = "happy";
      window.clearTimeout(timer);
      timer = window.setTimeout(() => delete el.dataset.mood, 800);
    };

    const fine = window.matchMedia("(pointer: fine)").matches;
    if (fine && !reduce) window.addEventListener("pointermove", look, { passive: true });
    host.addEventListener("pointerdown", hop);
    return () => {
      window.removeEventListener("pointermove", look);
      host.removeEventListener("pointerdown", hop);
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <span ref={root} className="contents">
      {children}
    </span>
  );
}
