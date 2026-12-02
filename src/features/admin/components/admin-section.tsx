"use client";

import { useEffect, useState, type ReactNode } from "react";
import { SectionLayout, type SectionLink } from "@/components/layout/section-nav";
import { mayUse, myAdminAccess, type AdminAccess, type AdminScope } from "@/features/auth";

/**
 * The admin area's layout: links the admin can't use are left out once their
 * access is known (every link shows until then, so super admins never see the
 * menu jump). Each page checks access again on the server.
 */
export function AdminSectionLayout({
  links,
  children,
}: {
  links: readonly SectionLink[];
  children: ReactNode;
}) {
  const [access, setAccess] = useState<AdminAccess | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    myAdminAccess()
      .then((a) => {
        if (live) setAccess(a);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  const shown =
    access === undefined || access === null
      ? links
      : links.filter((l) => !l.area || mayUse(access, l.area as AdminScope));
  return (
    <SectionLayout links={shown} label="admin.nav" title="section.admin" titleIcon="shield">
      {children}
    </SectionLayout>
  );
}
