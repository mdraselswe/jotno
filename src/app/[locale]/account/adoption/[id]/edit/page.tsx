import { Pencil } from "lucide-react";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/app-ui";
import { features } from "@/config";
import { editAdoptionPath } from "@/config/routes";
import { AdoptionForm, AdoptionRulesBanner, SafetyChecklist } from "@/features/adoption";
import { getOwnAdoption } from "@/features/adoption/server";
import { requireViewer } from "@/features/auth/server";
import { petAge, PetFormSkeleton } from "@/features/pets";
import { getLocale, getT } from "@/i18n/server";
import { dhakaDay } from "@/lib/dhaka";
import { localeHref } from "@/lib/locale-href";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("adopt.form.editTitle"), robots: { index: false } };
}

async function EditPost({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [locale, t] = await Promise.all([getLocale(), getT()]);
  const viewer = await requireViewer(locale, localeHref(locale, editAdoptionPath(id)));
  const post = await getOwnAdoption(viewer.id, id);
  // A post an admin took down, or one that found a home, can't be changed.
  if (!post || post.status === "hidden" || post.status === "adopted") notFound();
  return (
    <div className="grid gap-6">
      <PageHeader title={t("adopt.form.editTitle")} sub={t("adopt.form.editSub")} icon={Pencil} />
      <AdoptionRulesBanner t={t} locale={locale} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
        <AdoptionForm
          postId={post.id}
          initialAge={petAge(post.birthDate, dhakaDay(new Date()))}
          initial={{
            patientId: post.patientId,
            name: post.name,
            speciesId: post.speciesId,
            breedId: post.breedId,
            sex: post.sex,
            birthDate: post.birthDate,
            vaccinated: post.vaccinated,
            neutered: post.neutered,
            districtId: post.districtId,
            areaId: post.areaId,
            description: post.description,
            photoPaths: post.photoPaths,
            contactPhone: post.contactPhone,
            onWhatsapp: post.onWhatsapp,
          }}
        />
        <SafetyChecklist who="owner" t={t} locale={locale} className="xl:sticky xl:top-24" />
      </div>
    </div>
  );
}

export default function EditAdoptionPage({ params }: PageProps<"/[locale]/account/adoption/[id]/edit">) {
  if (!features.adoption) notFound();
  return (
    <Suspense fallback={<PetFormSkeleton />}>
      <EditPost params={params} />
    </Suspense>
  );
}
