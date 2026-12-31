import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import * as schema from "./schema";

export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export class NoStoreError extends Error {}

let opened: Database | null = null;

export const isNeon = (url: string) => new URL(url).hostname.endsWith(".neon.tech");
export const hasStore = () => Boolean(process.env.DATABASE_URL);

export function db(): Database {
  if (opened) return opened;
  const url = process.env.DATABASE_URL;
  if (!url) throw new NoStoreError("DATABASE_URL is not set");
  opened = isNeon(url)
    ? drizzleNeon({ client: neon(url), schema })
    : drizzlePg({ client: new Pool({ connectionString: url, max: 5 }), schema });
  return opened;
}
