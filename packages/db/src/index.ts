import "./env.js";
import { eq, sql as drizzleSql } from "drizzle-orm";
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

export interface WorkspaceIds {
  workspaceId: string;
  projectId: string;
}

let workspace: Promise<WorkspaceIds> | undefined;

/**
 * Single-workspace MVP: the default workspace and project, created on first use.
 * Cached per process. The advisory lock keeps two processes starting together from creating two workspaces.
 */
export function defaultWorkspace(): Promise<WorkspaceIds> {
  workspace ??= ensureDefaultWorkspace().catch(err => {
    workspace = undefined;
    throw err;
  });
  return workspace;
}

/** Forget the cached workspace (tests that empty the database). */
export function resetWorkspaceCache(): void {
  workspace = undefined;
}

const WORKSPACE_LOCK = 7_268_123;

function ensureDefaultWorkspace(): Promise<WorkspaceIds> {
  return db.transaction(async tx => {
    await tx.execute(drizzleSql`select pg_advisory_xact_lock(${WORKSPACE_LOCK})`);
    const ws = (await tx.select().from(schema.workspaces).orderBy(schema.workspaces.createdAt).limit(1))[0]
      ?? (await tx.insert(schema.workspaces).values({ name: DEFAULT_WORKSPACE_NAME }).returning())[0]!;
    const pj = (await tx.select().from(schema.projects).where(eq(schema.projects.workspaceId, ws.id)).orderBy(schema.projects.createdAt).limit(1))[0]
      ?? (await tx.insert(schema.projects).values({ workspaceId: ws.id, name: "Default" }).returning())[0]!;
    return { workspaceId: ws.id, projectId: pj.id };
  });
}

export async function closeDb(): Promise<void> {
  await sql.end({ timeout: 5 });
}
