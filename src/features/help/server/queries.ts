import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/infrastructure/db";
import { isHelpStatus, type HelpStatus } from "../rules";

const T = schema.helpTickets;
const M = schema.helpMessages;

export interface TicketSummary {
  id: string;
  kind: string;
  subject: string;
  status: HelpStatus;
  updatedAt: Date;
  createdAt: Date;
}

export interface TicketMessage {
  id: string;
  body: string;
  fromTeam: boolean;
  internal: boolean;
  senderName: string | null;
  createdAt: Date;
}

const status = (s: string): HelpStatus => (isHelpStatus(s) ? s : "open");

/** Someone's own help requests, newest activity first. */
export async function myTickets(userId: string): Promise<TicketSummary[]> {
  const rows = await db()
    .select({
      id: T.id,
      kind: T.kind,
      subject: T.subject,
      status: T.status,
      updatedAt: T.updatedAt,
      createdAt: T.createdAt,
    })
    .from(T)
    .where(eq(T.userId, userId))
    .orderBy(desc(T.updatedAt))
    .limit(50);
  return rows.map((r) => ({ ...r, status: status(r.status) }));
}

async function messagesOf(ticketId: string, withInternal: boolean): Promise<TicketMessage[]> {
  return db()
    .select({
      id: M.id,
      body: M.body,
      fromTeam: M.fromTeam,
      internal: M.internal,
      senderName: schema.profiles.fullName,
      createdAt: M.createdAt,
    })
    .from(M)
    .leftJoin(schema.profiles, eq(schema.profiles.id, M.senderId))
    .where(and(eq(M.ticketId, ticketId), withInternal ? undefined : eq(M.internal, false)))
    .orderBy(asc(M.createdAt))
    .limit(200);
}

/** One of the asker's own requests with its messages (never the team's internal notes). */
export async function myTicket(id: string, userId: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const [t] = await db()
    .select({
      id: T.id,
      kind: T.kind,
      subject: T.subject,
      status: T.status,
      updatedAt: T.updatedAt,
      createdAt: T.createdAt,
    })
    .from(T)
    .where(and(eq(T.id, id), eq(T.userId, userId)))
    .limit(1);
  if (!t) return null;
  return { ...t, status: status(t.status), messages: await messagesOf(id, false) };
}

export const HELP_SHOWS = ["open", "answered", "resolved", "mine", "all"] as const;
export type HelpShow = (typeof HELP_SHOWS)[number];

/** Admin inbox: requests by status (or the viewer's own), oldest waiting first for open ones. */
export async function adminTickets(show: HelpShow, adminId: string) {
  const rows = await db()
    .select({
      id: T.id,
      kind: T.kind,
      subject: T.subject,
      status: T.status,
      role: T.role,
      updatedAt: T.updatedAt,
      createdAt: T.createdAt,
      who: sql<
        string | null
      >`coalesce(${schema.profiles.fullName}, ${schema.profiles.email}, ${schema.profiles.phone})`,
      assignee: sql<
        string | null
      >`(select coalesce(a.full_name, a.email) from profiles a where a.id = ${T.assignedTo})`,
    })
    .from(T)
    .leftJoin(schema.profiles, eq(schema.profiles.id, T.userId))
    .where(
      show === "all"
        ? undefined
        : show === "mine"
          ? and(eq(T.assignedTo, adminId), inArray(T.status, ["open", "answered"]))
          : eq(T.status, show),
    )
    .orderBy(show === "open" ? asc(T.updatedAt) : desc(T.updatedAt))
    .limit(100);
  return rows.map((r) => ({ ...r, status: status(r.status) }));
}

/** How many requests wait for the team (the admin home and menu). */
export async function openHelpCount(): Promise<number> {
  const [row] = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(T)
    .where(eq(T.status, "open"));
  return row?.n ?? 0;
}

/** Admin: one request with everything (internal notes too), who asked, and who may take it. */
export async function adminTicket(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const [t] = await db()
    .select({
      id: T.id,
      kind: T.kind,
      subject: T.subject,
      status: T.status,
      role: T.role,
      pagePath: T.pagePath,
      device: T.device,
      assignedTo: T.assignedTo,
      userId: T.userId,
      createdAt: T.createdAt,
      updatedAt: T.updatedAt,
      name: schema.profiles.fullName,
      email: schema.profiles.email,
      phone: schema.profiles.phone,
    })
    .from(T)
    .leftJoin(schema.profiles, eq(schema.profiles.id, T.userId))
    .where(eq(T.id, id))
    .limit(1);
  if (!t) return null;
  const admins = await db()
    .select({ id: schema.profiles.id, name: sql<string>`coalesce(full_name, email, phone, '')` })
    .from(schema.profiles)
    .where(
      and(
        eq(schema.profiles.role, "admin"),
        sql`(${schema.profiles.superAdmin} or exists (select 1 from admin_grants g where g.admin_id = ${schema.profiles.id} and g.area = 'help' and (g.expires_at is null or g.expires_at > now())))`,
      ),
    )
    .limit(50);
  return { ...t, status: status(t.status), messages: await messagesOf(id, true), admins };
}
