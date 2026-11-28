"use client";

import { Archive, Flag, HeartHandshake, LoaderCircle, RotateCcw, Trash2 } from "lucide-react";
import { useId, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { MessageKey } from "@/i18n";
import { useLocale, useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { deleteAdoption, reportAdoption, setAdoptionStatus, type AdoptionResult } from "../server/actions";

const REASONS = ["money", "wrong", "unsafe", "other"] as const;
const REASON_LABEL: Record<(typeof REASONS)[number], MessageKey> = {
  money: "adopt.report.money",
  wrong: "adopt.report.wrong",
  unsafe: "adopt.report.unsafe",
  other: "adopt.report.other",
};

/** Report a post: a reason (money first) and an optional note. */
export function ReportAdoptionButton({ postId }: { postId: string }) {
  const t = useT();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<(typeof REASONS)[number]>("money");
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="ghost" size="sm" className="text-muted-foreground">
            <Flag aria-hidden="true" />
            {t("adopt.report")}
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("adopt.report.title")}</DialogTitle>
          <DialogDescription>{t("adopt.report.sub")}</DialogDescription>
        </DialogHeader>
        <fieldset className="grid gap-2">
          <legend className="sr-only">{t("adopt.report.title")}</legend>
          {REASONS.map((r) => (
            <label
              key={r}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-(--radius-lg) px-3.5 py-2.5 text-sm ring-1 transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                reason === r ? "bg-primary/8 ring-primary/40" : "ring-foreground/12 hover:bg-muted/60",
              )}
            >
              <input
                type="radio"
                name={`${id}-reason`}
                value={r}
                checked={reason === r}
                onChange={() => setReason(r)}
                className="size-4 accent-primary"
              />
              {t(REASON_LABEL[r])}
            </label>
          ))}
        </fieldset>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-note`}>
            {t("adopt.report.note")}{" "}
            <span className="font-normal text-muted-foreground">({t("common.optional")})</span>
          </Label>
          <Textarea
            id={`${id}-note`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={300}
          />
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline">{t("common.cancel")}</Button>} />
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await reportAdoption({ id: postId, reason, note });
                if (r.ok) {
                  toast.success(t("adopt.report.done"));
                  setOpen(false);
                  setNote("");
                } else toast.error(t(r.error));
              })
            }
          >
            <Flag aria-hidden="true" />
            {t("adopt.report.send")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A button that asks first, then runs a status change. */
function Confirm({
  label,
  icon,
  title,
  body,
  variant = "outline",
  confirmVariant = "brand",
  run,
}: {
  label: string;
  icon: ReactNode;
  title: string;
  body: string;
  variant?: "outline" | "brand" | "ghost";
  confirmVariant?: "brand" | "destructive";
  run: () => Promise<AdoptionResult | undefined>;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            variant={variant}
            size="sm"
            className={cn(confirmVariant === "destructive" && "text-destructive hover:text-destructive")}
          >
            {icon}
            {label}
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{body}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline">{t("common.cancel")}</Button>} />
          <Button
            variant={confirmVariant}
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await run();
                // Delete redirects on success (no result).
                if (!r) return;
                if (r.ok) {
                  toast.success(t("adopt.mine.done"));
                  setOpen(false);
                } else toast.error(t(r.error));
              })
            }
          >
            {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : icon}
            {label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The owner's controls on a post: found a home, take down, put up again, delete. */
export function OwnerPostActions({
  postId,
  name,
  status,
  live,
}: {
  postId: string;
  name: string;
  status: "available" | "adopted" | "closed" | "hidden";
  live: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const [pending, start] = useTransition();
  if (status === "hidden") return null;
  return (
    <div className="flex flex-wrap gap-2">
      {status !== "adopted" ? (
        <Confirm
          label={t("adopt.mine.markAdopted")}
          icon={<HeartHandshake aria-hidden="true" />}
          title={t("adopt.mine.adoptedTitle", { name })}
          body={t("adopt.mine.adoptedBody")}
          variant="brand"
          run={() => setAdoptionStatus(postId, "adopted")}
        />
      ) : null}
      {status === "available" && live ? (
        <Confirm
          label={t("adopt.mine.close")}
          icon={<Archive aria-hidden="true" />}
          title={t("adopt.mine.closeTitle")}
          body={t("adopt.mine.closeBody")}
          run={() => setAdoptionStatus(postId, "closed")}
        />
      ) : null}
      {status !== "adopted" && !live ? (
        <Button
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await setAdoptionStatus(postId, "renew");
              if (r.ok) toast.success(t("adopt.mine.done"));
              else toast.error(t(r.error));
            })
          }
        >
          {pending ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          ) : (
            <RotateCcw aria-hidden="true" />
          )}
          {t("adopt.mine.renew")}
        </Button>
      ) : null}
      <Confirm
        label={t("common.delete")}
        icon={<Trash2 aria-hidden="true" />}
        title={t("adopt.mine.deleteTitle")}
        body={t("adopt.mine.deleteBody")}
        variant="ghost"
        confirmVariant="destructive"
        run={() => deleteAdoption(locale, postId)}
      />
    </div>
  );
}
