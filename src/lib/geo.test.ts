import { describe, expect, it } from "vitest";
import {
  DEFAULT_RADIUS_KM,
  parseMapLocation,
  parseNear,
  parseRadius,
  SHORT_MAP_LINK,
  widerRadius,
} from "./geo";

describe("near me", () => {
  it("accepts only known radii", () => {
    expect(parseRadius("5")).toBe(5);
    expect(parseRadius("7")).toBe(DEFAULT_RADIUS_KM);
    expect(parseRadius(null)).toBe(DEFAULT_RADIUS_KM);
  });
  it("suggests the next radius up", () => {
    expect(widerRadius(10)).toBe(25);
    expect(widerRadius(50)).toBeNull();
  });
  it("reads a point in Bangladesh and rejects junk", () => {
    expect(parseNear("23.7808,90.4067")).toEqual({ lat: 23.7808, lon: 90.4067 });
    expect(parseNear("51.5,-0.12")).toBeNull();
    expect(parseNear("abc,90")).toBeNull();
    expect(parseNear("23.7")).toBeNull();
  });
});

describe("parseMapLocation", () => {
  const dhaka = { lat: 23.7808, lon: 90.4152 };
  it("reads plain coordinates", () => {
    expect(parseMapLocation("23.7808, 90.4152")).toEqual(dhaka);
    expect(parseMapLocation(" 23.7808 90.4152 ")).toEqual(dhaka);
  });
  it("reads map links", () => {
    expect(parseMapLocation("https://www.google.com/maps/@23.7808,90.4152,17z")).toEqual(dhaka);
    expect(
      parseMapLocation("https://www.google.com/maps/place/X/@23.7,90.4,17z/data=!3d23.7808!4d90.4152"),
    ).toEqual(dhaka);
    expect(parseMapLocation("https://maps.google.com/?q=23.7808,90.4152")).toEqual(dhaka);
    expect(parseMapLocation("https://maps.apple.com/?ll=23.7808,90.4152")).toEqual(dhaka);
    expect(parseMapLocation("https://www.openstreetmap.org/?mlat=23.7808&mlon=90.4152")).toEqual(dhaka);
    expect(parseMapLocation("https://www.openstreetmap.org/#map=17/23.7808/90.4152")).toEqual(dhaka);
  });
  it("refuses places outside Bangladesh and text without a point", () => {
    expect(parseMapLocation("51.5, -0.12")).toBeNull();
    expect(parseMapLocation("Mirpur 10, Dhaka")).toBeNull();
    expect(parseMapLocation("https://maps.app.goo.gl/AbC123")).toBeNull();
  });
  it("knows a short link when it sees one", () => {
    expect(SHORT_MAP_LINK.test("https://maps.app.goo.gl/AbC123")).toBe(true);
    expect(SHORT_MAP_LINK.test("https://maps.app.goo.gl/AbC123?g_st=ic")).toBe(true);
    expect(SHORT_MAP_LINK.test("https://evil.com/maps.app.goo.gl/x")).toBe(false);
  });
});
