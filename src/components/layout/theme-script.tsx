"use client";

import { useLayoutEffect } from "react";
import { InlineScript } from "@/components/ui/inline-script";
import { site } from "@/config";
import { applyTheme, readTheme } from "@/hooks/use-theme";
import { STORAGE_KEYS } from "@/lib/storage";

/** On <html> once the display face may load (a-plus-c.css, fonts.ts). */
const DISPLAY_FONT_CLASS = "display-font";

const code = `(function(){var d=${JSON.stringify(site.theme.defaultMode)},m=d;try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(STORAGE_KEYS.theme)}));if(s==="light"||s==="dark"||s==="system")m=s}catch(e){}var q=matchMedia("(prefers-color-scheme: dark)"),r=document.documentElement;function a(){var cur=m;try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(STORAGE_KEYS.theme)}));if(s)cur=s}catch(e){}var k=cur==="dark"||(cur==="system"&&q.matches);r.classList.toggle("dark",k);r.style.colorScheme=k?"dark":"light"}a();q.addEventListener("change",a)})();(function(){var r=document.documentElement,k=${JSON.stringify(STORAGE_KEYS.displayFont)};function on(){r.classList.add("${DISPLAY_FONT_CLASS}");try{localStorage.setItem(k,"1")}catch(e){}}try{if(localStorage.getItem(k)){on();return}}catch(e){}function later(){setTimeout(on,1500)}if(document.readyState==="complete")later();else addEventListener("load",later,{once:true})})()`;

/**
 * Applies the saved (or default) theme before first paint, so there is no
 * light/dark flash, and follows the device while the mode is "system".
 * The inline script runs during HTML parsing; <html> has suppressHydrationWarning
 * (Next docs: "Preventing flash before hydration").
 *
 * It also adds .display-font: at once when an earlier visit loaded the display
 * face (it is cached), otherwise 1.5 s after the load event (load can come
 * before LCP on streamed pages), so the heading font never competes with the
 * first paint or LCP (fonts.ts).
 *
 * Changing language swaps the root layout (`app/[locale]`), and React resets
 * <html>'s class and style; the layout effect puts the theme back before paint.
 */
export function ThemeScript() {
  useLayoutEffect(() => {
    applyTheme(readTheme());
    // A language change swaps the root layout and resets <html>'s class; the page has loaded by then.
    if (document.readyState === "complete") document.documentElement.classList.add(DISPLAY_FONT_CLASS);
  }, []);
  return <InlineScript html={code} />;
}
