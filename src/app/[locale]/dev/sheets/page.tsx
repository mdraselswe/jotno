import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isProduction } from "@/config";
import { PrescriptionSheet } from "@/features/consults/server";
import { InvoiceSheet } from "@/features/shop/server";
import { getFormatter, getLocale, getT } from "@/i18n/server";

/**
 * The printable documents with sample data, alone on the page so they print
 * as they would for real. `?doc=rx|invoice`, `&long=1` for a two- or
 * three-page sample (check the frame repeats on every page in the print
 * preview). Development only.
 */
export default function SheetsPage({ searchParams }: PageProps<"/[locale]/dev/sheets">) {
  if (isProduction) notFound();
  return (
    <Suspense>
      <Sheets searchParams={searchParams} />
    </Suspense>
  );
}

async function Sheets({ searchParams }: Pick<PageProps<"/[locale]/dev/sheets">, "searchParams">) {
  const sp = await searchParams;
  const doc = sp.doc === "invoice" ? "invoice" : "rx";
  const long = sp.long === "1";
  const [locale, t, fmt] = await Promise.all([getLocale(), getT(), getFormatter()]);

  if (doc === "invoice") {
    const base = [
      { name: "Royal Canin Kitten 2kg", price: 180000, qty: 1 },
      { name: "Deworming tablet (cat)", price: 15000, qty: 3 },
      { name: "Flea comb", price: 20000, qty: 1 },
    ];
    const items = (long ? Array.from({ length: 12 }, () => base).flat() : base).map((x, i) => ({
      ...x,
      id: String(i),
    }));
    const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
    return (
      <div className="container-page py-8 print:p-0">
        <div className="mx-auto w-full max-w-3xl">
          <InvoiceSheet
            locale={locale}
            t={t}
            fmt={fmt}
            order={{
              number: 1042,
              createdAt: new Date(Date.UTC(2026, 11, 1, 9, 30)),
              status: "paid",
              subtotal,
              discount: 20000,
              couponCode: "WELCOME",
              deliveryFee: 6000,
              total: subtotal - 20000 + 6000,
              paymentMethod: "bkash",
              name: "রাফিয়া ইসলাম",
              phone: "01711-000000",
              address: "বাড়ি ১২, রোড ৫, ধানমন্ডি",
              districtId: 1,
              note: "Please call before delivery.",
              items,
            }}
          />
        </div>
      </div>
    );
  }

  const meds = [
    {
      name: "Metronidazole 200 mg tablet",
      dose: "½ tablet",
      frequency: "Twice a day after food",
      days: 5,
      note: "Crush and mix with wet food. Stop and call if vomiting starts.",
    },
    { name: "Oral rehydration salts (ORS)", dose: "10 ml", frequency: "Every 3 hours", days: 2, note: null },
    {
      name: "Probiotic paste (feline)",
      dose: "1 g",
      frequency: "Once a day",
      days: 7,
      note: "Give at least 2 hours apart from the antibiotic.",
    },
    {
      name: "Famotidine 10 mg tablet",
      dose: "¼ tablet",
      frequency: "Once a day before food",
      days: 5,
      note: null,
    },
  ];
  const items = long
    ? [...meds, ...meds, ...meds, ...meds].map((m, i) => ({ ...m, name: `${m.name} (${i + 1})` }))
    : meds;
  const advice =
    "Small meals 4–5 times a day: boiled chicken and rice for 3 days, then mix back the usual food slowly.\nKeep fresh water near her at all times.\nSee a vet in person at once if she stops drinking, the vomiting has blood, or she is very weak.";

  return (
    <div className="container-page py-8 print:p-0">
      <div className="mx-auto w-full max-w-3xl">
        <PrescriptionSheet
          locale={locale}
          t={t}
          fmt={fmt}
          today="2026-12-02"
          items={items}
          rx={{
            consultId: "1a2b3c4d-0000-4000-8000-000000000000",
            updatedAt: new Date(Date.UTC(2026, 11, 2, 6, 0)),
            diagnosis: "Acute gastroenteritis after a sudden food change; mild dehydration.",
            summary: "Vomiting twice since last night, soft stool, eating less. Drinking normally.",
            advice: long ? `${advice}\n\n${advice}` : advice,
            followUpDays: 5,
            followUpOf: long ? { at: new Date(Date.UTC(2026, 10, 25, 9, 0)), ref: "9F8E7D6C" } : null,
            vet: {
              displayName: "Dr. Arifur Rahman",
              title: "Small-animal vet",
              qualifications: "DVM (BAU), MS in Surgery",
              registrationBody: "BVC",
              registrationNo: "4321",
              clinicName: "Rahman Pet Care",
              address: "House 12, Road 5, Dhanmondi, Dhaka",
              phonePublic: "01711-123456",
            },
            ownerName: "রাফিয়া ইসলাম",
            pet: {
              name: "Mini",
              speciesId: 2,
              breedId: null,
              sex: "female",
              birthDate: "2024-03-10",
              weightGrams: 3400,
            },
          }}
        />
      </div>
    </div>
  );
}
