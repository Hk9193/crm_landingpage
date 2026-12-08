import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export function localDatabase() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../drizzle/0000_demo_inquiries.sql', import.meta.url), 'utf8'));
  return {
    prepare(query) {
      const statement = sqlite.prepare(query);
      return {
        bind(...params) {
          return {
            run: () => ({ meta: { changes: statement.run(...params).changes } }),
            first: () => statement.get(...params) || null,
          };
        },
      };
    },
  };
}
