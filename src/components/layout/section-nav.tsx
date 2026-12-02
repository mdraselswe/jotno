"use client";

import {
  BadgeCheck,
  BarChart3,
  BookOpen,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  CreditCard,
  FileText,
  Flag,
  Gauge,
  Gift,
  HandCoins,
  LifeBuoy,
  HeartHandshake,
  LayoutDashboard,
  MessageCircleQuestion,
  MessagesSquare,
  Package,
  PawPrint,
  ScrollText,
  Settings,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Siren,
  Sparkles,
  Stethoscope,
  type LucideIcon,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, type ReactNode, type RefObject } from "react";
import type { AppRoute } from "@/config/routes";
import { useLocale, useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import { localeHref } from "@/lib/locale-href";
import { cn } from "@/lib/utils";
import { ActiveLink } from "./active-link";

/** Icons a section link can use (names, so server layouts can pass them). */
export const SECTION_ICONS = {
  overview: LayoutDashboard,
  gauge: Gauge,
  pets: PawPrint,
  chats: MessagesSquare,
  calendar: CalendarDays,
  schedule: CalendarClock,
  orders: Package,
  settings: Settings,
  profile: UserRound,
  questions: MessageCircleQuestion,
  earnings: Wallet,
  articles: BookOpen,
  featured: Sparkles,
  users: Users,
  vets: Stethoscope,
  verified: BadgeCheck,
  payments: CreditCard,
  payouts: HandCoins,
  reports: Flag,
  shop: ShoppingBag,
  audit: ScrollText,
  shield: ShieldCheck,
  stats: BarChart3,
  list: ClipboardList,
  file: FileText,
  invite: Gift,
  promote: Share2,
  quick: Siren,
  adoption: HeartHandshake,
  help: LifeBuoy,
} satisfies Record<string, LucideIcon>;

export type SectionIcon = keyof typeof SECTION_ICONS;

export interface SectionLink {
  href: AppRoute;
  label: MessageKey;
  icon?: SectionIcon;
  /** Heading of the group this link starts (sidebar only). */
  group?: MessageKey;
  /** Only this exact page counts as current (for the section's home). */
  exact?: boolean;
  /** The admin area it belongs to (admin menu only; hidden from admins without it). */
  area?: string;
}

/**
 * Phones: a sticky row of icon chips under the header (scrolls sideways; the
 * current one is scrolled into view and filled).
 */
function ChipNav({ links, label }: { links: readonly SectionLink[]; label: MessageKey }) {
  const locale = useLocale();
  const t = useT();
  const row = useRef<HTMLUListElement>(null);

  // Bring the current chip into view without moving the page.
  useEffect(() => {
    const list = row.current;
    const current = list?.querySelector<HTMLElement>("[aria-current=page]");
    if (!list || !current) return;
    list.scrollLeft = current.offsetLeft - list.clientWidth / 2 + current.clientWidth / 2;
  });

  return (
    <nav
      aria-label={t(label)}
      className="sticky top-[4.25rem] z-30 -mx-4 min-w-0 bg-background/88 px-4 py-2 backdrop-blur-xl lg:hidden"
    >
      <ul
        ref={row}
        className="-my-1 flex [scrollbar-width:none] gap-1.5 overflow-x-auto scroll-smooth px-0.5 py-1"
      >
        {links.map((link) => {
          const Icon = SECTION_ICONS[link.icon ?? "list"];
          return (
            <li key={link.href} className="shrink-0">
              <ActiveLink
                href={localeHref(locale, link.href)}
                match={link.exact ? "exact" : "prefix"}
                className={(active) =>
                  cn(
                    "flex h-10 press items-center gap-2 rounded-full px-3.5 text-sm font-semibold whitespace-nowrap transition-[background-color,color,box-shadow,scale] duration-(--motion-fast)",
                    active
                      ? "bg-primary text-primary-foreground shadow-(--shadow-primary)"
                      : "bg-card text-foreground/80 shadow-(--shadow-control) hover:text-foreground",
                  )
                }
              >
                <Icon aria-hidden="true" className="size-4" />
                {t(link.label)}
              </ActiveLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * The sidebar's highlight follows the current row: after each navigation it
 * measures the row marked aria-current and slides there (snap curve), the
 * way the prototype's 236px sidebar does. Reads the path, so it streams in
 * under Suspense; until then (and with no current row) it is hidden.
 */
function HighlightSync({ list }: { list: RefObject<HTMLDivElement | null> }) {
  const pathname = usePathname();
  useEffect(() => {
    const ul = list.current;
    if (!ul) return;
    const place = () => {
      const current = ul.querySelector<HTMLElement>("[aria-current=page]");
      if (!current) {
        ul.style.setProperty("--hl-o", "0");
        return;
      }
      ul.style.setProperty("--hl-y", `${current.offsetTop}px`);
      ul.style.setProperty("--hl-h", `${current.offsetHeight}px`);
      ul.style.setProperty("--hl-o", "1");
    };
    // ActiveLink marks the row in the same commit; wait one frame for layout.
    const frame = requestAnimationFrame(place);
    return () => cancelAnimationFrame(frame);
  }, [pathname, list]);
  return null;
}

/** Desktop: a sticky sidebar with grouped rows and a sliding highlight. */
function SideNav({
  links,
  label,
  title,
  titleIcon,
}: {
  links: readonly SectionLink[];
  label: MessageKey;
  title?: MessageKey;
  titleIcon?: SectionIcon;
}) {
  const locale = useLocale();
  const t = useT();
  const TitleIcon = titleIcon ? SECTION_ICONS[titleIcon] : null;
  const list = useRef<HTMLDivElement>(null);
  return (
    <nav aria-label={t(label)} className="sticky top-24 hidden self-start lg:block">
      <div className="grid gap-1 rounded-(--radius-3xl) bg-card p-2 shadow-(--shadow-card)">
        {title ? (
          <p className="flex items-center gap-2.5 px-2.5 pt-2 pb-3 font-heading text-lg font-bold">
            {TitleIcon ? (
              <span className="grid size-[2.125rem] place-items-center rounded-[0.625rem] bg-tile-blue text-white">
                <TitleIcon aria-hidden="true" className="size-[1.125rem]" />
              </span>
            ) : null}
            {t(title)}
          </p>
        ) : null}
        <div ref={list} className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-(--hl-h,2.75rem) translate-y-(--hl-y,0) rounded-(--radius-lg) bg-secondary opacity-(--hl-o,0) transition-[translate,height,opacity] duration-(--motion-slow) ease-snap"
          />
          <Suspense fallback={null}>
            <HighlightSync list={list} />
          </Suspense>
          <ul className="grid gap-0.5">
            {links.map((link) => {
              const Icon = SECTION_ICONS[link.icon ?? "list"];
              return (
                <li key={link.href}>
                  {link.group ? (
                    <p className="px-2.5 pt-4 pb-1.5 text-xs font-semibold text-muted-foreground">
                      {t(link.group)}
                    </p>
                  ) : null}
                  <ActiveLink
                    href={localeHref(locale, link.href)}
                    match={link.exact ? "exact" : "prefix"}
                    className={(active) =>
                      cn(
                        "group relative flex h-11 items-center gap-3 rounded-(--radius-lg) px-2.5 text-[0.9375rem] font-medium transition-[background-color,color] duration-(--motion-fast)",
                        active
                          ? "font-semibold text-foreground"
                          : "text-foreground/75 hover:bg-muted/70 hover:text-foreground",
                      )
                    }
                  >
                    {(active) => (
                      <>
                        <Icon
                          aria-hidden="true"
                          className={cn(
                            "size-[1.1875rem] shrink-0 transition-colors duration-(--motion-fast)",
                            active ? "text-primary" : "text-muted-foreground",
                          )}
                        />
                        <span className="truncate">{t(link.label)}</span>
                      </>
                    )}
                  </ActiveLink>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </nav>
  );
}

/** Kept for pages that only want the chip row. */
export function SectionNav({ links, label }: { links: readonly SectionLink[]; label: MessageKey }) {
  return <ChipNav links={links} label={label} />;
}

/**
 * Layout for a private area (account, vet dashboard, admin): a sidebar from
 * lg up, a sticky chip row on phones and tablets, the page beside/below.
 */
export function SectionLayout({
  links,
  label,
  title,
  titleIcon,
  children,
}: {
  links: readonly SectionLink[];
  label: MessageKey;
  title?: MessageKey;
  titleIcon?: SectionIcon;
  children: ReactNode;
}) {
  return (
    <div className="container-page grid grid-cols-[minmax(0,1fr)] gap-4 pt-3 pb-10 lg:grid-cols-[14.75rem_minmax(0,1fr)] lg:gap-8 lg:py-10 print:block print:p-0">
      <div className="contents print:hidden">
        <ChipNav links={links} label={label} />
        <SideNav links={links} label={label} title={title} titleIcon={titleIcon} />
      </div>
      <div className="grid min-w-0 content-start gap-6">{children}</div>
    </div>
  );
}
