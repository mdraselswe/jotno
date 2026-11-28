import { describe, expect, it } from "vitest";
import {
  adoptionInputSchema,
  ADOPTION_SPECIES,
  birthDateFromAge,
  daysLeft,
  findForbidden,
  isAdoptionSpecies,
  isLive,
  plausibleBirthDate,
  whatsappHref,
} from "./rules";

describe("findForbidden", () => {
  it("lets ordinary descriptions through", () => {
    expect(findForbidden("খুব শান্ত, বাচ্চাদের সাথে মিশে যায়। বাসা বদলের কারণে দিচ্ছি।")).toBeNull();
    expect(findForbidden("Calm, litter trained, gets along with other cats.")).toBeNull();
    expect(findForbidden("ভালো না লাগলে ফিরে দেবেন।")).toBeNull();
  });

  it("allows saying it is free", () => {
    expect(findForbidden("বিনামূল্যে দিচ্ছি, শুধু যত্ন নেবেন।")).toBeNull();
    expect(findForbidden("বিনা মূল্যে দেওয়া হবে")).toBeNull();
    expect(findForbidden("Free to a loving home, free of cost.")).toBeNull();
  });

  it("blocks asking for money, in Bangla and English", () => {
    for (const text of [
      "দাম ৫০০০ টাকা",
      "মাত্র ২০০০ টাকায় দিচ্ছি",
      "বিক্রি করা হবে",
      "বিকাশে পাঠাবেন",
      "৳1500",
      "Price 3000",
      "for sale, 2500 tk",
      "small rehoming fee",
      "send by bkash",
      "3000/-",
      "only $20",
      "শুধু ফি দিতে হবে",
    ]) {
      expect(findForbidden(text), text).toBe("money");
    }
  });

  it("blocks phone numbers in the public text", () => {
    expect(findForbidden("call 01712345678")).toBe("phone");
    expect(findForbidden("ফোন: ০১৭১২-৩৪৫৬৭৮")).toBe("phone");
    expect(findForbidden("+880 1712 345 678")).toBe("phone");
  });
});

describe("species", () => {
  it("allows only cats, dogs and rabbits", () => {
    expect(ADOPTION_SPECIES.map((s) => s.slug).sort()).toEqual(["cat", "dog", "rabbit"]);
    expect(isAdoptionSpecies(1)).toBe(true);
    expect(isAdoptionSpecies(3)).toBe(false); // bird
    expect(isAdoptionSpecies(5)).toBe(false); // cow
    expect(isAdoptionSpecies(null)).toBe(false);
  });
});

describe("dates", () => {
  it("works out a birthday from an age", () => {
    expect(birthDateFromAge(4, "months", "2026-11-29")).toBe("2026-07-28");
    expect(birthDateFromAge(2, "years", "2026-03-15")).toBe("2024-03-15");
    expect(birthDateFromAge(0, "months", "2026-01-31")).toBe("2026-01-28");
  });

  it("accepts only plausible birthdays", () => {
    expect(plausibleBirthDate(null, "2026-11-29")).toBe(true);
    expect(plausibleBirthDate("2025-01-01", "2026-11-29")).toBe(true);
    expect(plausibleBirthDate("2027-01-01", "2026-11-29")).toBe(false);
    expect(plausibleBirthDate("1980-01-01", "2026-11-29")).toBe(false);
  });

  it("tells live posts and days left", () => {
    const now = new Date("2026-11-29T10:00:00Z");
    const later = new Date("2026-12-09T09:00:00Z");
    expect(isLive({ status: "available", expiresAt: later }, now)).toBe(true);
    expect(isLive({ status: "adopted", expiresAt: later }, now)).toBe(false);
    expect(isLive({ status: "available", expiresAt: new Date("2026-11-28T00:00:00Z") }, now)).toBe(false);
    expect(daysLeft(later, now)).toBe(9);
    expect(daysLeft(new Date("2026-11-01T00:00:00Z"), now)).toBe(0);
  });
});

describe("adoptionInputSchema", () => {
  const valid = {
    patientId: null,
    name: "Mini",
    speciesId: 1,
    breedId: 1,
    sex: "female" as const,
    birthDate: "2026-07-01",
    vaccinated: true,
    neutered: false,
    districtId: 47,
    areaId: null,
    description: "Very calm and friendly, uses the litter box, eats dry food.",
    photoPaths: ["adoption/u/a.jpg"],
    contactPhone: "01712345678",
    onWhatsapp: true,
    pledge: true as const,
  };

  it("accepts a complete post", () => {
    expect(adoptionInputSchema.safeParse(valid).success).toBe(true);
  });

  it("needs the pledge, a photo, an allowed animal and a matching breed", () => {
    expect(adoptionInputSchema.safeParse({ ...valid, pledge: false }).success).toBe(false);
    expect(adoptionInputSchema.safeParse({ ...valid, photoPaths: [] }).success).toBe(false);
    expect(adoptionInputSchema.safeParse({ ...valid, photoPaths: ["a", "b", "c", "d"] }).success).toBe(false);
    expect(adoptionInputSchema.safeParse({ ...valid, speciesId: 3, breedId: null }).success).toBe(false);
    expect(adoptionInputSchema.safeParse({ ...valid, breedId: 7 }).success).toBe(false); // a dog breed
    expect(adoptionInputSchema.safeParse({ ...valid, districtId: 999 }).success).toBe(false);
    expect(adoptionInputSchema.safeParse({ ...valid, description: "short" }).success).toBe(false);
  });
});

describe("links", () => {
  it("builds a WhatsApp link in international format", () => {
    expect(whatsappHref("01712345678")).toBe("https://wa.me/8801712345678");
  });
});
