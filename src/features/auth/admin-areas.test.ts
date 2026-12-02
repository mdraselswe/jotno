import { describe, expect, it } from "vitest";
import { grantEnds, liveAreas, mayUse } from "./admin-areas";

const now = new Date("2026-12-02T06:00:00Z");

describe("admin areas", () => {
  it("keeps only grants still in force, known areas, in the usual order", () => {
    const areas = liveAreas(
      [
        { area: "shop", expiresAt: null },
        { area: "consults", expiresAt: new Date("2026-12-03T00:00:00Z") },
        { area: "payments", expiresAt: new Date("2026-12-01T00:00:00Z") },
        { area: "nonsense", expiresAt: null },
      ],
      now,
    );
    expect(areas).toEqual(["consults", "shop"]);
  });

  it("super admins use everything; others only what they were given, never the team", () => {
    expect(mayUse({ super: true, areas: [] }, "team")).toBe(true);
    expect(mayUse({ super: false, areas: ["help"] }, "help")).toBe(true);
    expect(mayUse({ super: false, areas: ["help"] }, "payments")).toBe(false);
    expect(mayUse({ super: false, areas: ["help"] }, "team")).toBe(false);
    expect(mayUse(null, "help")).toBe(false);
  });

  it("works out when a grant ends", () => {
    expect(grantEnds("forever", now)).toBeNull();
    expect(grantEnds("7d", now)?.toISOString()).toBe("2026-12-09T06:00:00.000Z");
    expect(grantEnds("date", now, "2026-12-10")?.toISOString()).toBe("2026-12-10T17:59:59.000Z");
    expect(grantEnds("date", now, "10/12/2026")).toBeNull();
  });
});
