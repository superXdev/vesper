import "./env.js";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";

export * from "./schema.js";
export { schema };

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env at the repo root.");

export const sql = postgres(url, { max: Number(process.env.DATABASE_POOL_SIZE ?? 10) });
export const db = drizzle(sql, { schema, casing: "snake_case" });
export type Db = typeof db;

export const DEFAULT_WORKSPACE_NAME = "My workspace";

/** Single-workspace MVP: create the default workspace and project on first use. */
export async function defaultWorkspace(): Promise<{ workspaceId: string; projectId: string }> {
  const ws = (await db.select().from(schema.workspaces).limit(1))[0]
    ?? (await db.insert(schema.workspaces).values({ name: DEFAULT_WORKSPACE_NAME }).returning())[0]!;
  const pj = (await db.query.projects.findFirst({ where: (p, { eq }) => eq(p.workspaceId, ws.id) }))
    ?? (await db.insert(schema.projects).values({ workspaceId: ws.id, name: "Default" }).returning())[0]!;
  return { workspaceId: ws.id, projectId: pj.id };
}

export async function closeDb(): Promise<void> {
  await sql.end({ timeout: 5 });
}
