import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: ".env.local", quiet: true });

export default defineConfig({
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  // migrations use the direct (unpooled) connection
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL! },
  // only manage our own tables: Neon Auth keeps its tables in the neon_auth schema
  schemaFilter: ["public"],
  strict: true,
});
