"use server";

import type { AdminAccess } from "../admin-areas";
import { adminAccess } from "./admin-access";
import { getViewer } from "./session";

/** The signed-in admin's areas, for hiding admin menu links they can't use (pages check again). */
export async function myAdminAccess(): Promise<AdminAccess | null> {
  return adminAccess(await getViewer());
}
