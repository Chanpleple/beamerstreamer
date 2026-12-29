import { promises as fs } from 'fs';
import path from 'path';

/**
 * Tiny JSON-file persistence under <repo>/data.
 *
 * Used as the zero-config backend for accounts and anonymous user state when
 * no DATABASE_URL is configured. Good enough for single-instance self-host;
 * Postgres (docker compose) is the scale-up path.
 */

const DATA_DIR = path.join(process.cwd(), 'data');

export async function readJsonFile<T>(name: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(path.join(DATA_DIR, name), 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function writeJsonFile(name: string, value: unknown): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = path.join(DATA_DIR, `${name}.tmp`);
  await fs.writeFile(tmp, JSON.stringify(value, null, 2), 'utf8');
  await fs.rename(tmp, path.join(DATA_DIR, name));
}