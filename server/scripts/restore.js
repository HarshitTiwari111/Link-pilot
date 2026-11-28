// Restore a backup:  node scripts/restore.js 2026-11-28-05-44
// WARNING: replaces all current data with the backup's data.
import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline/promises';
import mongoose from 'mongoose';
import { BACKUP_DIR } from '../src/backup.js';

const name = process.argv[2];
if (!name) {
  const list = await fs.readdir(BACKUP_DIR).catch(() => []);
  console.log('Usage: node scripts/restore.js <backup-name>\nBackups:\n' + list.join('\n'));
  process.exit(1);
}
const dir = path.join(BACKUP_DIR, path.basename(name));
await fs.access(path.join(dir, '_done'));

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ok = await rl.question(`This replaces ALL current LinkPilot data with backup "${name}". Type YES to continue: `);
rl.close();
if (ok !== 'YES') process.exit(0);

await mongoose.connect(process.env.MONGODB_URI);
const { EJSON } = mongoose.mongo.BSON;
for (const file of await fs.readdir(dir)) {
  if (!file.endsWith('.json')) continue;
  const col = file.replace(/\.json$/, '');
  const docs = EJSON.parse(await fs.readFile(path.join(dir, file), 'utf8'), { relaxed: false });
  await mongoose.connection.db.collection(col).deleteMany({});
  if (docs.length) await mongoose.connection.db.collection(col).insertMany(docs);
  console.log(`${col}: ${docs.length}`);
}
await mongoose.disconnect();
console.log('Restore done. Restart LinkPilot.');
