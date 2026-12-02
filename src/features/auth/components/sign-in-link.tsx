"use client";

import type { VariantProps } from "class-variance-authority";
import { Suspense, type ReactNode } from "react";
import type { buttonVariants } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { useLocale } from "@/i18n/client";
import { signInHref } from "../next-path";
import { useSignInHref } from "./use-sign-in-href";

type Props = VariantProps<typeof buttonVariants> & { className?: string; children: ReactNode };

/**
 * "Sign in" that brings the person back to this page. The page's path is URL
 * data, so the `?next=` link streams in under Suspense; the prerendered
 * fallback is the plain sign-in link (pages with unknown paths, like the 404,
 * still prerender).
 */
export function SignInLink(props: Props) {
  const locale = useLocale();
  return (
    <Suspense fallback={<ButtonLink {...props} href={signInHref(locale, "/")} />}>
      <WithReturn {...props} />
    </Suspense>
  );
}

function WithReturn(props: Props) {
  return <ButtonLink {...props} href={useSignInHref()} />;
}
