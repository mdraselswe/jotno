import {
  Bell,
  Languages,
  LogOut,
  Palette,
  Settings as SettingsIcon,
  ShieldAlert,
  UserRound,
} from "lucide-react";
import { Suspense } from "react";
import { PageHeader, SectionCard } from "@/components/layout/app-ui";
import { LocaleSegment } from "@/components/layout/locale-switcher";
import { ThemeChoice } from "@/components/layout/theme-toggle";
import { Skeleton } from "@/components/ui/skeleton";
import { ROUTES } from "@/config/routes";
import { ProfileForm, SignOutButton } from "@/features/auth";
import { requireViewer } from "@/features/auth/server";
import { PushToggle } from "@/features/notifications";
import { getLocale, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata() {
  const t = await getT();
  return pageMetadata(t("settings.title"), t("settings.sub"), ROUTES.settings, await getLocale());
}

async function Settings() {
  const locale = await getLocale();
  const t = await getT();
  const viewer = await requireViewer(locale, localeHref(locale, ROUTES.settings));
  return (
    <div className="grid gap-6">
      <PageHeader title={t("settings.title")} sub={t("settings.sub")} icon={SettingsIcon} />
      {/* Desktop: the profile and account actions beside a rail of quick preferences, like the account home. */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_18.75rem] xl:items-start xl:gap-6">
        {/* Below xl the two columns dissolve: profile, preferences, then sign-out and the danger zone. */}
        <div className="grid min-w-0 gap-5 max-xl:contents">
          <SectionCard
            title={t("settings.profile")}
            description={
              viewer.email ? (
                // Long emails have no spaces to wrap at on a 360px phone.
                <span className="break-all">{t("ownerui.settings.email", { email: viewer.email })}</span>
              ) : (
                t("ownerui.settings.profileHint")
              )
            }
            icon={UserRound}
          >
            <ProfileForm
              initial={{
                fullName: viewer.fullName ?? "",
                phone: viewer.phone ?? "",
                districtId: viewer.homeDistrictId,
                areaId: viewer.homeAreaId,
                avatarPath: viewer.avatarPath,
                gender: viewer.gender,
              }}
            />
          </SectionCard>

          <div className="grid gap-5 max-xl:order-last md:grid-cols-2">
            <SectionCard
              title={t("nav.signOut")}
              description={t("ownerui.settings.signOutHint")}
              icon={LogOut}
            >
              <SignOutButton />
            </SectionCard>

            <SectionCard title={t("settings.danger")} icon={ShieldAlert}>
              <p className="text-sm text-pretty text-muted-foreground">{t("settings.dangerHint")}</p>
            </SectionCard>
          </div>
        </div>

        <aside className="grid min-w-0 content-start gap-5 md:max-xl:grid-cols-2 xl:sticky xl:top-24">
          <SectionCard
            title={t("ownerui.settings.language")}
            description={t("ownerui.settings.languageHint")}
            icon={Languages}
          >
            <div className="rounded-full bg-foreground/[0.06] p-[3px] dark:bg-foreground/10 [&_a]:rounded-full">
              <LocaleSegment />
            </div>
          </SectionCard>

          <SectionCard title={t("menu.theme")} description={t("ac.settings.themeHint")} icon={Palette}>
            <ThemeChoice />
          </SectionCard>

          <SectionCard
            title={t("settings.push")}
            description={t("settings.pushHint")}
            icon={Bell}
            className="md:max-xl:col-span-2"
          >
            <PushToggle />
          </SectionCard>
        </aside>
      </div>
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div role="status" className="grid gap-6">
      <div className="grid gap-2">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-5 w-72 max-w-full" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_18.75rem] xl:gap-6">
        <div className="grid gap-5">
          <Skeleton className="h-96 rounded-(--radius-2xl)" />
          <div className="grid gap-5 md:grid-cols-2">
            <Skeleton className="h-32 rounded-(--radius-2xl)" />
            <Skeleton className="h-32 rounded-(--radius-2xl)" />
          </div>
        </div>
        <div className="grid content-start gap-5">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-36 rounded-(--radius-2xl)" />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <Settings />
    </Suspense>
  );
}
