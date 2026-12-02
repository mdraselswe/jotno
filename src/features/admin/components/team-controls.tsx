"use client";

import { Crown, KeyRound, Loader2, ShieldOff, UserMinus, UserPlus, X } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { ADMIN_AREAS, GRANT_SPANS, type AdminArea, type GrantSpan } from "@/features/auth";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { addAdmin, grantAreas, removeAdmin, revokeArea, setSuperAdmin } from "../server/team";
import { ConfirmAction, useAction } from "./admin-controls";

/** The areas an admin may use, as small chips (their own home page, the team page). */
export function AreaChips({ areas, className }: { areas: readonly AdminArea[]; className?: string }) {
  const t = useT();
  return (
    <ul className={cn("flex flex-wrap gap-1.5", className)}>
      {areas.map((a) => (
        <li
          key={a}
          className="rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground"
        >
          {t(`team.area.${a}`)}
        </li>
      ))}
    </ul>
  );
}

/** A limited admin's home: what they may work on (or that they have nothing yet). */
export function MyAccess({ areas }: { areas: readonly AdminArea[] }) {
  const t = useT();
  return (
    <section
      aria-labelledby="my-access"
      className="grid gap-2 rounded-(--radius-2xl) bg-card p-4 shadow-(--shadow-card)"
    >
      <h2 id="my-access" className="flex items-center gap-2 text-sm font-semibold">
        <KeyRound aria-hidden="true" className="size-4 text-primary" />
        {t("team.myAccess")}
      </h2>
      {areas.length > 0 ? (
        <AreaChips areas={areas} />
      ) : (
        <p className="text-sm text-muted-foreground">{t("team.noAccess")}</p>
      )}
    </section>
  );
}

/** Super admin: make someone with an account an admin. */
export function AddAdminForm() {
  const { pending, run, t } = useAction();
  const [contact, setContact] = useState("");
  const id = useId();
  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => addAdmin(contact),
          () => setContact(""),
          "team.added",
        );
      }}
    >
      <Label htmlFor={id}>{t("team.addLabel")}</Label>
      <div className="flex flex-wrap gap-2">
        <Input
          id={id}
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          autoComplete="off"
          maxLength={120}
          aria-describedby={`${id}-hint`}
          className="min-w-0 flex-1 basis-60"
        />
        <Button type="submit" variant="brand" disabled={pending || contact.trim().length < 5}>
          {pending ? (
            <Loader2 aria-hidden="true" className="animate-spin" />
          ) : (
            <UserPlus aria-hidden="true" />
          )}
          {t("team.addButton")}
        </Button>
      </div>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {t("team.addHint")}
      </p>
    </form>
  );
}

/** Super admin: give an admin areas, for good or for a while. */
export function GrantForm({
  adminId,
  has,
  today,
}: {
  adminId: string;
  has: readonly AdminArea[];
  /** Today in Dhaka (YYYY-MM-DD), from the server so both renders agree. */
  today: string;
}) {
  const { pending, run, t } = useAction();
  const [areas, setAreas] = useState<AdminArea[]>([]);
  const [span, setSpan] = useState<GrantSpan>("forever");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const id = useId();
  const ready = areas.length > 0 && (span !== "date" || date >= today);
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => grantAreas({ adminId, areas, span, date: span === "date" ? date : undefined, note }),
          () => {
            setAreas([]);
            setNote("");
          },
          "team.given",
        );
      }}
    >
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-semibold">{t("team.areas")}</legend>
        <div className="grid gap-1 sm:grid-cols-2">
          {ADMIN_AREAS.map((a) => {
            const on = areas.includes(a);
            return (
              <label
                key={a}
                className="flex min-h-10 items-center gap-2.5 rounded-(--radius-lg) px-2 text-sm hover:bg-muted"
              >
                <Checkbox
                  checked={on}
                  onCheckedChange={(v) =>
                    setAreas((list) => (v === true ? [...list, a] : list.filter((x) => x !== a)))
                  }
                  aria-labelledby={`${id}-${a}`}
                />
                <span id={`${id}-${a}`} className={cn("min-w-0 flex-1", has.includes(a) && "font-medium")}>
                  {t(`team.area.${a}`)}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-span`}>{t("team.span")}</Label>
          <NativeSelect id={`${id}-span`} value={span} onChange={(e) => setSpan(e.target.value as GrantSpan)}>
            {GRANT_SPANS.map((s) => (
              <option key={s} value={s}>
                {t(`team.span.${s}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
        {span === "date" ? (
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-date`}>{t("team.until")}</Label>
            <Input
              id={`${id}-date`}
              type="date"
              min={today}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>
        ) : null}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-note`}>{t("team.note")}</Label>
        <Input
          id={`${id}-note`}
          value={note}
          maxLength={200}
          placeholder={t("team.notePh")}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      <Button type="submit" variant="brand" className="w-fit" disabled={pending || !ready}>
        {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <KeyRound aria-hidden="true" />}
        {t("team.save")}
      </Button>
    </form>
  );
}

/** Super admin: take one area back (a small × on the area's row). */
export function RevokeAreaButton({
  adminId,
  area,
  label,
}: {
  adminId: string;
  area: AdminArea;
  label: string;
}) {
  const { pending, run, t } = useAction();
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      disabled={pending}
      aria-label={`${t("team.revoke")}: ${label}`}
      onClick={() => run(() => revokeArea(adminId, area), undefined, "team.revoked")}
    >
      {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <X aria-hidden="true" />}
    </Button>
  );
}

/** Super admin: make an admin super, or take it away. */
export function SuperToggle({ adminId, on, name }: { adminId: string; on: boolean; name: string }) {
  const t = useT();
  return (
    <ConfirmAction
      label={on ? t("team.unmakeSuper") : t("team.makeSuper")}
      icon={on ? ShieldOff : Crown}
      title={on ? t("team.unmakeSuper") : t("team.makeSuper")}
      body={`${name}: ${t("team.superHint")}`}
      confirm={on ? t("team.unmakeSuper") : t("team.makeSuper")}
      confirmVariant={on ? "destructive" : "brand"}
      success="team.saved"
      onConfirm={() => setSuperAdmin(adminId, !on)}
    />
  );
}

/** Super admin: someone stops being an admin. */
export function RemoveAdminButton({ adminId, name }: { adminId: string; name: string }) {
  const t = useT();
  return (
    <ConfirmAction
      label={t("team.remove")}
      icon={UserMinus}
      title={t("team.removeTitle", { name })}
      body={t("team.removeBody")}
      confirm={t("team.remove")}
      success="team.removed"
      onConfirm={() => removeAdmin(adminId)}
    />
  );
}
