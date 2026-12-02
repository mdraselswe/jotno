import { siteSchema, type SiteConfig } from "./schema.ts";

/**
 * ✏️ The main file to edit for a new project: brand, colours, languages,
 * contact, SEO and render mode. Everything here is validated by `siteSchema`.
 * Fonts: src/config/fonts.ts · UI text: src/i18n/messages · page content: src/content.
 */
const site: SiteConfig = {
  name: "Jotno",
  shortName: "Jotno",
  /** Web app manifest and package description. Page meta text is `meta.description` in each language file. */
  description: "Verified vets near you, answers to pet questions and paid chat with a vet, in Bangla.",
  // Until the domain is bought, the deploy sets NEXT_PUBLIC_SITE_URL to the workers.dev address.
  url: "https://jotnocare.com",
  /** demo.jotnocare.com: the only deploy where one-click demo sign-in works. */
  demoHost: "demo.jotnocare.com",
  i18n: {
    defaultLocale: "bn",
    locales: ["bn", "en"],
    timeZone: "Asia/Dhaka",
    currency: "BDT",
  },
  render: "server",
  renderLocked: true,
  host: "cloudflare",
  privatePaths: ["/account", "/dashboard", "/admin", "/chat", "/onboarding", "/pay", "/api", "/auth", "/rx"],
  theme: {
    defaultMode: "light",
    // A+C (ADR 0017): one action blue (#3550D6, 6.4:1 with white) on a cool
    // grouped grey page (#F3F3F8, Apple Health) and near-black in dark mode.
    primary: { light: "oklch(0.5 0.207 268.6)", dark: "oklch(0.74 0.14 274)" },
    primaryForeground: { light: "oklch(0.99 0 0)", dark: "oklch(0.2 0.07 272)" },
    background: { light: "#f3f3f8", dark: "#0e0e12" },
    // Sunny yellow (doodle-footer reference): highlights, the logo's cross, the footer.
    highlight: { light: "oklch(0.89 0.16 92)", dark: "oklch(0.86 0.15 92)" },
    highlightForeground: { light: "oklch(0.2 0.004 70)", dark: "oklch(0.2 0.004 70)" },
  },
  contact: {
    email: "hello@jotnocare.com",
  },
  socials: [{ kind: "facebook", url: "https://facebook.com/jotnocare" }],
  seo: {
    title: "Jotno · যত্ন: verified vets near you",
    keywords: [
      "vet",
      "veterinary",
      "vet near me",
      "online vet",
      "Dhaka",
      "Bangladesh",
      "pet",
      "ভেট",
      "পশু ডাক্তার",
      "পশু হাসপাতাল",
      "অনলাইন ভেট",
      "বিড়ালের ডাক্তার",
      "কুকুরের ডাক্তার",
      "গরুর ডাক্তার",
      "ভেটেরিনারি ডাক্তার",
      "পেট শপ",
      "ক্যাট ফুড",
      "pet shop Bangladesh",
      "cat food price in Bangladesh",
      "pashu daktar",
      "vet BD",
    ],
    indexNowKey: "ec52db68656dcce1fcc4f8ac53c275b4",
  },
};

export const siteConfig = siteSchema.parse(site);
