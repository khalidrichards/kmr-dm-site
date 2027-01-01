// A stand-in for Cloudflare D1, on Node's own SQLite, with the real migrations applied.
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

export function testDatabase() {
  const sqlite = new DatabaseSync(":memory:");
  const dir = new URL("../migrations/", import.meta.url);
  for (const file of readdirSync(dir).sort()) sqlite.exec(readFileSync(new URL(file, dir), "utf8"));

  const statement = (sql: string, values: any[] = []) => {
    const run = () => {
      const prepared = sqlite.prepare(sql);
      const results = prepared.all(...values).map((row) => ({ ...row }));
      const { changes } = sqlite.prepare("SELECT changes() AS changes").get() as { changes: number };
      return { results, meta: { changes } };
    };
    return {
      bind: (...next: any[]) => statement(sql, next),
      all: async () => run(),
      run: async () => run(),
      first: async () => run().results[0] ?? null,
      now: run,
    };
  };
  const db = {
    prepare: (sql: string) => statement(sql),
    async batch(list: ReturnType<typeof statement>[]) {
      sqlite.exec("BEGIN");
      try {
        const results = list.map((item) => item.now());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return db as unknown as D1Database;
}
