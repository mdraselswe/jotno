import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOCALE, isLocale, localePath } from "@/config/locale";
import { site } from "@/config";
import { publicEnv } from "@/config/env";
import { ROUTES } from "@/config/routes";
import { justCreated, safeNext } from "@/features/auth";
import { supabaseAdmin, supabaseServer } from "@/infrastructure/supabase/server";
import { publicOrigin } from "@/lib/public-origin";

/** Google sign-in comes back here with a one-time code; we swap it for a session cookie. */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const localeParam = url.searchParams.get("locale") ?? DEFAULT_LOCALE;
  const locale = isLocale(localeParam) ? localeParam : DEFAULT_LOCALE;
  const code = url.searchParams.get("code");
  // Behind the proxy the request URL is http://0.0.0.0:3000: redirect to the address the browser used.
  const origin = publicOrigin(request.headers, url, site.url);
  const login = new URL(`${localePath(locale, ROUTES.login)}/`, origin);

  if (!code) {
    login.searchParams.set("error", "1");
    return NextResponse.redirect(login);
  }
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    login.searchParams.set("error", "1");
    return NextResponse.redirect(login);
  }
  // The demo site opens no new accounts. Google makes the account during this sign-in, so a
  // brand-new one is signed out and removed again (it has nothing yet); older accounts carry on.
  if (publicEnv.NEXT_PUBLIC_DEMO) {
    const { data } = await supabase.auth.getUser();
    if (data.user && justCreated(data.user.created_at)) {
      await supabase.auth.signOut();
      await supabaseAdmin()
        .auth.admin.deleteUser(data.user.id)
        .catch(() => undefined);
      login.searchParams.set("error", "demo");
      return NextResponse.redirect(login);
    }
  }
  const target = safeNext(url.searchParams.get("next"), `${localePath(locale, ROUTES.account)}/`, locale);
  return NextResponse.redirect(new URL(target, origin));
}
