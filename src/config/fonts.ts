import { Baloo_Da_2, DM_Sans, Geist_Mono, Noto_Sans_Bengali } from "next/font/google";

/**
 * ✏️ Fonts. next/font needs literal options, so fonts live in code.
 *
 * Chosen for reading first: one Latin and one Bangla family for the UI and
 * body text, and one round display face for headings (font-heading).
 * globals.css puts both in each stack; the Bangla file only covers Bengali
 * code points, so an English page never downloads it.
 * - DM Sans: clean geometric sans with an optical-size axis (crisp small text,
 *   tight big titles).
 * - Noto Sans Bengali: Google's reference Bangla sans; clear conjuncts and
 *   unambiguous digits (১ ২ ৩) at every size.
 * - Baloo Da 2 (display only, headings): round and friendly, one family for
 *   Bangla and Latin (ADR 0017). Not preloaded: body text never waits for it,
 *   and the metric fallback keeps headings from jumping when it arrives.
 *   One static weight (700): 65 KB instead of 120 KB for the variable file.
 *   Lighter heading weights (font-semibold) resolve to the 700 face.
 *   On a first visit it loads after the page (ThemeScript adds .display-font
 *   after load; a-plus-c.css maps --font-display to it), so it never competes
 *   with LCP; repeat visits get it from the cache before first paint.
 */
const sans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-latin",
  display: "swap",
  axes: ["opsz"],
});
const mono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-latin-mono",
  display: "swap",
  preload: false,
});
const bengali = Noto_Sans_Bengali({
  subsets: ["bengali"],
  variable: "--font-bengali",
  display: "swap",
});

const display = Baloo_Da_2({
  weight: "700",
  subsets: ["bengali", "latin"],
  variable: "--font-display-face",
  display: "swap",
  preload: false,
});

export const fontVariables = [sans, mono, bengali, display].map((f) => f.variable).join(" ");
