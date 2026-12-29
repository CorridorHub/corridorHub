import type { Db } from "./ledger.ts";

/**
 * Embedded Postgres (WASM) for tests and local development. Pass a directory
 * to persist across runs, or nothing for an in-memory database.
 *
 * PGlite is imported here rather than at module load, so a deployment that
 * sets `DATABASE_URL` and calls `openPostgresDb` never pays for the embedded
 * engine. It carries its own WASM build of Postgres, which costs more memory
 * than a small instance has to spare.
 */
export async function openLocalDb(dataDir?: string): Promise<Db & { close(): Promise<void> }> {
  const { PGlite } = await import("@electric-sql/pglite");
  const pg = new PGlite(dataDir);
  await pg.waitReady;
  return {
    query: (text, params) => pg.query(text, params),
    exec: (sql) => pg.exec(sql),
    transaction: (fn) => pg.transaction((tx) => fn({ query: (text, params) => tx.query(text, params) })),
    close: () => pg.close(),
  } as Db & { close(): Promise<void> };
}
