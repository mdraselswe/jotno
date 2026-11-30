"use client";

import {
  Home,
  MessageCircleQuestion,
  MessagesSquare,
  Stethoscope,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { Suspense, type CSSProperties } from "react";
import { TAB_LINKS } from "@/config/navigation";
import { useLocale, useT } from "@/i18n/client";
import { localeHref } from "@/lib/locale-href";
import { cn } from "@/lib/utils";
import { ActiveLink, isActivePath } from "./active-link";

const ICONS: Record<(typeof TAB_LINKS)[number]["icon"], LucideIcon> = {
  home: Home,
  stethoscope: Stethoscope,
  "message-circle-question": MessageCircleQuestion,
  "messages-square": MessagesSquare,
  user: UserRound,
};

/**
 * The pill behind the current tab. It slides (snap curve) from tab to tab,
 * so the bar feels like one control. Reads the path, so it streams in under
 * Suspense like ActiveLink; hidden on pages outside the five tabs.
 */
function Indicator({ hrefs, home }: { hrefs: readonly string[]; home: string }) {
  const pathname = usePathname();
  const index = hrefs.findIndex((href) => isActivePath(pathname, href, href === home ? "exact" : "prefix"));
  return (
    <span
      aria-hidden="true"
      style={{ "--tab": Math.max(index, 0) } as CSSProperties}
      className={cn(
        "pointer-events-none absolute inset-y-1.5 start-1.5 w-[calc((100%-0.75rem)/5)] translate-x-[calc(var(--tab)*100%)] rounded-full bg-secondary transition-[translate,opacity] duration-(--motion-slow) ease-snap rtl:-translate-x-[calc(var(--tab)*100%)]",
        index < 0 && "opacity-0",
      )}
    />
  );
}

/**
 * Mobile bottom navigation (A+C, ADR 0017): a floating glass pill with five
 * tabs and a sliding indicator. Hidden from md up, where the header has the
 * links. Pages keep clear of it with the --tabbar-space token.
 */
export function TabBar() {
  const locale = useLocale();
  const t = useT();
  const home = localeHref(locale, "/");
  const hrefs = TAB_LINKS.map((tab) => localeHref(locale, tab.href));

  return (
    <nav
      data-tab-bar
      aria-label={t("nav.tabs")}
      className="fixed inset-x-3 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-full bg-card/88 shadow-(--shadow-overlay) backdrop-blur-xl md:hidden print:hidden"
    >
      <ul className="relative grid grid-cols-5 p-1.5">
        <Suspense fallback={null}>
          <Indicator hrefs={hrefs} home={home} />
        </Suspense>
        {TAB_LINKS.map((tab, i) => {
          const href = hrefs[i] ?? home;
          const Icon = ICONS[tab.icon];
          return (
            <li key={tab.href} className="relative">
              <ActiveLink
                href={href}
                match={href === home ? "exact" : "prefix"}
                className={(active) =>
                  cn(
                    "flex h-12 press flex-col items-center justify-center gap-1 rounded-full text-[0.6875rem] leading-none font-semibold transition-colors duration-(--motion-fast)",
                    active ? "text-foreground" : "text-muted-foreground",
                  )
                }
              >
                {(active) => (
                  <>
                    <Icon
                      aria-hidden="true"
                      className={cn(
                        "size-5.5 transition-[translate,color] duration-(--motion-base) ease-snap",
                        active && "-translate-y-px text-primary",
                      )}
                    />
                    <span className="max-w-full truncate px-1">{t(tab.label)}</span>
                  </>
                )}
              </ActiveLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
