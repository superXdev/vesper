import { db, resetWorkspaceCache, sql } from "@vesper/db";

/** Empty every table between tests. */
export async function resetDb(): Promise<void> {
  await sql`truncate workspaces, companies, research, research_companies, runs, snapshots, source_runs, evidence, unknowns, insights, opportunities, experiments, projects restart identity cascade`;
  resetWorkspaceCache();
}

export { db };
