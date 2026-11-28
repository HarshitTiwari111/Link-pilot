// Creates server/.env from .env.example and fills every empty secret with a random value.
// Safe to run many times: existing values are never changed.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envPath = path.join(dir, '.env');
const examplePath = path.join(dir, '.env.example');

const SECRETS = ['JWT_ACCESS_SECRET', 'ENCRYPTION_KEY'];
const PLACEHOLDER = /^(|change-this.*|CHANGE.*)$/i;

let text = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : fs.readFileSync(examplePath, 'utf8');
const example = fs.readFileSync(examplePath, 'utf8');

// Add keys that exist in .env.example but are missing in .env (after updates)
for (const line of example.split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=/);
  if (m && !new RegExp(`^${m[1]}=`, 'm').test(text)) text += `\n${line}`;
}

for (const key of SECRETS) {
  const re = new RegExp(`^${key}=(.*)$`, 'm');
  const m = text.match(re);
  if (!m || PLACEHOLDER.test(m[1].trim())) {
    const val = crypto.randomBytes(32).toString('hex');
    text = m ? text.replace(re, `${key}=${val}`) : `${text}\n${key}=${val}`;
    console.log(`${key} created`);
  }
}

fs.writeFileSync(envPath, text.replace(/\n{3,}/g, '\n\n'));
