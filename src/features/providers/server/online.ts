import "server-only";
import { sql } from "drizzle-orm";
import { schema } from "@/infrastructure/db";

const p = schema.providers;

/** The minute of the day in Dhaka, in SQL (duty hours are stored that way). */
const dhakaMinuteSql = sql`(extract(hour from (now() at time zone 'Asia/Dhaka')) * 60 + extract(minute from (now() at time zone 'Asia/Dhaka')))::int`;

/** "Available now" switched on and not expired (the vet's own switch). */
export const switchOnSql = sql<boolean>`(${p.availableNow} and (${p.availableUntil} is null or ${p.availableUntil} > now()))`;

/** Inside the vet's duty hours now (an end before the start runs past midnight; equal: all day). */
export const inDutySql = sql<boolean>`(${p.dutyStart} is not null and ${p.dutyEnd} is not null and (
  case
    when ${p.dutyStart} = ${p.dutyEnd} then true
    when ${p.dutyStart} < ${p.dutyEnd} then ${dhakaMinuteSql} >= ${p.dutyStart} and ${dhakaMinuteSql} < ${p.dutyEnd}
    else ${dhakaMinuteSql} >= ${p.dutyStart} or ${dhakaMinuteSql} < ${p.dutyEnd}
  end))`;

/** Marked busy for a while ("busy for an hour", or after a missed chat). */
export const busySql = sql<boolean>`(${p.busyUntil} is not null and ${p.busyUntil} > now())`;

/**
 * Online now, the one rule for every page and for quick help: the switch is on
 * or it is inside the duty hours, and the vet isn't marked busy. Mirrors
 * `isOnline` in ../online.ts.
 */
export const onlineSql = sql<boolean>`(not ${busySql} and (${switchOnSql} or ${inDutySql}))`;
