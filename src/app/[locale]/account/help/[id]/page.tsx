import { Private } from "@/components/layout/private-page";
import { HelpTicketView } from "@/features/help/server";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("help.title"), robots: { index: false } };
}

async function Ticket({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <HelpTicketView id={id} vet={false} />;
}

export default function HelpTicketPage({ params }: PageProps<"/[locale]/account/help/[id]">) {
  return (
    <Private rows={4}>
      <Ticket params={params} />
    </Private>
  );
}
