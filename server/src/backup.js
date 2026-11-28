// Automatic backups: every collection saved as Extended JSON into backups/<date-time>/
// Restore with: node scripts/restore.js <backup-folder-name>
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const BACKUP_DIR = path.resolve(__dirname, '../backups');

const KEEP = () => Math.max(1, parseInt(process.env.BACKUP_KEEP || '14', 10));
const EVERY_HOURS = () => Math.max(1, parseInt(process.env.BACKUP_EVERY_HOURS || '24', 10));

function stamp() {
  return new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16); // 2026-11-28-05-44
}

export async function runBackup() {
  const { EJSON } = mongoose.mongo.BSON;
  const name = stamp();
  const dir = path.join(BACKUP_DIR, name);
  await fs.mkdir(dir, { recursive: true });
  const cols = await mongoose.connection.db.listCollections().toArray();
  for (const c of cols) {
    const docs = await mongoose.connection.db.collection(c.name).find().toArray();
    await fs.writeFile(path.join(dir, `${c.name}.json`), EJSON.stringify(docs, { relaxed: false }));
  }
  await fs.writeFile(path.join(dir, '_done'), new Date().toISOString());
  await prune();
  console.log(`Backup saved: backups/${name}`);
  return name;
}

async function prune() {
  const all = await listBackups();
  for (const b of all.slice(KEEP())) await fs.rm(path.join(BACKUP_DIR, b.name), { recursive: true, force: true });
}

export async function listBackups() {
  let names = [];
  try {
    names = await fs.readdir(BACKUP_DIR);
  } catch {
    return [];
  }
  const out = [];
  for (const n of names) {
    try {
      const done = await fs.readFile(path.join(BACKUP_DIR, n, '_done'), 'utf8');
      out.push({ name: n, at: done });
    } catch {
      /* unfinished or not a backup */
    }
  }
  return out.sort((a, b) => (a.at < b.at ? 1 : -1));
}

// Runs a backup at start if the last one is older than BACKUP_EVERY_HOURS, then on that schedule
export function scheduleBackups(onFail) {
  if (process.env.BACKUP_EVERY_HOURS === '0') return;
  const tick = async () => {
    try {
      const last = (await listBackups())[0];
      if (!last || Date.now() - new Date(last.at).getTime() >= EVERY_HOURS() * 3600000 - 60000) await runBackup();
    } catch (e) {
      console.error('Backup failed:', e.message);
      onFail?.(e);
    }
  };
  tick();
  setInterval(tick, 3600000).unref(); // check every hour
}
