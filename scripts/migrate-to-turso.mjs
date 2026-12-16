import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@libsql/client/web';

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;

if (!url || !authToken) {
  console.error('Missing TURSO_DATABASE_URL or TURSO_AUTH_TOKEN');
  process.exit(1);
}

const db = createClient({ url, authToken });

function readJson(relPath, fallback) {
  const full = path.join(process.cwd(), relPath);
  if (!fs.existsSync(full)) return fallback;
  return JSON.parse(fs.readFileSync(full, 'utf8'));
}

async function main() {
  const schema = fs.readFileSync(path.join(process.cwd(), 'db/schema.sql'), 'utf8');
  for (const stmt of schema.split(';').map((s) => s.trim()).filter(Boolean)) {
    await db.execute(stmt);
  }

  const activeModels = readJson('src/data/models.json', []);
  const pendingModels = readJson('src/data/pending-registry.json', []);

  const upsertModel = async (m, status) => {
    const slug = m.slug || m.id;
    if (!slug) return;
    const provider = m.provider || m.lab || 'unknown';
    const providerSlug = m.providerSlug || provider.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    await db.execute({
      sql: `INSERT INTO models (
        slug, name, display_name, provider, provider_slug, tier, status,
        input_price, output_price, context_window, max_output,
        arena_elo, tokens_per_second, open_weight, votes, updated_at, data_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(slug) DO UPDATE SET
        name=excluded.name,
        display_name=excluded.display_name,
        provider=excluded.provider,
        provider_slug=excluded.provider_slug,
        tier=excluded.tier,
        status=excluded.status,
        input_price=excluded.input_price,
        output_price=excluded.output_price,
        context_window=excluded.context_window,
        max_output=excluded.max_output,
        arena_elo=excluded.arena_elo,
        tokens_per_second=excluded.tokens_per_second,
        open_weight=excluded.open_weight,
        updated_at=excluded.updated_at,
        data_json=excluded.data_json`,
      args: [
        slug,
        m.name || slug,
        m.displayName || m.name || slug,
        provider,
        providerSlug,
        m.tier || null,
        status,
        m.inputPrice ?? m.pricing?.input ?? null,
        m.outputPrice ?? m.pricing?.output ?? null,
        m.contextWindow ?? m.context_length ?? null,
        m.maxOutput ?? null,
        m.arenaElo ?? m.elo ?? null,
        m.tokensPerSecond ?? m.tps ?? null,
        m.openWeight ? 1 : 0,
        m.votes ?? 0,
        m.updatedAt || new Date().toISOString(),
        JSON.stringify(m),
      ],
    });
  };

  console.log(`Migrating ${activeModels.length} active models...`);
  for (const m of activeModels) await upsertModel(m, 'active');

  console.log(`Migrating ${pendingModels.length} pending models...`);
  for (const m of pendingModels) await upsertModel(m, 'pending');

  for (const [key, file] of [
    ['leaderboard', 'src/data/leaderboard.json'],
    ['deals', 'src/data/deals.json'],
    ['presets', 'src/data/presets.json'],
    ['featured_compare_pairs', 'src/data/featured-compare-pairs.json'],
    ['official_pricing', 'src/data/official-pricing.json'],
    ['price_changelog', 'src/data/priceChangelog.json'],
  ]) {
    const data = readJson(file, null);
    if (data !== null) {
      await db.execute({
        sql: `INSERT INTO kv_store (key, value_json, updated_at) VALUES (?, ?, ?)
              ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json, updated_at=excluded.updated_at`,
        args: [key, JSON.stringify(data), new Date().toISOString()],
      });
    }
  }

  console.log('Migration to Turso complete.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
