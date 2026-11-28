import { HeartHandshake } from "lucide-react";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/app-ui";
import { features } from "@/config";
import { ROUTES } from "@/config/routes";
import { AdoptionForm, AdoptionRulesBanner, isAdoptionSpecies, SafetyChecklist } from "@/features/adoption";
import { requireViewer } from "@/features/auth/server";
import { petAge, PetFormSkeleton } from "@/features/pets";
import { getPet } from "@/features/pets/server";
import { getLocale, getT } from "@/i18n/server";
import { dhakaDay } from "@/lib/dhaka";
import { localeHref } from "@/lib/locale-href";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata() {
  const t = await getT();
  return pageMetadata(
    t("adopt.form.newTitle"),
    t("adopt.form.newSub"),
    ROUTES.newAdoption,
    await getLocale(),
  );
}

async function NewPost({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [locale, t, sp] = await Promise.all([getLocale(), getT(), searchParams]);
  const petId = typeof sp.pet === "string" ? sp.pet : null;
  const here = `${localeHref(locale, ROUTES.newAdoption)}/${petId ? `?pet=${encodeURIComponent(petId)}` : ""}`;
  const viewer = await requireViewer(locale, here);
  const found = petId ? await getPet(viewer.id, petId) : null;
  const pet = found?.pet ?? null;
  const usablePet = pet && isAdoptionSpecies(pet.speciesId) ? pet : null;
  const birthDate = usablePet?.birthDate ?? null;
  return (
    <div className="grid gap-6">
      <PageHeader title={t("adopt.form.newTitle")} sub={t("adopt.form.newSub")} icon={HeartHandshake} />
      <AdoptionRulesBanner t={t} locale={locale} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
        <AdoptionForm
          fromPetName={usablePet?.name}
          initialAge={petAge(birthDate, dhakaDay(new Date()))}
          initial={{
            patientId: usablePet?.id ?? null,
            name: usablePet?.name ?? "",
            speciesId: usablePet?.speciesId ?? null,
            breedId: usablePet?.breedId ?? null,
            sex: usablePet?.sex ?? "unknown",
            birthDate,
            vaccinated: Boolean(found?.records.some((r) => r.kind === "vaccine" && r.givenOn)),
            neutered: false,
            districtId: viewer.homeDistrictId,
            areaId: viewer.homeAreaId,
            description: "",
            photoPaths: usablePet?.photoPath ? [usablePet.photoPath] : [],
            contactPhone: viewer.phone ?? "",
            onWhatsapp: true,
          }}
        />
        <SafetyChecklist who="owner" t={t} locale={locale} className="xl:sticky xl:top-24" />
      </div>
    </div>
  );
}

export default function NewAdoptionPage({ searchParams }: PageProps<"/[locale]/account/adoption/new">) {
  if (!features.adoption) notFound();
  return (
    <Suspense fallback={<PetFormSkeleton />}>
      <NewPost searchParams={searchParams} />
    </Suspense>
  );
}
