"use client";

import { useEffect, useState } from "react";
import { SearchSelect, type SearchOption } from "@/components/forms/search-select";
import { Label } from "@/components/ui/label";
import { DISTRICTS } from "@/content/geo";
import type { Area } from "@/content/geo-areas";
import { useLocale, useT } from "@/i18n/client";

/**
 * District → area (thana/upazila) picker. Districts are bundled (64); areas
 * load on demand the first time a district is chosen.
 */
export function AreaPicker({
  idPrefix,
  districtId,
  areaId,
  onChange,
  required,
  nameDistrict,
  nameArea,
}: {
  idPrefix: string;
  districtId: number | null;
  areaId: number | null;
  onChange: (value: { districtId: number | null; areaId: number | null }) => void;
  required?: boolean;
  nameDistrict?: string;
  nameArea?: string;
}) {
  const t = useT();
  const locale = useLocale();
  const [areas, setAreas] = useState<readonly Area[] | null>(null);

  useEffect(() => {
    if (!districtId || areas) return;
    let alive = true;
    void import("@/content/geo-areas").then((m) => {
      if (alive) setAreas(m.AREAS);
    });
    return () => {
      alive = false;
    };
  }, [districtId, areas]);

  const name = (x: { en: string; bn: string }) => (locale === "bn" ? x.bn : x.en);
  // The other language's name finds it too ("Dhaka" on a Bangla page).
  const option = (x: { id: number; en: string; bn: string }): SearchOption => ({
    value: String(x.id),
    label: name(x),
    keywords: locale === "bn" ? x.en : x.bn,
  });
  const areaOptions = districtId && areas ? areas.filter((a) => a.d === districtId).map(option) : [];
  const toId = (v: string | null) => (v ? Number(v) : null);

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="grid gap-2">
        <Label htmlFor={`${idPrefix}-district`}>{t("common.district")}</Label>
        <SearchSelect
          id={`${idPrefix}-district`}
          name={nameDistrict}
          required={required}
          options={DISTRICTS.map(option)}
          value={districtId ? String(districtId) : null}
          placeholder={t("common.chooseDistrict")}
          onChange={(v) => onChange({ districtId: toId(v), areaId: null })}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${idPrefix}-area`}>{t("common.area")}</Label>
        <SearchSelect
          id={`${idPrefix}-area`}
          name={nameArea}
          options={areaOptions}
          value={areaId ? String(areaId) : null}
          disabled={!districtId}
          clearable
          placeholder={t("common.chooseArea")}
          onChange={(v) => onChange({ districtId, areaId: toId(v) })}
        />
      </div>
    </div>
  );
}
