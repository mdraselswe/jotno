"use client";

import { CheckCircle2, Loader2, NotebookPen, RotateCcw, Send, UserCheck } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { helpTicketPath } from "@/config/routes";
import { useLocale, useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import { localeHref } from "@/lib/locale-href";
import { HELP_KINDS, HELP_LIMITS, type HelpKind } from "../rules";
import {
  assignTicket,
  createTicket,
  replyAsTeam,
  replyAsUser,
  resolveMine,
  setTicketStatus,
  type HelpResult,
} from "../server/actions";

function useRun() {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<HelpResult>, success: MessageKey, done?: (r: HelpResult) => void) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) {
        toast.error(t(r.error));
        return;
      }
      toast.success(t(success));
      done?.(r);
      router.refresh();
    });
  return { pending, run, t, router };
}

/** Owner or vet: write to the team (what about, a subject, the details). */
export function HelpForm({ from, vet = false }: { from?: string; vet?: boolean }) {
  const { pending, run, t, router } = useRun();
  const locale = useLocale();
  const id = useId();
  const [kind, setKind] = useState<HelpKind>("bug");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const ready = subject.trim().length >= HELP_LIMITS.subjectMin && body.trim().length >= HELP_LIMITS.bodyMin;
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => createTicket({ kind, subject, body, pagePath: from }),
          "help.sent",
          (r) => {
            if (r.ok && r.id) router.push(localeHref(locale, helpTicketPath(r.id, vet)) as Route);
          },
        );
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-kind`}>{t("help.kind")}</Label>
        <NativeSelect id={`${id}-kind`} value={kind} onChange={(e) => setKind(e.target.value as HelpKind)}>
          {HELP_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`help.kind.${k}`)}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-subject`}>{t("help.subject")}</Label>
        <Input
          id={`${id}-subject`}
          value={subject}
          maxLength={HELP_LIMITS.subjectMax}
          placeholder={t("help.subjectPh")}
          onChange={(e) => setSubject(e.target.value)}
          required
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-body`}>{t("help.body")}</Label>
        <Textarea
          id={`${id}-body`}
          rows={6}
          value={body}
          maxLength={HELP_LIMITS.bodyMax}
          placeholder={t("help.bodyPh")}
          onChange={(e) => setBody(e.target.value)}
          aria-describedby={`${id}-note`}
          required
        />
        <p id={`${id}-note`} className="text-xs text-pretty text-muted-foreground">
          {t("help.pageNote")}
        </p>
      </div>
      <Button type="submit" variant="brand" className="w-fit" disabled={pending || !ready}>
        {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Send aria-hidden="true" />}
        {t("help.send")}
      </Button>
    </form>
  );
}

/** The asker: write again, or say it's solved. */
export function UserReply({ ticketId, solved }: { ticketId: string; solved: boolean }) {
  const { pending, run, t } = useRun();
  const [body, setBody] = useState("");
  const id = useId();
  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => replyAsUser(ticketId, body),
          "help.replySent",
          () => setBody(""),
        );
      }}
    >
      <Label htmlFor={id} className="sr-only">
        {t("help.reply")}
      </Label>
      <Textarea
        id={id}
        rows={3}
        value={body}
        maxLength={HELP_LIMITS.bodyMax}
        placeholder={t("help.replyPh")}
        onChange={(e) => setBody(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="brand" disabled={pending || body.trim().length < HELP_LIMITS.bodyMin}>
          {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Send aria-hidden="true" />}
          {t("help.reply")}
        </Button>
        {solved ? null : (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => run(() => resolveMine(ticketId), "help.resolvedToast")}
          >
            <CheckCircle2 aria-hidden="true" />
            {t("help.resolve")}
          </Button>
        )}
      </div>
    </form>
  );
}

/** Admin: reply to the asker, or keep an internal note. */
export function TeamReply({ ticketId }: { ticketId: string }) {
  const { pending, run, t } = useRun();
  const [body, setBody] = useState("");
  const id = useId();
  const short = body.trim().length < HELP_LIMITS.bodyMin;
  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => replyAsTeam(ticketId, body, false),
          "help.replySent",
          () => setBody(""),
        );
      }}
    >
      <Label htmlFor={id}>{t("help.reply")}</Label>
      <Textarea
        id={id}
        rows={4}
        value={body}
        maxLength={HELP_LIMITS.bodyMax}
        placeholder={t("help.replyPh")}
        aria-describedby={`${id}-hint`}
        onChange={(e) => setBody(e.target.value)}
      />
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {t("help.internalHint")}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="brand" disabled={pending || short}>
          {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Send aria-hidden="true" />}
          {t("help.sendAs")}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending || short}
          onClick={() =>
            run(
              () => replyAsTeam(ticketId, body, true),
              "help.noteSaved",
              () => setBody(""),
            )
          }
        >
          <NotebookPen aria-hidden="true" />
          {t("help.saveNote")}
        </Button>
      </div>
    </form>
  );
}

/** Admin: who looks after the request. */
export function AssignControl({
  ticketId,
  assignedTo,
  me,
  admins,
}: {
  ticketId: string;
  assignedTo: string | null;
  me: string;
  admins: readonly { id: string; name: string }[];
}) {
  const { pending, run, t } = useRun();
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{t("help.assign")}</Label>
      <div className="flex flex-wrap gap-2">
        <NativeSelect
          id={id}
          value={assignedTo ?? ""}
          disabled={pending}
          className="min-w-0"
          onChange={(e) => run(() => assignTicket(ticketId, e.target.value || null), "help.assigned")}
        >
          <option value="">{t("help.unassigned")}</option>
          {admins.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </NativeSelect>
        {assignedTo === me ? null : (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => run(() => assignTicket(ticketId, me), "help.assigned")}
          >
            <UserCheck aria-hidden="true" />
            {t("help.takeIt")}
          </Button>
        )}
      </div>
    </div>
  );
}

/** Admin: mark solved, or open again. */
export function TicketStatusButton({ ticketId, solved }: { ticketId: string; solved: boolean }) {
  const { pending, run, t } = useRun();
  return (
    <Button
      type="button"
      variant="outline"
      disabled={pending}
      onClick={() =>
        run(
          () => setTicketStatus(ticketId, solved ? "open" : "resolved"),
          solved ? "help.reopened" : "help.resolvedToast",
        )
      }
    >
      {solved ? <RotateCcw aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}
      {solved ? t("help.reopen") : t("help.resolve")}
    </Button>
  );
}
