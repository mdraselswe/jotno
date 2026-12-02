"use client";

import { Check, ExternalLink, LocateFixed, MapPin, PencilLine, X } from "lucide-react";
import { useId, useState, useTransition, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n/client";
import { locate as findPosition, parseMapLocation, SHORT_MAP_LINK, type LocateError } from "@/lib/geo";
import { cn } from "@/lib/utils";
import { resolveMapLink } from "../server/actions";

type Point = { lat: number; lon: number };

/** What the profile accepts (the save action's bounds): Bangladesh, a little loosely. */
const inBounds = (p: Point) => p.lat >= 20 && p.lat <= 27 && p.lon >= 88 && p.lon <= 93;

/**
 * The clinic's pin: the browser's location (when the vet is at the clinic),
 * or set by hand from a Google Maps link or coordinates (when they aren't),
 * and removable. Lives inside the profile form, so Enter here sets the pin
 * instead of saving the whole form.
 */
export function VetLocationPin({
  lat,
  lon,
  onChange,
}: {
  lat: number | null;
  lon: number | null;
  onChange: (point: { lat: number | null; lon: number | null }) => void;
}) {
  const t = useT();
  const id = useId();
  const [locating, setLocating] = useState(false);
  const [manual, setManual] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [resolving, startResolve] = useTransition();
  const pin = lat != null && lon != null ? { lat, lon } : null;
  const set = pin !== null;

  function useMine() {
    setLocating(true);
    findPosition()
      .then((pos) => {
        onChange({ lat: pos.lat, lon: pos.lon });
        setManual(false);
        toast.success(t("vet.located"));
      })
      .catch((reason: LocateError) => toast.error(t(`vets.locate.${reason}`)))
      .finally(() => setLocating(false));
  }

  function place(point: Point) {
    if (!inBounds(point)) return setError(t("vet.pinNotFound"));
    onChange(point);
    setManual(false);
    setText("");
    setError(null);
    toast.success(t("vet.located"));
  }

  function apply() {
    const value = text.trim();
    if (!value) return setError(t("vet.pinNotFound"));
    const found = parseMapLocation(value);
    if (found) return place(found);
    if (!SHORT_MAP_LINK.test(value)) return setError(t("vet.pinNotFound"));
    startResolve(async () => {
      const res = await resolveMapLink(value);
      if (res.ok) place({ lat: res.lat, lon: res.lon });
      else setError(t(res.error));
    });
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault(); // not the profile form's submit
    apply();
  }

  function remove() {
    onChange({ lat: null, lon: null });
    toast.success(t("vet.pinRemoved"));
  }

  return (
    <div className="grid gap-3 rounded-(--radius-xl) bg-secondary p-3">
      <div className="flex flex-wrap items-center gap-3">
        <span
          aria-hidden="true"
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-full",
            set ? "bg-soft-green text-ink-green" : "bg-card text-muted-foreground",
          )}
        >
          {set ? <Check className="size-4" /> : <MapPin className="size-4" />}
        </span>
        <div className="grid min-w-0 flex-1 basis-48 gap-0.5" aria-live="polite">
          <p className="text-xs text-pretty text-muted-foreground">
            {set ? t("vet.locationSet") : t("vet.locationHint")}
          </p>
          {pin ? (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span dir="ltr" className="font-medium text-foreground tabular-nums">
                {pin.lat.toFixed(5)}, {pin.lon.toFixed(5)}
              </span>
              <a
                href={`https://www.google.com/maps?q=${pin.lat},${pin.lon}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
              >
                {t("vet.pinView")}
                <ExternalLink aria-hidden="true" className="size-3" />
              </a>
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={useMine}
          disabled={locating}
          className="max-sm:flex-1"
        >
          <LocateFixed aria-hidden="true" />
          {locating ? t("vets.locating") : t("vet.useLocation")}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={manual}
          aria-controls={`${id}-manual`}
          onClick={() => {
            setManual((m) => !m);
            setError(null);
          }}
          className="max-sm:flex-1"
        >
          <PencilLine aria-hidden="true" />
          {set ? t("vet.pinChange") : t("vet.pinManual")}
        </Button>
        {set ? (
          <Button type="button" variant="ghost" size="sm" onClick={remove} className="text-muted-foreground">
            <X aria-hidden="true" />
            {t("vet.pinRemove")}
          </Button>
        ) : null}
      </div>

      {manual ? (
        <div id={`${id}-manual`} className="grid gap-2 rounded-(--radius-lg) bg-card p-3">
          <label htmlFor={`${id}-input`} className="text-sm font-medium">
            {t("vet.pinInput")}
          </label>
          <div className="flex flex-wrap gap-2">
            <Input
              id={`${id}-input`}
              value={text}
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              maxLength={2000}
              placeholder="23.7808, 90.4152"
              aria-invalid={error ? true : undefined}
              aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
              onChange={(e) => {
                setText(e.target.value);
                setError(null);
              }}
              onKeyDown={onKey}
              className="min-w-0 flex-1 basis-56"
            />
            <Button type="button" size="sm" onClick={apply} disabled={resolving} className="max-sm:w-full">
              {resolving ? t("vet.pinFinding") : t("vet.pinApply")}
            </Button>
          </div>
          <p id={`${id}-hint`} className="text-xs text-pretty text-muted-foreground">
            {t("vet.pinInputHint")}
          </p>
          {error ? (
            <p id={`${id}-error`} role="alert" className="text-xs font-medium text-destructive">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
