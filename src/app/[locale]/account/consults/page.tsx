import { MessageCircleQuestion, MessagesSquare, Stethoscope, Zap } from "lucide-react";
import { EmptyState } from "@/components/layout/app-ui";
import { ConsultList } from "@/components/layout/consult-list";
import { GroupedRow, GroupedSection, IconTile } from "@/components/layout/grouped-list";
import { Private, PrivateHeading } from "@/components/layout/private-page";
import { ButtonLink } from "@/components/ui/button-link";
import { business } from "@/config";
import { ROUTES } from "@/config/routes";
import { requireViewer } from "@/features/auth/server";
import { listOwnerConsults } from "@/features/consults/server";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";
import { taka } from "@/lib/money";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata() {
  const t = await getT();
  return pageMetadata(t("consult.listTitle"), t("consult.listSub"), ROUTES.consults, await getLocale());
}

async function Consults() {
  const locale = await getLocale();
  const t = await getT();
  const fmt = await getFormatter();
  const viewer = await requireViewer(locale, localeHref(locale, ROUTES.consults));
  const items = await listOwnerConsults(viewer.id);
  const findVet = (
    <ButtonLink href={localeHref(locale, ROUTES.vets)} variant="brand">
      <Stethoscope aria-hidden="true" />
      {t("nav.vets")}
    </ButtonLink>
  );
  return (
    <div className="grid gap-6">
      <PrivateHeading
        title={t("consult.listTitle")}
        sub={t("consult.listSub")}
        icon={MessagesSquare}
        action={items.length > 0 ? findVet : undefined}
      />
      {items.length === 0 ? (
        <EmptyState
          icon={MessagesSquare}
          title={t("chatui.list.empty")}
          body={t("chatui.list.emptyBody")}
          action={findVet}
        />
      ) : (
        // Desktop: the inbox beside a rail of ways to start a new one, like the account home.
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_18.75rem] xl:items-start">
          <ConsultList items={items} locale={locale} t={t} fmt={fmt} side="owner" />
          <aside className="xl:sticky xl:top-24">
            <GroupedSection id="new-chat-h" title={t("ownerui.quick.title")}>
              <GroupedRow
                href={localeHref(locale, ROUTES.vets)}
                lead={<IconTile icon={Stethoscope} tone="blue" />}
                title={t("ownerui.quick.find")}
                sub={t("ownerui.quick.findHint")}
              />
              <GroupedRow
                href={localeHref(locale, ROUTES.ask)}
                lead={<IconTile icon={MessageCircleQuestion} tone="violet" />}
                title={t("ownerui.quick.ask")}
                sub={t("ownerui.quick.askHint")}
              />
              {business.quick.enabled ? (
                <GroupedRow
                  href={localeHref(locale, ROUTES.quick)}
                  lead={<IconTile icon={Zap} tone="amber" />}
                  title={t("quick.ctaTitle", { fee: taka(fmt, business.quick.fee) })}
                  sub={t("quick.ctaSub", { n: business.quick.answerMinutes })}
                />
              ) : null}
            </GroupedSection>
          </aside>
        </div>
      )}
    </div>
  );
}

export default function OwnerConsultsPage() {
  return (
    <Private>
      <Consults />
    </Private>
  );
}
