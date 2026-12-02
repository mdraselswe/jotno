import { LifeBuoy } from "lucide-react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/app-ui";
import { SuspenseReveal } from "@/components/motion/suspense-reveal";
import { adminHelpPath, ROUTES } from "@/config/routes";
import { AdminDetailSkeleton, BackLink, FactList } from "@/features/admin";
import { adminMetadata } from "@/features/admin/server";
import { requireArea } from "@/features/auth/server";
import { AssignControl, HelpStatusBadge, HelpThread, TeamReply, TicketStatusButton } from "@/features/help";
import { adminTicket } from "@/features/help/server";
import { getFormatter, getLocale, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";

export async function generateMetadata() {
  return adminMetadata("help.admin.title");
}

async function Ticket({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, locale, t, fmt] = await Promise.all([params, getLocale(), getT(), getFormatter()]);
  const me = await requireArea("help", locale, localeHref(locale, adminHelpPath(id)));
  const x = await adminTicket(id);
  if (!x) notFound();
  const solved = x.status === "resolved";

  return (
    <div className="grid max-w-4xl gap-6">
      <BackLink href={localeHref(locale, ROUTES.adminHelp)}>{t("help.admin.title")}</BackLink>
      <PageHeader title={x.subject} icon={LifeBuoy} actions={<HelpStatusBadge status={x.status} t={t} />} />
      <section className="grid gap-4 rounded-(--radius-2xl) bg-card p-4 shadow-(--shadow-card) sm:p-5">
        <FactList
          items={[
            { label: t("help.kind"), value: t(`help.kind.${x.kind as "bug"}`) },
            {
              label: t("help.who"),
              value: `${x.name ?? "—"} (${t(`manage.role.${x.role as "owner"}`)})`,
            },
            { label: t("team.addLabel"), value: [x.email, x.phone].filter(Boolean).join(" · ") || "—" },
            { label: t("help.from"), value: x.pagePath },
            { label: t("help.device"), value: x.device },
            {
              label: t("help.when"),
              value: fmt.date(x.updatedAt, { dateStyle: "medium", timeStyle: "short" }),
            },
          ]}
        />
        <div className="flex flex-wrap items-end gap-3">
          <AssignControl ticketId={x.id} assignedTo={x.assignedTo} me={me.id} admins={x.admins} />
          <TicketStatusButton ticketId={x.id} solved={solved} />
        </div>
      </section>
      <HelpThread messages={x.messages} t={t} fmt={fmt} viewer="admin" />
      <section className="rounded-(--radius-2xl) bg-card p-4 shadow-(--shadow-card) sm:p-5">
        <TeamReply ticketId={x.id} />
      </section>
    </div>
  );
}

export default async function AdminHelpTicketPage({ params }: PageProps<"/[locale]/admin/help/[id]">) {
  const t = await getT();
  return (
    <SuspenseReveal fallback={<AdminDetailSkeleton label={t("loading.label")} />}>
      <Ticket params={params} />
    </SuspenseReveal>
  );
}
