import { designSchema, type DesignConfig } from "./schema.ts";

/**
 * ✏️ Jotno's look, as knobs (docs/design-system.md → Design knobs; ADR 0017).
 * A+C: Apple-Health clarity (white grouped lists on a cool grey page, pill
 * controls, soft shadows, no borders) with a Bevel-style companion. Radius
 * 12px (cards 19px, sheets 24px); presses snap, panels glide.
 */
const design: DesignConfig = {
  radius: "0.75rem",
  controlShape: "pill",
  border: "none",
  elevation: "soft",
  density: "airy",
  motion: "smooth",
  texture: "none",
  neutral: { hue: 286, chroma: 0.007 },
};

export const designConfig = designSchema.parse(design);
