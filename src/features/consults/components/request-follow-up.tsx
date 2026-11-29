"use client";

import { BellRing, Check, Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useLocale, useT } from "@/i18n/client";
import { requestFollowUp } from "../server/actions";

/** Vet, under an ended chat: ask the owner to book a follow-up (notifies them once). */
export function RequestFollowUpButton({ consultId, asked }: { consultId: string; asked: boolean }) {
  const t = useT();
  const locale = useLocale();
  const [done, setDone] = useState(asked);
  const [pending, start] = useTransition();
  return (
    <section
      aria-labelledby="fu-ask-h"
      className="mx-auto mb-4 grid w-full max-w-md gap-3 rounded-(--radius-2xl) bg-primary/6 p-4 text-center ring-1 ring-primary/15 sm:p-5"
    >
      <div className="grid gap-1">
        <h2 id="fu-ask-h" className="font-heading text-base font-bold">
          {t("followup.askTitle")}
        </h2>
        <p className="text-sm text-pretty text-muted-foreground">{t("followup.askSub")}</p>
      </div>
      {done ? (
        <p
          role="status"
          className="mx-auto flex w-fit items-center gap-2 rounded-full bg-success/12 px-4 py-2 text-sm font-medium text-success"
        >
          <Check aria-hidden="true" className="size-4" />
          {t("followup.asked")}
        </p>
      ) : (
        <Button
          variant="brand"
          className="justify-self-center"
          disabled={pending}
          aria-busy={pending}
          onClick={() =>
            start(async () => {
              const r = await requestFollowUp(locale, consultId);
              if (r.ok) {
                setDone(true);
                toast.success(t("followup.asked"));
              } else toast.error(t(r.error));
            })
          }
        >
          {pending ? (
            <Loader2 aria-hidden="true" className="animate-spin" />
          ) : (
            <BellRing aria-hidden="true" />
          )}
          {t("followup.ask")}
        </Button>
      )}
    </section>
  );
}
