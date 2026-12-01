/** Hosts that only ever serve a developer's own machine (dev server, e2e). */
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Whether one-click demo sign-in may run on this deploy: only when the site
 * URL points at the demo host (or a local machine). A live deploy that got
 * NEXT_PUBLIC_DEMO_LOGIN by mistake still refuses it.
 */
export function isDemoHost(siteUrl: string, demoHost: string | undefined): boolean {
  let host: string;
  try {
    host = new URL(siteUrl).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (LOOPBACK.has(host)) return true;
  return Boolean(demoHost) && host === demoHost?.toLowerCase();
}
