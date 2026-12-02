import { z } from "zod";

/**
 * Schemas for every project-specific value. Config files are validated at
 * build time, so a typo fails the build instead of shipping.
 *
 * This file and the other files in src/config use only relative imports with
 * `.ts` extensions, so Node can run them directly in scripts/ (type stripping).
 */

export const RENDER_MODES = ["static", "server"] as const;
export type RenderMode = (typeof RENDER_MODES)[number];

export const HOSTS = ["vercel", "cloudflare", "other"] as const;
export type Host = (typeof HOSTS)[number];

export const THEME_MODES = ["system", "light", "dark"] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export const SOCIAL_KINDS = [
  "facebook",
  "instagram",
  "x",
  "linkedin",
  "youtube",
  "tiktok",
  "github",
  "whatsapp",
] as const;

const color = z.string().regex(/^(oklch|#|rgb|hsl)/, "Use an oklch(), hex, rgb() or hsl() colour");

export const siteSchema = z.object({
  /** Full brand name, used in titles and the footer. */
  name: z.string().min(1),
  /** Short name for the app icon label (≤ 12 characters reads best). */
  shortName: z.string().min(1).max(20),
  description: z.string().min(1),
  /** Production URL without a trailing slash. Can be overridden with NEXT_PUBLIC_SITE_URL. */
  url: z.url(),
  /**
   * Host of the pre-launch demo deploy (its own database, seeded accounts).
   * One-click demo sign-in works only when the site URL's host is this one.
   */
  demoHost: z.string().min(1).optional(),
  /**
   * Languages. Set with `pnpm locales <default> [others…]`.
   * The default locale has no URL prefix (`/about/`); the others do (`/en/about/`).
   */
  i18n: z
    .object({
      /** BCP 47 tag of the default language, e.g. "bn" or "en". Must be in `locales`. */
      defaultLocale: z.string().min(2),
      /** Every language the site is built in. Each needs src/i18n/messages/<locale>.ts. */
      locales: z.array(z.string().min(2)).min(1),
      /** IANA time zone for dates shown to people, e.g. "Asia/Dhaka". Store times in UTC. */
      timeZone: z.string().min(1),
      /** ISO 4217 currency for prices, e.g. "BDT". */
      currency: z.string().length(3),
    })
    .refine((v) => v.locales.includes(v.defaultLocale), "defaultLocale must be one of locales")
    .refine((v) => new Set(v.locales).size === v.locales.length, "locales must not repeat"),
  /**
   * How the site is built:
   * - "static": plain HTML files in out/, host anywhere (no server features)
   * - "server": full Next.js (Server Actions, route handlers, Cache Components)
   * Can be overridden with RENDER_MODE. Switch with `pnpm mode static|server`.
   */
  render: z.enum(RENDER_MODES),
  /**
   * false: CI also builds the other render mode, so code stays portable.
   * true: the project needs this mode (e.g. login, database); CI builds only it.
   * Set with `pnpm mode <mode> --lock`.
   */
  renderLocked: z.boolean(),
  /** Where it is deployed; `pnpm mode` writes that host's config file. */
  host: z.enum(HOSTS),
  /**
   * Paths that belong to one signed-in person (account, dashboard, admin, API).
   * The service worker never caches them, robots.txt disallows them, and they
   * match with or without a locale prefix. Prefix match: "/dashboard" covers "/dashboard/x".
   */
  privatePaths: z.array(z.string().regex(/^\/[^?#]*$/, 'Start with "/", no query')),
  theme: z.object({
    defaultMode: z.enum(THEME_MODES),
    /** Brand colour for buttons, links and focus rings, per theme. */
    primary: z.object({ light: color, dark: color }),
    /** Text colour on top of the brand colour, per theme. */
    primaryForeground: z.object({ light: color, dark: color }),
    /** Page background used for the app icon and browser UI, per theme. */
    background: z.object({ light: color, dark: color }),
    /** Second brand colour for warm highlights (badges, mascot, "available now"); `bg-highlight`. */
    highlight: z.object({ light: color, dark: color }),
    /** Text colour on top of the highlight colour, per theme. */
    highlightForeground: z.object({ light: color, dark: color }),
  }),
  contact: z.object({
    email: z.email().optional(),
    phone: z.string().optional(),
    address: z.string().optional(),
  }),
  socials: z.array(z.object({ kind: z.enum(SOCIAL_KINDS), url: z.url() })),
  seo: z.object({
    /** Fallback title (the home page title per language is `meta.title` in src/i18n/messages). */
    title: z.string().min(1),
    keywords: z.array(z.string()),
    /**
     * IndexNow key (Bing, Yandex, Seznam, Naver; Bing feeds ChatGPT search and
     * Copilot): served at /<key>.txt, new pages are announced with it. Public by design.
     */
    indexNowKey: z
      .string()
      .regex(/^[a-zA-Z0-9-]{8,128}$/)
      .optional(),
  }),
});

export type SiteConfig = z.infer<typeof siteSchema>;

export const TOAST_POSITIONS = [
  "top-left",
  "top-center",
  "top-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
] as const;
export type ToastPosition = (typeof TOAST_POSITIONS)[number];

export const featuresSchema = z.object({
  /** Light/dark switch in the header. */
  themeToggle: z.boolean(),
  /** Installable app: manifest, icons, service worker, offline support. */
  pwa: z.boolean(),
  /** "Install the app" card that pops up after a short visit (needs pwa). */
  installPrompt: z.object({
    enabled: z.boolean(),
    delaySeconds: z.number().int().min(0),
    /** Days to wait after "Not now" before showing it again. */
    snoozeDays: z.number().int().min(0),
  }),
  /** Animated notice when the connection drops, and "back online" when it returns. */
  offlineBanner: z.boolean(),
  /** Toast notifications (sonner). `position` is the default; any toast can pass its own. */
  toaster: z.object({ enabled: z.boolean(), position: z.enum(TOAST_POSITIONS) }),
  /** Free adoption posts (/adopt): pages, links and the home row (docs/adr/0013). */
  adoption: z.boolean(),
});

export type FeaturesConfig = z.infer<typeof featuresSchema>;

/* ─── Design knobs (src/config/design.ts, docs/design-system.md) ───────────
   Each knob changes a set of CSS tokens, so every component follows. Mixed
   together (plus colours and fonts) they give each project its own look. */
export const CONTROL_SHAPES = ["rounded", "pill"] as const;
export const BORDERS = ["none", "hairline", "bold"] as const;
export const ELEVATIONS = ["flat", "soft", "tactile", "offset", "glow"] as const;
export const DENSITIES = ["compact", "comfortable", "airy"] as const;
export const MOTIONS = ["crisp", "smooth", "bouncy"] as const;
export const TEXTURES = ["none", "grain", "grid", "dots"] as const;

export const designSchema = z.object({
  /** Base corner radius, e.g. "0.625rem". Cards, menus and dialogs scale from it. */
  radius: z.string().regex(/^\d*\.?\d+(rem|px)$/),
  /** Buttons, inputs, tabs: follow the radius, or fully round. */
  controlShape: z.enum(CONTROL_SHAPES),
  /** Lines around controls and cards: none (fills and shadows do the work), 1px, or 2px in the text colour. */
  border: z.enum(BORDERS),
  /** How things sit on the page: flat, soft shadows, tactile (light from above), offset sticker shadows, or glow. */
  elevation: z.enum(ELEVATIONS),
  /** Control height and padding. */
  density: z.enum(DENSITIES),
  /** Timing and easing: short and exact, smooth, or springy with overshoot. */
  motion: z.enum(MOTIONS),
  /** Page background pattern. */
  texture: z.enum(TEXTURES),
  /** Tint of the greys (borders, muted surfaces, text): hue 0–360, chroma 0 (pure grey) to 0.04. */
  neutral: z.object({ hue: z.number().min(0).max(360), chroma: z.number().min(0).max(0.04) }),
});
export type DesignConfig = z.infer<typeof designSchema>;

/* ─── Business rules (src/config/business.ts) ─────────────────────────────
   Prices, commissions and time windows. Money is integer poisha. */
const poisha = z.number().int().min(0);
export const businessSchema = z.object({
  consult: z.object({
    /** Jotno's share of a chat consult fee, in basis points (1500 = 15%). */
    commissionBps: z.number().int().min(0).max(10_000),
    /** How long a paid chat stays open. */
    openHours: z.number().int().min(1),
    /** Full automatic refund if the vet doesn't reply within this. */
    replyWindowMinutes: z.number().int().min(1),
    /** After this long with no reply the owner may switch vets or take the money back. */
    switchAfterMinutes: z.number().int().min(1),
    /** "I'll wait longer": each tap moves the automatic refund this much later. */
    extraWaitMinutes: z.number().int().min(1),
    /** The latest the automatic refund can be pushed to, counted from when the chat opened. */
    maxWaitMinutes: z.number().int().min(1),
    /** A switch waiting for the difference to be paid holds the automatic refund this long. */
    transferHoldMinutes: z.number().int().min(1),
    /** A vet who hands a chat off within this is "on time" in the admin report (never a penalty). */
    handoffGraceMinutes: z.number().int().min(0),
    /** Photos an owner can add when booking (sent as the chat's first messages). */
    intakePhotos: z.number().int().min(0).max(10),
    minFee: poisha,
    maxFee: poisha,
    /** Audio/video calls inside an open consult (WebRTC, peer to peer). */
    call: z.object({
      enabled: z.boolean(),
      /** Unanswered calls count as missed after this. */
      ringSeconds: z.number().int().min(15).max(120),
      /** A call with no heartbeat for this long is over (tab closed, phone off). */
      staleSeconds: z.number().int().min(30).max(600),
      /** A call counts as the vet's reply (no "no reply" refund) once both sides talked this long. */
      replySeconds: z.number().int().min(0).max(600),
    }),
    /** Voice messages in a chat (recorded in the browser, kept in the private bucket). */
    voice: z.object({
      enabled: z.boolean(),
      /** Recording stops by itself at this length. */
      maxSeconds: z.number().int().min(10).max(600),
      /** Shorter recordings are dropped (a tap by mistake). */
      minSeconds: z.number().int().min(0).max(10),
      /** The largest voice file the server accepts, in MB. */
      maxMb: z.number().int().min(1).max(10),
    }),
    /** Follow-up chats: the limits on the lower price a vet may set (docs/adr/0014). */
    followUp: z.object({
      /** The follow-up fee is at least this share of the vet's chat fee (basis points)… */
      minShareBps: z.number().int().min(0).max(10_000),
      /** …and never below this. */
      minFee: poisha,
      /** The days after a chat a vet may give for the lower price, and the default. */
      minDays: z.number().int().min(1),
      maxDays: z.number().int().min(1).max(90),
      defaultDays: z.number().int().min(1),
      /** Jotno keeps at least this from every follow-up. */
      minCommission: poisha,
      /** A prescription's "check again in N days" keeps the lower price open N + this many days. */
      rxGraceDays: z.number().int().min(0).max(14),
    }),
  }),
  appointment: z.object({
    /** Paid online to hold the slot; the visit fee is paid at the clinic. */
    bookingFee: poisha,
    /** How many days ahead people can book. */
    daysAhead: z.number().int().min(1),
    /** Slots that start sooner than this are not offered. */
    leadMinutes: z.number().int().min(0),
    /** The owner gets a push reminder this many hours before the visit (cron `frequent`). */
    reminderHours: z.number().int().min(1).max(48),
  }),
  payout: z.object({ minimum: poisha, weekday: z.number().int().min(0).max(6) }),
  featured: z.object({
    /** Packs a vet can buy, e.g. 7 days for ৳300. */
    packs: z.array(z.object({ days: z.number().int().min(1), price: poisha })).min(1),
    /** At most this many sponsored vets per district at once. */
    maxPerDistrict: z.number().int().min(1),
    /** A full district: vets may still buy, starting when a place frees, at most this many days ahead. */
    bookAheadDays: z.number().int().min(1),
  }),
  shop: z.object({
    deliveryInside: poisha,
    deliveryOutside: poisha,
    freeDeliveryFrom: poisha,
    /** District id for "inside" delivery (47 = Dhaka). */
    homeDistrictId: z.number().int(),
    /** Extra product photos after the main one. */
    galleryMax: z.number().int().min(0).max(12),
    /** Usual delivery time in days, shown on product pages. */
    deliveryDays: z
      .object({
        inside: z.object({ min: z.number().int().min(0), max: z.number().int().min(0) }),
        outside: z.object({ min: z.number().int().min(0), max: z.number().int().min(0) }),
      })
      .refine(
        (d) => d.inside.min <= d.inside.max && d.outside.min <= d.outside.max,
        "min must not exceed max",
      ),
    /** Days after delivery to report a wrong or damaged item. */
    returnDays: z.number().int().min(1),
  }),
  /**
   * A vet's own discount codes for their chats. Jotno's commission is on the
   * full fee, so a discount comes out of the vet's share, never Jotno's.
   */
  vetCoupon: z.object({
    enabled: z.boolean(),
    /** Largest discount, basis points of the fee (5000 = half). */
    maxBps: z.number().int().min(1).max(5_000),
    /** Longest a code may run. */
    maxDays: z.number().int().min(1).max(365),
    /** Most chats one code may be used for. */
    maxUses: z.number().int().min(1),
    /** Live codes a vet may have at once. */
    perVet: z.number().int().min(1),
  }),
  /**
   * Quick help: a short paid question any on-duty vet can answer. Self-funding:
   * the owner's payment is split between the vet and Jotno, nothing is subsidised.
   */
  quick: z
    .object({
      enabled: z.boolean(),
      /** What the owner pays. */
      fee: poisha,
      /** What the answering vet earns; Jotno keeps fee − vetShare. */
      vetShare: poisha,
      /** Nobody answered within this: the owner gets a free retry (or the money back). */
      answerMinutes: z.number().int().min(5),
      /** Nobody has answered yet: one more push to vets online and 24/7 clinics, and the team is told. */
      repushMinutes: z.number().int().min(1),
      /** Still nobody: the owner may put what they paid toward a full chat with a vet online now. */
      convertMinutes: z.number().int().min(1),
      /** The quick chat stays open this long after the vet's answer. */
      openMinutes: z.number().int().min(10),
      /** Messages the owner can send after the answer (follow-ups). */
      ownerMessages: z.number().int().min(1),
      photos: z.number().int().min(0).max(10),
    })
    .refine((q) => q.vetShare <= q.fee, "vetShare must not exceed fee")
    .refine(
      (q) => q.repushMinutes < q.convertMinutes && q.convertMinutes < q.answerMinutes,
      "quick help: repushMinutes < convertMinutes < answerMinutes",
    ),
  /**
   * Invites and Jotno points (৳1 each). Points only lower Jotno's own share, so
   * they never cost money that wasn't earned.
   */
  referral: z.object({
    /** To the inviter when the invited person signs up (waits until they add a pet, ask or pay). */
    signupPoints: z.number().int().min(0),
    /** To the inviter when the invited person pays for the first time. */
    firstPaidPoints: z.number().int().min(0),
    /** To the invited person, for their first order or chat. */
    welcomePoints: z.number().int().min(0),
    /** Sign-up points count for at most this many invites a month. */
    signupMonthlyCap: z.number().int().min(0),
    pointsExpireDays: z.number().int().min(1),
    /** Points can pay at most this share of a shop order subtotal (basis points). */
    orderSpendBps: z.number().int().min(0).max(10_000),
    /** …and at most this share of Jotno's commission on a chat or quick help. */
    commissionSpendBps: z.number().int().min(0).max(10_000),
    /** Commission on chats with owners a vet invited, once the vet reaches `vetOwnClientLevel`. */
    vetOwnClientBps: z.number().int().min(0).max(10_000),
    vetOwnClientLevel: z.enum(["star", "gold", "platinum"]),
    /** Paid invites needed for each level. */
    levels: z
      .object({
        star: z.number().int().min(1),
        gold: z.number().int().min(1),
        platinum: z.number().int().min(1),
      })
      .refine((l) => l.star < l.gold && l.gold < l.platinum, "levels must grow"),
    /** Invite points multiplier per level (basis points: 15000 = 1.5×). */
    multiplierBps: z.object({
      star: z.number().int().min(10_000),
      gold: z.number().int().min(10_000),
      platinum: z.number().int().min(10_000),
    }),
    /** Gold vets can turn on this many free featured days once a month. */
    goldFeaturedDays: z.number().int().min(0),
    /** An inviter with more sign-ups than this in a day shows on the admin's watch list. */
    watchPerDay: z.number().int().min(1),
  }),
  /** "Available now" turns itself off after this many hours. */
  availableHours: z.number().int().min(1).max(24),
  /** "Busy": shown offline this many minutes (also after a chat went unanswered). */
  busyMinutes: z
    .number()
    .int()
    .min(5)
    .max(24 * 60),
  /** Emergency hotline shown on the emergency page (optional). */
  emergencyHotline: z.string().optional(),
});
export type BusinessConfig = z.infer<typeof businessSchema>;
