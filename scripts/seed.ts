/**
 * Seeds per-source admin state (enabled + priority) into Postgres.
 * Only needed when DATABASE_URL is set; the app falls back to
 * in-memory defaults otherwise. Run: npm run db:seed
 */
import { hasDb, getDb } from '../src/lib/db';
import { sources } from '../src/lib/db/schema';

const DEFAULTS: { name: string; priority: number }[] = [
  { name: 'vidsrc', priority: 40 },
  { name: 'vidlink', priority: 45 },
  { name: 'vidfast', priority: 45 },
  { name: 'embedsu', priority: 50 },
  { name: 'multiembed', priority: 55 },
  { name: '2embed', priority: 60 },
  { name: 'superembed', priority: 65 },
  { name: 'torrentio', priority: 30 },
  { name: 'yts', priority: 35 },
  { name: 'x1337x', priority: 55 },
  { name: 'eztv', priority: 60 },
  { name: 'animekai', priority: 30 },
  { name: 'gogoanime', priority: 40 },
  { name: 'aniwatch', priority: 50 },
];

async function main() {
  if (!hasDb()) {
    console.log('No DATABASE_URL configured — nothing to seed (in-memory mode is active).');
    return;
  }
  const db = getDb();
  for (const d of DEFAULTS) {
    await db
      .insert(sources)
      .values({ name: d.name, priority: d.priority, enabled: true })
      .onConflictDoUpdate({ target: sources.name, set: { priority: d.priority, updatedAt: new Date() } });
  }
  console.log(`Seeded ${DEFAULTS.length} source rows.`);
  process.exit(0);
}

main().catch((e) => {
  console.error('Seed failed:', e instanceof Error ? e.message : e);
  process.exit(1);
});