import { Private } from "@/components/layout/private-page";
import { HelpHome } from "@/features/help/server";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("help.title"), robots: { index: false } };
}

async function Help({ searchParams }: { searchParams: Promise<{ from?: string | string[] }> }) {
  const { from } = await searchParams;
  return <HelpHome vet={false} from={typeof from === "string" ? from : undefined} />;
}

export default function HelpPage({ searchParams }: PageProps<"/[locale]/account/help">) {
  return (
    <Private rows={3}>
      <Help searchParams={searchParams} />
    </Private>
  );
}
