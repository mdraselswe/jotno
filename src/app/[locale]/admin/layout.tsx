import type { SectionLink } from "@/components/layout/section-nav";
import { ROUTES } from "@/config/routes";
import { AdminSectionLayout } from "@/features/admin";

const LINKS: readonly SectionLink[] = [
  { href: ROUTES.admin, label: "admin.home", icon: "gauge", exact: true },
  {
    href: ROUTES.adminConsults,
    label: "monitor.title",
    icon: "chats",
    group: "section.group.work",
    area: "consults",
  },
  { href: ROUTES.adminHelp, label: "help.admin.title", icon: "help", area: "help" },
  { href: ROUTES.adminReports, label: "admin.reports", icon: "reports", area: "reports" },
  { href: ROUTES.adminAppointments, label: "manage.appointments", icon: "calendar", area: "appointments" },
  {
    href: ROUTES.adminUsers,
    label: "manage.users",
    icon: "users",
    group: "section.group.people",
    area: "users",
  },
  { href: ROUTES.adminVets, label: "admin.vets", icon: "vets", area: "vets" },
  { href: ROUTES.adminBvc, label: "adminui.bvc.title", icon: "verified", area: "vets" },
  { href: ROUTES.adminFeatured, label: "admin.featured", icon: "featured", area: "featured" },
  { href: ROUTES.adminReferrals, label: "grow.nav.referrals", icon: "invite", area: "referrals" },
  {
    href: ROUTES.adminPayments,
    label: "payAdmin.title",
    icon: "payments",
    group: "section.group.money",
    area: "payments",
  },
  { href: ROUTES.adminPayouts, label: "admin.payouts", icon: "payouts", area: "payments" },
  { href: ROUTES.adminShop, label: "admin.shop", icon: "shop", group: "section.group.content", area: "shop" },
  { href: ROUTES.adminArticles, label: "manage.articles", icon: "articles", area: "articles" },
  {
    href: ROUTES.adminSettings,
    label: "settingsAdmin.title",
    icon: "settings",
    group: "section.group.system",
    area: "settings",
  },
  { href: ROUTES.adminTeam, label: "team.title", icon: "shield", area: "team" },
  { href: ROUTES.adminAudit, label: "admin.audit", icon: "audit", area: "audit" },
];

export default function AdminLayout({ children }: LayoutProps<"/[locale]/admin">) {
  return <AdminSectionLayout links={LINKS}>{children}</AdminSectionLayout>;
}
