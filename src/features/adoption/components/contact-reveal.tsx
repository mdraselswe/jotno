"use client";

import { HeartHandshake, LoaderCircle, LogIn, MessageCircle, Phone } from "lucide-react";
import type { Route } from "next";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ButtonAnchor, ButtonLink } from "@/components/ui/button-link";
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
import { useT } from "@/i18n/client";
import { revealContact } from "../server/actions";
import { telHref, whatsappHref } from "../rules";
import { PledgeCheckbox } from "./pledge-checkbox";

interface Contact {
  phone: string;
  onWhatsapp: boolean;
}

/**
 * "I'm interested": signed out, a sign-in link that comes back here; signed
 * in, the adopter's pledge, then the number with call and WhatsApp buttons.
 * The number comes from a Server Action, never from the page HTML.
 */
export function ContactReveal({
  postId,
  name,
  signedIn,
  loginHref,
}: {
  postId: string;
  name: string;
  signedIn: boolean;
  loginHref: Route;
}) {
  const t = useT();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [contact, setContact] = useState<Contact | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!signedIn) {
    return (
      <ButtonLink href={loginHref} variant="brand" size="lg" className="w-full">
        <LogIn aria-hidden="true" />
        {t("adopt.contact.signIn")}
      </ButtonLink>
    );
  }

  if (contact) {
    return (
      <div className="grid gap-3" aria-live="polite">
        <div className="grid gap-0.5 rounded-(--radius-xl) bg-muted/70 px-4 py-3">
          <p className="text-xs text-muted-foreground">{t("adopt.contact.phone")}</p>
          <p className="font-heading text-2xl font-bold tracking-wide tabular-nums">{contact.phone}</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <ButtonAnchor href={telHref(contact.phone)} variant="outline" size="lg">
            <Phone aria-hidden="true" />
            {t("adopt.contact.call")}
          </ButtonAnchor>
          {contact.onWhatsapp ? (
            <ButtonAnchor
              href={whatsappHref(contact.phone)}
              variant="brand"
              size="lg"
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle aria-hidden="true" />
              {t("adopt.contact.whatsapp")}
            </ButtonAnchor>
          ) : null}
        </div>
        <p className="rounded-(--radius-lg) bg-warning/15 px-3.5 py-2.5 text-sm text-pretty">
          {t("adopt.contact.reminder", { name })}
        </p>
      </div>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setError(null);
      }}
    >
      <DialogTrigger
        render={
          <Button variant="brand" size="lg" className="w-full">
            <HeartHandshake aria-hidden="true" />
            {t("adopt.contact.show")}
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("adopt.pledge.title")}</DialogTitle>
          <DialogDescription>{t("adopt.pledge.sub")}</DialogDescription>
        </DialogHeader>
        <PledgeCheckbox id={`${id}-pledge`} checked={agreed} onChange={setAgreed}>
          {t("adopt.pledge.adopter")}
        </PledgeCheckbox>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <DialogClose render={<Button variant="outline">{t("common.cancel")}</Button>} />
          <Button
            variant="brand"
            disabled={pending}
            onClick={() => {
              if (!agreed) {
                setError(t("adopt.err.adopterPledge"));
                return;
              }
              start(async () => {
                const r = await revealContact(postId, true);
                if (r.ok) {
                  setContact({ phone: r.phone, onWhatsapp: r.onWhatsapp });
                  setOpen(false);
                } else {
                  setError(t(r.error));
                  toast.error(t(r.error));
                }
              });
            }}
          >
            {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
            {t("adopt.pledge.accept")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
