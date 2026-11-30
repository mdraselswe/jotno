import {
  CalendarDays,
  MessagesSquare,
  PawPrint,
  ShoppingBag,
  Siren,
  Stethoscope,
  Syringe,
} from "lucide-react";
import type { Route } from "next";
import type { CSSProperties } from "react";
import { Companion, CompanionCard } from "@/components/brand/companion";
import { EmptyState, StatCard, StatGrid, StatusBadge } from "@/components/layout/app-ui";
import {
  GroupedList,
  GroupedRow,
  GroupedSection,
  IconTile,
  InfoRows,
  type TileTone,
} from "@/components/layout/grouped-list";
import { HealthRing } from "@/components/layout/health-ring";
import { SectionBand, SectionCallout } from "@/components/layout/section-band";
import { Segmented } from "@/components/layout/segmented";
import { Button } from "@/components/ui/button";

const TONES: TileTone[] = ["blue", "orange", "green", "amber", "red", "violet", "pink", "teal", "gray"];

/**
 * The A+C kit (ADR 0017) on /dev: every shared piece with sample content in
 * both scripts, so a change to tokens or knobs shows here first. Development
 * only, like the rest of /dev (sample text is not translated on purpose).
 */
export function AcKit({ base }: { base: string }) {
  const seg = (q: string) => `${base}?seg=${q}` as Route;
  return (
    <div className="grid gap-8">
      <CompanionCard
        title="শুভ সকাল, নুসরাত"
        say={
          <>
            মিঠুর জলাতঙ্কের টিকা <b>৩ দিন পরে</b>। আজ একটা রিমাইন্ডার রাখব?
          </>
        }
      >
        <Button>রিমাইন্ডার রাখুন</Button>
        <Button variant="soft">পরে</Button>
      </CompanionCard>

      <div className="flex flex-wrap items-end gap-6">
        {["3rem", "4.5rem", "6rem"].map((s) => (
          <Companion key={s} size={s} live />
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {TONES.map((tone) => (
          <IconTile key={tone} icon={PawPrint} tone={tone} />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone="warning">শিগগির</StatusBadge>
        <StatusBadge tone="success">ঠিক আছে</StatusBadge>
        <StatusBadge tone="danger">আজ</StatusBadge>
        <StatusBadge tone="primary">Paid</StatusBadge>
        <StatusBadge tone="info">Info</StatusBadge>
        <StatusBadge>Neutral</StatusBadge>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button size="lg">ভেটের সাথে চ্যাট</Button>
        <Button>Primary</Button>
        <Button variant="soft">Soft</Button>
        <Button variant="outline">Outline</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="ghost">Ghost</Button>
      </div>

      {/* Marketing sections: full-width bands, and a call-out card (edge to edge on phones). */}
      <div className="-mx-4 overflow-hidden rounded-(--radius-3xl) sm:-mx-6">
        {(["card", "canvas", "blue", "amber", "green", "red"] as const).map((tone) => (
          <SectionBand key={tone} tone={tone} className="grid gap-3">
            <h3 className="title-display text-2xl">Band · {tone}</h3>
            <p className="rounded-(--radius-2xl) bg-card p-4 shadow-(--shadow-card)">
              ভেতরের কার্ড: সাদা ব্যান্ডে ক্যানভাস রঙের ঘর, রঙিন ব্যান্ডে সাদা কার্ড।
            </p>
          </SectionBand>
        ))}
        <SectionCallout tone="primary" className="grid gap-3">
          <h3 className="title-display text-2xl">Card · primary</h3>
          <p>আলাদা করে চোখে পড়ার মতো এক-দুটি অংশের জন্য।</p>
        </SectionCallout>
      </div>

      <div className="grid max-w-md gap-3">
        <Segmented
          label="Filter"
          items={[
            { href: seg("all"), label: "সবাই", active: true },
            { href: seg("online"), label: "অনলাইন", active: false },
            { href: seg("nearby"), label: "কাছে", active: false },
          ]}
        />
        <Segmented
          size="sm"
          label="Sort"
          items={[
            { href: seg("new"), label: "New", active: false },
            { href: seg("price"), label: "Price", active: true, count: 12 },
          ]}
        />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <GroupedSection id="kit-health" title="স্বাস্থ্য">
          {[
            { t: "জলাতঙ্কের টিকা", s: "৩ দিন পরে", v: 80, tone: "amber" as const, tag: "শিগগির" },
            { t: "কৃমিনাশক", s: "১২ দিন পরে", v: 55, tone: "green" as const, tag: "ঠিক আছে" },
            { t: "চেকআপ", s: "আজ", v: 100, tone: "red" as const, tag: "আজ" },
          ].map((r, i) => (
            <GroupedRow
              key={r.t}
              className="rv"
              style={{ "--i": i } as CSSProperties}
              lead={<IconTile icon={Syringe} tone={r.tone} />}
              title={r.t}
              sub={r.s}
              trail={
                <>
                  <HealthRing value={r.v} tone={r.tone} />
                </>
              }
              href={base as Route}
            />
          ))}
        </GroupedSection>

        <div className="grid content-start gap-2">
          <GroupedList label="Quick actions">
            <GroupedRow
              lead={<IconTile icon={Stethoscope} />}
              title="ভেট খুঁজুন"
              sub="আপনার কাছের যাচাই করা ভেট"
              href={base as Route}
            />
            <GroupedRow
              lead={<IconTile icon={MessagesSquare} tone="green" />}
              title="চ্যাট"
              sub="২টি নতুন মেসেজ"
              trail={<StatusBadge tone="primary">২</StatusBadge>}
              href={base as Route}
            />
            <GroupedRow
              lead={<IconTile icon={ShoppingBag} tone="orange" />}
              title="শপ"
              sub="খাবার, ওষুধ, খেলনা"
              href={base as Route}
            />
            <GroupedRow lead={<IconTile icon={Siren} tone="red" />} title="জরুরি" sub="দিন-রাত যেকোনো সময়" />
          </GroupedList>
          <InfoRows
            rows={[
              { label: "প্রজাতি", value: "বিড়াল" },
              { label: "ওজন", value: "৪.২ কেজি" },
              { label: "বয়স", value: "২ বছর" },
            ]}
          />
        </div>
      </div>

      <StatGrid>
        <StatCard label="আজকের চ্যাট" value="১২" icon={MessagesSquare} tone="primary" />
        <StatCard label="অ্যাপয়েন্টমেন্ট" value="৪" icon={CalendarDays} tone="success" />
        <StatCard label="উত্তর বাকি" value="২" icon={Siren} tone="warning" hint="১৫ মিনিটের বেশি" />
      </StatGrid>

      <EmptyState
        title="এখনো কোনো পোষা প্রাণী নেই"
        body="প্রথমটা যোগ করুন, যত্ন টিকা আর কৃমিনাশকের সময় মনে রাখবে।"
        action={<Button>পোষা প্রাণী যোগ করুন</Button>}
      />
    </div>
  );
}
