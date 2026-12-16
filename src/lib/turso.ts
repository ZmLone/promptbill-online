import { createClient } from '@libsql/client/web';
import type { InArgs } from '@libsql/client/web';

let client: ReturnType<typeof createClient> | null = null;
let url: string | null = null;
let authToken: string | null = null;

type TursoQueryResult = {
  rows: unknown[];
  rowsAffected?: number;
};

function getTursoClient() {
  if (!client) {
    const u = process.env.TURSO_DATABASE_URL;
    const at = process.env.TURSO_AUTH_TOKEN;
    if (!u || !at) {
      console.warn('Turso database not configured - returning null client');
      return null;
    }
    url = u;
    authToken = at;
    client = createClient({ url, authToken });
  }
  return client;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function tursoQuery(sql: string, params: InArgs = []): Promise<TursoQueryResult> {
  const client = getTursoClient();
  if (!client) { console.warn('Turso client not initialized - returning empty result'); return { rows: [] }; }
  const res = await client.execute({ sql, args: params });
  return res;
}

export { getTursoClient, tursoQuery };