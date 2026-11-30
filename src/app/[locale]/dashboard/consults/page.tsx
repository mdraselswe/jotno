import { MessageCircleQuestion, MessagesSquare, Siren } from "lucide-react";
import { EmptyState, StatusBadge } from "@/components/layout/app-ui";
import { ConsultList, type ConsultRowData } from "@/components/layout/consult-list";
import { GroupCaption, GroupedRow, GroupedSection, IconTile } from "@/components/layout/grouped-list";
import { Private, PrivateHeading } from "@/components/layout/private-page";
import { business } from "@/config";
import { ROUTES } from "@/config/routes";
import { FollowUpDueList, listVetConsults } from "@/features/consults/server";
import { requireVet } from "@/features/providers/server";
import type { Formatter, Translate } from "@/i18n";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";
import { pageMetadata } from "@/lib/metadata";
import { taka } from "@/lib/money";

export async function generateMetadata() {
  const t = await getT();
  return pageMetadata(t("consult.vetListTitle"), t("vet.waiting"), ROUTES.vetConsults, await getLocale());
}

/** One group of the inbox: a caption with its count, then the chats. */
function Group({
  id,
  title,
  items,
  tone = "neutral",
  locale,
  t,
  fmt,
}: {
  id: string;
  title: string;
  items: ConsultRowData[];
  tone?: "danger" | "success" | "neutral";
  locale: string;
  t: Translate;
  fmt: Formatter;
}) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={id} className="grid min-w-0">
      <GroupCaption id={id}>
        {title}
        <StatusBadge tone={tone}>{fmt.number(items.length)}</StatusBadge>
      </GroupCaption>
      <ConsultList items={items} locale={locale} t={t} fmt={fmt} side="vet" />
    </section>
  );
}

async function Consults() {
  const locale = await getLocale();
  const t = await getT();
  const fmt = await getFormatter();
  const { viewer, provider } = await requireVet(locale, localeHref(locale, ROUTES.vetConsults));
  const items = await listVetConsults(provider.id, viewer.id);
  // What needs the vet now comes first: nobody has answered yet, then open chats, then the rest.
  const waiting = items.filter((c) => c.status === "active" && !c.firstReplyAt);
  const open = items.filter((c) => c.status === "active" && c.firstReplyAt);
  const earlier = items.filter((c) => c.status !== "active");
  const shared = { locale, t, fmt };
  return (
    <div className="grid gap-6">
      <PrivateHeading title={t("consult.vetListTitle")} icon={MessagesSquare} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_18.75rem]">
        <div className="grid min-w-0 gap-6">
          {items.length === 0 ? (
            <EmptyState
              icon={MessagesSquare}
              title={t("chatui.list.empty")}
              body={t("chatui.list.vetEmptyBody")}
            />
          ) : (
            <>
              <Group
                id="c-waiting"
                title={t("chatui.list.waiting")}
                items={waiting}
                tone="danger"
                {...shared}
              />
              <Group id="c-open" title={t("consult.status.active")} items={open} tone="success" {...shared} />
              <Group id="c-earlier" title={t("chatui.list.earlier")} items={earlier} {...shared} />
            </>
          )}
        </div>

        {/* Rail: follow-ups that are due, and other owners who need a vet */}
        <aside className="grid min-w-0 content-start gap-6 xl:sticky xl:top-24">
          <FollowUpDueList providerId={provider.id} locale={locale} />
          <GroupedSection id="c-more" title={t("chatui.list.moreWays")}>
            {business.quick.enabled ? (
              <GroupedRow
                href={localeHref(locale, ROUTES.vetQuick)}
                lead={<IconTile icon={Siren} tone="red" />}
                title={t("grow.nav.quick")}
                sub={t("quick.vetSub", { amount: taka(fmt, business.quick.vetShare) })}
              />
            ) : null}
            <GroupedRow
              href={localeHref(locale, ROUTES.vetQuestions)}
              lead={<IconTile icon={MessageCircleQuestion} tone="violet" />}
              title={t("vet.openQuestions")}
              sub={t("qa.vetSub")}
            />
          </GroupedSection>
        </aside>
      </div>
    </div>
  );
}

export default function VetConsultsPage() {
  return (
    <Private>
      <Consults />
    </Private>
  );
}
