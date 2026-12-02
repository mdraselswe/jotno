import { ArrowLeft, PenLine } from "lucide-react";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/app-ui";
import { SuspenseReveal } from "@/components/motion/suspense-reveal";
import { ButtonLink } from "@/components/ui/button-link";
import { ROUTES } from "@/config/routes";
import { ArticleForm, ArticleFormSkeleton, EMPTY_ARTICLE } from "@/features/articles";
import { requireVet } from "@/features/providers/server";
import { getLocale, getT } from "@/i18n/server";
import { localeHref } from "@/lib/locale-href";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("vet.articles"), robots: { index: false } };
}

async function NewArticle() {
  const locale = await getLocale();
  const t = await getT();
  // The vet check is a database round trip: the empty form shows at once and only
  // the publish button waits for it (a non-vet is still sent away, by VetOnly).
  const vet = requireVet(locale, localeHref(locale, ROUTES.vetNewArticle));
  const canPublish = vet.then(
    ({ provider }) => provider.status === "verified",
    () => false,
  );
  return (
    <div className="grid gap-6">
      <PageHeader
        icon={PenLine}
        eyebrow={
          <ButtonLink
            href={localeHref(locale, ROUTES.vetArticles)}
            variant="link"
            size="xs"
            className="h-auto px-0"
          >
            <ArrowLeft aria-hidden="true" className="rtl:rotate-180" />
            {t("vetui.art.all")}
          </ButtonLink>
        }
        title={t("art.new")}
        sub={t("vetui.art.editorSub")}
      />
      <Suspense fallback={null}>
        <VetOnly vet={vet} />
      </Suspense>
      <ArticleForm id={null} initial={EMPTY_ARTICLE} published={false} canPublish={canPublish} />
    </div>
  );
}

/** Waits for the vet check; its redirect (signed out, not a vet) happens here. */
async function VetOnly({ vet }: { vet: Promise<unknown> }) {
  await vet;
  return null;
}

export default function NewArticlePage() {
  return (
    <SuspenseReveal fallback={<ArticleFormSkeleton />}>
      <NewArticle />
    </SuspenseReveal>
  );
}
