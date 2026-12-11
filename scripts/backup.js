// Makes a consistent copy of the database while MNH keeps running:
//   npm run backup                       → data/backups/mnh-2026-12-11T05-00-00.db
//   docker compose exec mnh node scripts/backup.js
// Keeps the newest 14 backups (BACKUP_KEEP to change).
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { loadEnvFile, readConfig } from '../src/config.js';

loadEnvFile();
const { dataDir } = readConfig();
const src = path.join(dataDir, 'mnh.db');
if (!fs.existsSync(src)) { console.error(`No database at ${src}.`); process.exit(1); }
const dir = path.join(dataDir, 'backups');
fs.mkdirSync(dir, { recursive: true });
const out = path.join(dir, `mnh-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.db`);
const db = new DatabaseSync(src);
db.exec('PRAGMA busy_timeout = 10000');
db.prepare('VACUUM INTO ?').run(out);
db.close();
const keep = Number(process.env.BACKUP_KEEP) || 14;
const old = fs.readdirSync(dir).filter((f) => /^mnh-.*\.db$/.test(f)).sort().reverse().slice(keep);
for (const f of old) fs.rmSync(path.join(dir, f));
console.log(`Backed up to ${out} (${(fs.statSync(out).size / 1024).toFixed(0)} KB).${old.length ? ` Removed ${old.length} old backup(s).` : ''}`);
