/**
 * ✏️ The Jotno mark: a paw with a rounded medical cross cut out of its main
 * pad, so it reads at a glance as care for animals (a vet app). Four toes on
 * one arc, even gaps between toes and pad. Plain SVG data in a 100×100 box,
 * shared by the logo (components/brand/logo.tsx, static and animated) and the
 * generated app icons (scripts/generate-assets.ts).
 */
export const MARK_VIEWBOX = "0 0 100 100";

/** The main pad. */
export const MARK_PAD =
  "M50 45C61.5 45 71 53 76.5 62.5C82.5 73 80 85.5 68.5 87C61.5 88 56.5 85 50 85C43.5 85 38.5 88 31.5 87C20 85.5 17.5 73 23.5 62.5C29 53 38.5 45 50 45Z";

/** Four toes: [cx, cy, rx, ry, rotate]. */
export const MARK_TOES: readonly (readonly [number, number, number, number, number])[] = [
  [19, 41, 7.8, 9.8, -26],
  [36, 23, 8.4, 10.6, -9],
  [64, 23, 8.4, 10.6, 9],
  [81, 41, 7.8, 9.8, 26],
];

/** The cross, cut out of the pad: two rounded bars, [x, y, width, height, corner radius]. */
export const MARK_CROSS: readonly (readonly [number, number, number, number, number])[] = [
  [45.5, 55, 9, 24, 1.8],
  [38, 62.5, 24, 9, 1.8],
];

/** SVG markup of the mark (no outer <svg>) for scripts: the cross drawn in `cross` on top. */
export function markSvg(paw: string, cross: string): string {
  const toes = MARK_TOES.map(
    ([cx, cy, rx, ry, r]) =>
      `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${r} ${cx} ${cy})" fill="${paw}"/>`,
  ).join("");
  const bars = MARK_CROSS.map(
    ([x, y, w, h, rx]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${cross}"/>`,
  ).join("");
  return `${toes}<path d="${MARK_PAD}" fill="${paw}"/>${bars}`;
}
