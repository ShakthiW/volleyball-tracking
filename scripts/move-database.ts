/**
 * Copy everything to a new database (for example a new Neon database in a closer region).
 *
 *   1. Put the new database's connection string in .env.local as NEW_DATABASE_URL_UNPOOLED (as Vercel names it
 *      with the NEW_ prefix) or TARGET_DATABASE_URL.
 *   2. pnpm db:move --dry-run   shows what would be copied
 *   3. pnpm db:move             creates the tables on the target, copies every row, and checks the counts
 *
 * The source is the current DATABASE_URL_UNPOOLED (or DATABASE_URL). Nothing is deleted from the source.
 * Only the app's tables in the "public" schema are copied (the neon_auth schema is not used by the app).
 */
import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";
import { asc, count } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";
import type { PgTable } from "drizzle-orm/pg-core";
import * as schema from "../lib/db/schema";

config({ path: ".env.local", quiet: true });

const sourceUrl = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
// the new database: its Vercel variables with the NEW_ prefix, or TARGET_DATABASE_URL
const targetUrl = process.env.TARGET_DATABASE_URL ?? process.env.NEW_DATABASE_URL_UNPOOLED ?? process.env.NEW_DATABASE_URL;
const dryRun = process.argv.includes("--dry-run");
const host = (u: string) => new URL(u).hostname.replace(/-pooler/, "");
const region = (u: string) => host(u).match(/\.([a-z]{2}-[a-z]+-\d)\./)?.[1] ?? host(u);

// parents before children, so foreign keys are satisfied as rows arrive
const TABLES: [string, PgTable, (t: never) => unknown][] = [
  ["user", schema.user, (t: typeof schema.user) => t.id],
  ["session", schema.session, (t: typeof schema.session) => t.id],
  ["account", schema.account, (t: typeof schema.account) => t.id],
  ["verification", schema.verification, (t: typeof schema.verification) => t.id],
  ["team", schema.team, (t: typeof schema.team) => t.id],
  ["player", schema.player, (t: typeof schema.player) => t.id],
  ["match", schema.match, (t: typeof schema.match) => t.id],
  ["match_event", schema.matchEvent, (t: typeof schema.matchEvent) => t.id],
] as never;

async function counts(db: ReturnType<typeof drizzle>) {
  const out: Record<string, number> = {};
  for (const [name, table] of TABLES) out[name] = (await db.select({ n: count() }).from(table))[0].n;
  return out;
}

async function main() {
  if (!sourceUrl) throw new Error("DATABASE_URL is not set in .env.local.");
  if (!targetUrl) throw new Error("Add the new database's connection string to .env.local as NEW_DATABASE_URL_UNPOOLED.");
  if (host(sourceUrl) === host(targetUrl)) throw new Error("TARGET_DATABASE_URL points at the current database.");
  const source = drizzle(neon(sourceUrl), { schema });
  const target = drizzle(neon(targetUrl), { schema });

  const before = await counts(source);
  console.log(`from ${region(sourceUrl)} to ${region(targetUrl)}`);
  console.log("rows to copy:", before);
  if (dryRun) return;

  await migrate(target, { migrationsFolder: "./drizzle" });
  const existing = await counts(target);
  if (Object.values(existing).some((n) => n > 0)) throw new Error(`The target already has data (${JSON.stringify(existing)}). Use an empty database.`);

  for (const [name, table, pk] of TABLES) {
    let copied = 0;
    for (let offset = 0; ; offset += 500) {
      const rows = await source.select().from(table).orderBy(asc(pk(table as never) as never)).limit(500).offset(offset);
      if (!rows.length) break;
      await target.insert(table).values(rows as never);
      copied += rows.length;
    }
    console.log(`  ${name}: ${copied}`);
  }

  const after = await counts(target);
  const mismatched = Object.keys(before).filter((k) => before[k] !== after[k]);
  if (mismatched.length) throw new Error(`Row counts differ for ${mismatched.join(", ")}: ${JSON.stringify(after)}`);
  console.log("All rows copied and counts match. Now point DATABASE_URL (and the other database variables) at the new database.");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
