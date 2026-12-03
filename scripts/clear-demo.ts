/**
 * Removes every demo row (is_demo = true, and demo users with everything they
 * own) before real users arrive. Run once against the cloud database:
 *
 *   DATABASE_URL=… pnpm db:clear-demo        (or set it in .env.local)
 *   pnpm db:clear-demo --dry-run             counts only, changes nothing
 *
 * Then set NEXT_PUBLIC_DEMO=false and redeploy so the demo banner goes away.
 */
import { existsSync } from "node:fs";
import postgres from "postgres";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}
const dryRun = process.argv.includes("--dry-run");
const sql = postgres(url, { max: 1, prepare: false });

const STEPS: { label: string; query: string }[] = [
  // Keep real orders readable: detach demo products from order lines first.
  {
    label: "order lines → demo products",
    query:
      "update public.order_items set product_id = null where product_id in (select id from public.products where is_demo)",
  },
  // Demo people's activity. A person's chats, bookings, pets and money rows are never deleted
  // with them (the foreign keys refuse), so they go here first, oldest dependency last.
  ...[
    "delete from public.ledger_entries where payment_id in (select id from public.payments where user_id in (select id from public.profiles where is_demo)) or provider_id in (select id from public.providers where is_demo)",
    "delete from public.payouts where provider_id in (select id from public.providers where is_demo)",
    "delete from public.quick_requests where owner_id in (select id from public.profiles where is_demo) or provider_id in (select id from public.providers where is_demo)",
    "delete from public.reviews where owner_id in (select id from public.profiles where is_demo)",
    "delete from public.consults where owner_id in (select id from public.profiles where is_demo) or provider_id in (select id from public.providers where is_demo)",
    "delete from public.appointments where owner_id in (select id from public.profiles where is_demo) or provider_id in (select id from public.providers where is_demo)",
    "delete from public.stock_movements where created_by in (select id from public.profiles where is_demo)",
    "delete from public.orders where user_id in (select id from public.profiles where is_demo)",
    "delete from public.payments where user_id in (select id from public.profiles where is_demo)",
    "delete from public.patients where owner_id in (select id from public.profiles where is_demo)",
  ].map((query) => ({ label: `demo people's ${/from public\.(\w+)/.exec(query)?.[1] ?? "rows"}`, query })),
  { label: "demo products", query: "delete from public.products where is_demo" },
  { label: "demo articles", query: "delete from public.articles where is_demo" },
  { label: "demo reviews", query: "delete from public.reviews where is_demo" },
  { label: "demo questions", query: "delete from public.questions where is_demo" },
  { label: "demo adoption posts", query: "delete from public.adoption_posts where is_demo" },
  { label: "demo pets", query: "delete from public.patients where is_demo" },
  { label: "demo vets", query: "delete from public.providers where is_demo" },
  // What the demo admin touched on real rows keeps the change, not the demo name.
  ...["settings.updated_by", "payments.reviewed_by", "payouts.created_by"].map((col) => {
    const [table, column] = col.split(".");
    return {
      label: `${col} → demo admin`,
      query: `update public.${table} set ${column} = null where ${column} in (select id from public.profiles where is_demo)`,
    };
  }),
  // Demo people: the auth user takes the profile, invites, points and notifications with it.
  {
    label: "demo users",
    query: "delete from auth.users where id in (select id from public.profiles where is_demo)",
  },
];

try {
  await sql.begin(async (tx) => {
    for (const step of STEPS) {
      const result = await tx.unsafe(step.query);
      console.log(`${dryRun ? "would remove" : "removed"} ${result.count} × ${step.label}`);
    }
    if (dryRun) throw new Error("dry-run");
  });
  console.log("Done. Set NEXT_PUBLIC_DEMO=false and redeploy.");
} catch (error) {
  if (error instanceof Error && error.message === "dry-run") console.log("Dry run: rolled back.");
  else {
    console.error(error);
    process.exitCode = 1;
  }
} finally {
  await sql.end();
}
