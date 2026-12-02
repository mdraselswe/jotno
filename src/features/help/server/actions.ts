"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { adminHelpPath, helpTicketPath } from "@/config/routes";
import { actionArea, actionViewer } from "@/features/auth/server";
import { notify } from "@/features/notifications/server";
import { translator, type MessageKey } from "@/i18n";
import { db, schema } from "@/infrastructure/db";
import { audit, rateLimit } from "@/infrastructure/db/helpers";
import { localeHref } from "@/lib/locale-href";
import { cleanPagePath, deviceLine, helpBody, isHelpStatus, newTicketSchema, statusAfter } from "../rules";

export type HelpResult = { ok: true; id?: string } | { ok: false; error: MessageKey };

const T = schema.helpTickets;
const M = schema.helpMessages;
const uuid = z.uuid();

/** Admins who look after the help inbox (super admins and those given "help"), with their language. */
async function helpAdmins() {
  return db()
    .select({ id: schema.profiles.id, locale: schema.profiles.locale })
    .from(schema.profiles)
    .where(
      and(
        eq(schema.profiles.role, "admin"),
        sql`(${schema.profiles.superAdmin} or exists (select 1 from admin_grants g where g.admin_id = ${schema.profiles.id} and g.area = 'help' and (g.expires_at is null or g.expires_at > now())))`,
      ),
    )
    .limit(20);
}

async function tellTeam(ticketId: string, subject: string, assignedTo: string | null) {
  try {
    const admins = await helpAdmins();
    const to = assignedTo ? admins.filter((a) => a.id === assignedTo) : admins;
    await Promise.all(
      to.map((a) =>
        notify(a.id, "help.new", {
          title: translator(a.locale)("help.adminPushTitle"),
          body: subject.slice(0, 120),
          url: localeHref(a.locale, adminHelpPath(ticketId)),
          tag: `help-${ticketId}`,
        }),
      ),
    );
  } catch (error) {
    console.error("help push failed", error);
  }
}

const err = (issues: z.core.$ZodIssue[]): MessageKey => {
  const msg = issues[0]?.message;
  return msg === "help.tooShort" || msg === "help.subjectShort" ? msg : "common.genericError";
};

/** Owner or vet: write to the team. The page they came from and a short device line go with it. */
export async function createTicket(input: z.input<typeof newTicketSchema>): Promise<HelpResult> {
  const viewer = await actionViewer();
  if (!viewer) return { ok: false, error: "common.signInFirst" };
  const parsed = newTicketSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: err(parsed.error.issues) };
  if (!(await rateLimit(`help-new:${viewer.id}`, 5, 3600))) return { ok: false, error: "common.tooMany" };
  const { kind, subject, body, pagePath } = parsed.data;
  const ua = (await headers()).get("user-agent");
  const [ticket] = await db()
    .insert(T)
    .values({
      userId: viewer.id,
      role: viewer.role,
      kind,
      subject,
      pagePath: cleanPagePath(pagePath),
      device: deviceLine(ua),
    })
    .returning({ id: T.id });
  if (!ticket) return { ok: false, error: "common.genericError" };
  await db().insert(M).values({ ticketId: ticket.id, senderId: viewer.id, body });
  await tellTeam(ticket.id, subject, null);
  return { ok: true, id: ticket.id };
}

/** The asker writes again (a solved request opens again). */
export async function replyAsUser(ticketId: string, text: string): Promise<HelpResult> {
  const viewer = await actionViewer();
  if (!viewer) return { ok: false, error: "common.signInFirst" };
  const body = helpBody.safeParse(text);
  if (!body.success) return { ok: false, error: err(body.error.issues) };
  if (!uuid.safeParse(ticketId).success) return { ok: false, error: "common.notAllowed" };
  if (!(await rateLimit(`help-reply:${viewer.id}`, 30, 3600))) return { ok: false, error: "common.tooMany" };
  const [ticket] = await db()
    .update(T)
    .set({ status: statusAfter("open", "user"), updatedAt: new Date() })
    .where(and(eq(T.id, ticketId), eq(T.userId, viewer.id)))
    .returning({ id: T.id, subject: T.subject, assignedTo: T.assignedTo });
  if (!ticket) return { ok: false, error: "common.notAllowed" };
  await db().insert(M).values({ ticketId, senderId: viewer.id, body: body.data });
  await tellTeam(ticketId, ticket.subject, ticket.assignedTo);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** The asker says it's solved. */
export async function resolveMine(ticketId: string): Promise<HelpResult> {
  const viewer = await actionViewer();
  if (!viewer) return { ok: false, error: "common.signInFirst" };
  if (!uuid.safeParse(ticketId).success) return { ok: false, error: "common.notAllowed" };
  const done = await db()
    .update(T)
    .set({ status: "resolved", updatedAt: new Date() })
    .where(and(eq(T.id, ticketId), eq(T.userId, viewer.id)))
    .returning({ id: T.id });
  if (done.length === 0) return { ok: false, error: "common.notAllowed" };
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Admin (help area): reply to the asker, or keep an internal note only admins
 * see. A reply is pushed to the asker; both are in the audit log.
 */
export async function replyAsTeam(ticketId: string, text: string, internal: boolean): Promise<HelpResult> {
  const me = await actionArea("help");
  if (!me) return { ok: false, error: "team.superOnly" };
  const body = helpBody.safeParse(text);
  if (!body.success) return { ok: false, error: err(body.error.issues) };
  if (!uuid.safeParse(ticketId).success) return { ok: false, error: "common.notAllowed" };
  const [current] = await db()
    .select({ status: T.status, userId: T.userId, role: T.role, assignedTo: T.assignedTo })
    .from(T)
    .where(eq(T.id, ticketId))
    .limit(1);
  if (!current || !isHelpStatus(current.status)) return { ok: false, error: "common.notAllowed" };
  await db()
    .update(T)
    .set({
      status: statusAfter(current.status, internal ? "note" : "team"),
      updatedAt: new Date(),
      // Whoever answers first takes it, unless someone already has it.
      assignedTo: current.assignedTo ?? me.id,
    })
    .where(eq(T.id, ticketId));
  await db().insert(M).values({ ticketId, senderId: me.id, fromTeam: true, internal, body: body.data });
  await audit(me.id, internal ? "help.note" : "help.reply", "help", ticketId, { length: body.data.length });
  if (!internal) {
    const [asker] = await db()
      .select({ locale: schema.profiles.locale })
      .from(schema.profiles)
      .where(eq(schema.profiles.id, current.userId))
      .limit(1);
    const locale = asker?.locale ?? "bn";
    await notify(current.userId, "help.reply", {
      title: translator(locale)("help.pushTitle"),
      body: body.data.slice(0, 120),
      url: localeHref(locale, helpTicketPath(ticketId, current.role === "vet")),
      tag: `help-${ticketId}`,
    });
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Admin (help area): give the request to an admin (or nobody). */
export async function assignTicket(ticketId: string, adminId: string | null): Promise<HelpResult> {
  const me = await actionArea("help");
  if (!me) return { ok: false, error: "team.superOnly" };
  if (!uuid.safeParse(ticketId).success || (adminId !== null && !uuid.safeParse(adminId).success))
    return { ok: false, error: "common.notAllowed" };
  if (adminId && !(await helpAdmins()).some((a) => a.id === adminId))
    return { ok: false, error: "common.notAllowed" };
  const done = await db()
    .update(T)
    .set({ assignedTo: adminId, updatedAt: new Date() })
    .where(eq(T.id, ticketId))
    .returning({ subject: T.subject });
  if (done.length === 0) return { ok: false, error: "common.notAllowed" };
  await audit(me.id, "help.assign", "help", ticketId, { to: adminId });
  if (adminId && adminId !== me.id) await tellTeam(ticketId, done[0]?.subject ?? "", adminId);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Admin (help area): mark solved, or open again. */
export async function setTicketStatus(ticketId: string, status: string): Promise<HelpResult> {
  const me = await actionArea("help");
  if (!me) return { ok: false, error: "team.superOnly" };
  if (!uuid.safeParse(ticketId).success || !isHelpStatus(status))
    return { ok: false, error: "common.notAllowed" };
  const done = await db()
    .update(T)
    .set({ status, updatedAt: new Date() })
    .where(eq(T.id, ticketId))
    .returning({ id: T.id });
  if (done.length === 0) return { ok: false, error: "common.notAllowed" };
  await audit(me.id, "help.status", "help", ticketId, { status });
  revalidatePath("/", "layout");
  return { ok: true };
}
