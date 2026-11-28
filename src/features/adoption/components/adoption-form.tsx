"use client";

import { Check, LoaderCircle, Send, Syringe } from "lucide-react";
import { useId, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { AreaPicker } from "@/components/forms/area-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { BREEDS } from "@/content/geo";
import { SEX_KEYS } from "@/features/pets";
import { ImageListUpload } from "@/features/uploads";
import { useFormatter, useLocale, useT } from "@/i18n/client";
import { dhakaDay } from "@/lib/dhaka";
import { cn } from "@/lib/utils";
import { createAdoption, updateAdoption } from "../server/actions";
import { ADOPTION_SPECIES, birthDateFromAge, findForbidden, LIMITS, type AdoptionInput } from "../rules";
import { PledgeCheckbox } from "./pledge-checkbox";

export interface AdoptionFormValues {
  patientId: string | null;
  name: string;
  speciesId: number | null;
  breedId: number | null;
  sex: "male" | "female" | "unknown";
  birthDate: string | null;
  vaccinated: boolean;
  neutered: boolean;
  districtId: number | null;
  areaId: number | null;
  description: string;
  photoPaths: string[];
  contactPhone: string;
  onWhatsapp: boolean;
}

/** A numbered part of the form. */
function Part({ n, title, sub, children }: { n: number; title: string; sub?: string; children: ReactNode }) {
  const fmt = useFormatter();
  return (
    <section className="grid gap-4 rounded-(--radius-2xl) bg-card p-5 shadow-(--shadow-card) ring-1 ring-foreground/6 sm:p-6">
      <div className="flex gap-3.5">
        <span
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-full bg-primary font-heading text-sm font-bold text-primary-foreground tabular-nums"
        >
          {fmt.number(n)}
        </span>
        <div className="grid gap-0.5">
          <h2 className="font-heading text-lg leading-snug font-semibold">{title}</h2>
          {sub ? <p className="text-sm text-pretty text-muted-foreground">{sub}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

/** A pill that toggles (species, sex, health). */
function Pill({
  on,
  onClick,
  children,
  role = "button",
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
  role?: "button" | "radio";
}) {
  return (
    <button
      type="button"
      role={role === "radio" ? "radio" : undefined}
      aria-pressed={role === "button" ? on : undefined}
      aria-checked={role === "radio" ? on : undefined}
      onClick={onClick}
      className={cn(
        "inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium ring-1 transition-colors duration-(--motion-fast) focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        on
          ? "bg-primary text-primary-foreground ring-primary"
          : "bg-card text-foreground/80 ring-foreground/12 hover:bg-muted",
      )}
    >
      {on ? <Check aria-hidden="true" className="size-4" /> : null}
      {children}
    </button>
  );
}

/**
 * Post a pet for free adoption, or edit a post. Every save needs the poster's
 * pledge. Money words and phone numbers in the text are caught here and again
 * on the server.
 */
export function AdoptionForm({
  initial,
  initialAge,
  postId,
  fromPetName,
}: {
  initial: AdoptionFormValues;
  /** The age `initial.birthDate` gives today (worked out on the server, so the HTML matches). */
  initialAge: { n: number; unit: "months" | "years" } | null;
  /** Editing this post (otherwise a new one). */
  postId?: string;
  /** Filled in from this pet's profile. */
  fromPetName?: string;
}) {
  const t = useT();
  const fmt = useFormatter();
  const locale = useLocale();
  const id = useId();
  const [v, setV] = useState(initial);
  const [age, setAge] = useState<{ n: string; unit: "months" | "years" }>({
    n: initialAge ? String(initialAge.n) : "",
    unit: initialAge?.unit ?? "months",
  });
  const [ageTouched, setAgeTouched] = useState(false);
  const [pledge, setPledge] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof AdoptionFormValues>(key: K, value: AdoptionFormValues[K]) =>
    setV((prev) => ({ ...prev, [key]: value }));

  const breeds = BREEDS.filter((b) => b.sp === v.speciesId);
  const name = (x: { en: string; bn: string }) => (locale === "bn" ? x.bn : x.en);
  const forbidden = findForbidden(`${v.name}\n${v.description}`);
  const descLength = v.description.trim().length;

  const birthDate = (): string | null => {
    if (!ageTouched) return initial.birthDate;
    const n = Number(age.n);
    return age.n.trim() !== "" && Number.isFinite(n) && n >= 0
      ? birthDateFromAge(Math.floor(n), age.unit, dhakaDay(new Date()))
      : null;
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading || pending) return;
    setError(null);
    const problem: Parameters<typeof t>[0] | null =
      v.speciesId === null
        ? "adopt.err.species"
        : v.photoPaths.length === 0
          ? "adopt.err.photos"
          : forbidden === "money"
            ? "adopt.err.money"
            : forbidden === "phone"
              ? "adopt.err.phoneInText"
              : descLength < LIMITS.descriptionMin
                ? "adopt.err.description"
                : v.districtId === null
                  ? "adopt.err.invalid"
                  : !pledge
                    ? "adopt.err.pledge"
                    : null;
    if (problem || v.speciesId === null || v.districtId === null) {
      setError(t(problem ?? "adopt.err.invalid"));
      return;
    }
    const input: AdoptionInput = {
      ...v,
      speciesId: v.speciesId,
      districtId: v.districtId,
      birthDate: birthDate(),
      pledge: true,
    };
    start(async () => {
      const r = postId ? await updateAdoption(locale, postId, input) : await createAdoption(locale, input);
      // Success redirects to the post.
      if (r && !r.ok) {
        setError(t(r.error));
        toast.error(t(r.error));
      }
    });
  };

  return (
    <form onSubmit={submit} className="grid gap-4" aria-busy={pending} noValidate>
      {fromPetName ? (
        <p className="rounded-(--radius-xl) bg-info/10 px-4 py-3 text-sm text-pretty ring-1 ring-info/25">
          {t("adopt.form.fromPet", { name: fromPetName })}
        </p>
      ) : null}

      <Part n={1} title={t("adopt.form.pet")} sub={t("adopt.form.speciesHint")}>
        <div role="group" aria-label={t("common.species")} className="flex flex-wrap gap-2">
          {ADOPTION_SPECIES.map((s) => (
            <Pill
              key={s.id}
              on={v.speciesId === s.id}
              onClick={() =>
                setV((prev) => ({
                  ...prev,
                  speciesId: s.id,
                  breedId: prev.speciesId === s.id ? prev.breedId : null,
                }))
              }
            >
              {name(s)}
            </Pill>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-name`}>{t("adopt.form.name")}</Label>
            <Input
              id={`${id}-name`}
              value={v.name}
              onChange={(e) => set("name", e.target.value)}
              maxLength={LIMITS.nameMax}
              autoComplete="off"
              required
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-breed`}>{t("pets.breed")}</Label>
            <NativeSelect
              id={`${id}-breed`}
              value={v.breedId ?? ""}
              disabled={breeds.length === 0}
              onChange={(e) => set("breedId", e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">{t("adopt.form.breedUnknown")}</option>
              {breeds.map((b) => (
                <option key={b.id} value={b.id}>
                  {name(b)}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        <div className="grid gap-2">
          <span id={`${id}-sex`} className="text-sm font-medium">
            {t("pets.sex")}
          </span>
          <div role="radiogroup" aria-labelledby={`${id}-sex`} className="flex flex-wrap gap-2">
            {(["female", "male", "unknown"] as const).map((s) => (
              <Pill key={s} role="radio" on={v.sex === s} onClick={() => set("sex", s)}>
                {t(SEX_KEYS[s])}
              </Pill>
            ))}
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-age`}>{t("adopt.form.age")}</Label>
          <div className="flex gap-2">
            <Input
              id={`${id}-age`}
              type="number"
              inputMode="numeric"
              min={0}
              max={age.unit === "years" ? 30 : 36}
              value={age.n}
              onChange={(e) => {
                setAgeTouched(true);
                setAge((a) => ({ ...a, n: e.target.value }));
              }}
              className="w-28"
            />
            <NativeSelect
              aria-label={t("adopt.form.ageUnit")}
              value={age.unit}
              onChange={(e) => {
                setAgeTouched(true);
                setAge((a) => ({ ...a, unit: e.target.value === "years" ? "years" : "months" }));
              }}
            >
              <option value="months">{t("adopt.form.ageMonths")}</option>
              <option value="years">{t("adopt.form.ageYears")}</option>
            </NativeSelect>
          </div>
          {initial.birthDate && !ageTouched ? (
            <p className="text-xs text-muted-foreground">{t("adopt.form.ageFromProfile")}</p>
          ) : null}
        </div>
        <div className="grid gap-2">
          <span id={`${id}-health`} className="text-sm font-medium">
            {t("adopt.form.health")}
          </span>
          <div role="group" aria-labelledby={`${id}-health`} className="flex flex-wrap gap-2">
            <Pill on={v.vaccinated} onClick={() => set("vaccinated", !v.vaccinated)}>
              {v.vaccinated ? null : <Syringe aria-hidden="true" className="size-4" />}
              {t("adopt.form.vaccinated")}
            </Pill>
            <Pill on={v.neutered} onClick={() => set("neutered", !v.neutered)}>
              {t("adopt.form.neutered")}
            </Pill>
          </div>
        </div>
      </Part>

      <Part n={2} title={t("adopt.form.photos")} sub={t("adopt.form.photosHint")}>
        <ImageListUpload
          kind="adoption"
          value={v.photoPaths}
          onChange={(paths) => set("photoPaths", paths)}
          onBusyChange={setUploading}
          max={LIMITS.photosMax}
          label={t("adopt.form.photos")}
        />
      </Part>

      <Part n={3} title={t("adopt.form.about")} sub={t("adopt.form.aboutHint")}>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-desc`} className="sr-only">
            {t("adopt.form.about")}
          </Label>
          <Textarea
            id={`${id}-desc`}
            value={v.description}
            onChange={(e) => set("description", e.target.value)}
            rows={5}
            maxLength={LIMITS.descriptionMax}
            placeholder={t("adopt.form.aboutPlaceholder")}
            aria-invalid={forbidden ? true : undefined}
            aria-describedby={`${id}-desc-note`}
            className="text-base"
          />
          <p id={`${id}-desc-note`} className="flex items-center justify-between gap-3 text-xs">
            {forbidden ? (
              <span role="alert" className="font-medium text-destructive">
                {t(forbidden === "money" ? "adopt.err.money" : "adopt.err.phoneInText")}
              </span>
            ) : (
              <span
                className={cn(
                  "inline-flex items-center gap-1",
                  descLength >= LIMITS.descriptionMin ? "text-success" : "text-muted-foreground",
                )}
              >
                {descLength >= LIMITS.descriptionMin ? (
                  <Check aria-hidden="true" className="size-3.5" />
                ) : null}
                {t("adopt.form.min", { n: fmt.number(LIMITS.descriptionMin) })}
              </span>
            )}
            <span className="shrink-0 text-muted-foreground tabular-nums">
              {t("adopt.form.count", { n: fmt.number(descLength), max: fmt.number(LIMITS.descriptionMax) })}
            </span>
          </p>
        </div>
      </Part>

      <Part n={4} title={t("adopt.form.place")}>
        <AreaPicker
          idPrefix={`${id}-place`}
          districtId={v.districtId}
          areaId={v.areaId}
          onChange={(p) => setV((prev) => ({ ...prev, ...p }))}
          required
        />
      </Part>

      <Part n={5} title={t("adopt.form.contact")} sub={t("adopt.form.phoneHint")}>
        <div className="grid gap-2 sm:max-w-sm">
          <Label htmlFor={`${id}-phone`}>{t("adopt.form.phone")}</Label>
          <Input
            id={`${id}-phone`}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={v.contactPhone}
            onChange={(e) => set("contactPhone", e.target.value)}
            placeholder="01XXXXXXXXX"
            required
          />
        </div>
        <label className="flex cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={v.onWhatsapp}
            onChange={(e) => set("onWhatsapp", e.target.checked)}
            className="size-5 accent-primary"
          />
          {t("adopt.form.whatsapp")}
        </label>
      </Part>

      <Part n={6} title={t("adopt.form.pledge")}>
        <PledgeCheckbox id={`${id}-pledge`} checked={pledge} onChange={setPledge}>
          {t("adopt.pledge.owner")}
        </PledgeCheckbox>
      </Part>

      {error ? (
        <p
          role="alert"
          className="rounded-(--radius-lg) bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
      {/* Phones: the submit button stays in reach above the tab bar */}
      <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 -mx-4 border-t bg-background/92 px-4 py-3 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
        <Button
          type="submit"
          variant="brand"
          size="lg"
          disabled={pending || uploading}
          className="w-full md:w-auto"
        >
          {pending || uploading ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          ) : (
            <Send aria-hidden="true" />
          )}
          {pending
            ? t("adopt.form.posting")
            : uploading
              ? t("common.uploading")
              : postId
                ? t("adopt.form.save")
                : t("adopt.form.submit")}
        </Button>
      </div>
    </form>
  );
}
