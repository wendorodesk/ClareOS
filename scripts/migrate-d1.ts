import fs from 'node:fs';
import path from 'node:path';
import { LocalD1Database } from '../src/runtime/d1-sqlite';
import { sha256Hex } from '../src/worker/crypto';
import { REQUIRED_MIGRATIONS } from '../src/worker/d1-bootstrap';

function main() {
  const args = new Set(process.argv.slice(2));
  const migrationsDir = path.resolve(process.cwd(), 'migrations');

  if (!fs.existsSync(migrationsDir)) {
    console.error(`Migrations directory not found: ${migrationsDir}`);
    process.exit(1);
  }

  const diskFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const requiredList = [...REQUIRED_MIGRATIONS];
  const missingOnDisk = requiredList.filter((m) => !diskFiles.includes(m));
  const extraOnDisk = diskFiles.filter((m) => !requiredList.includes(m as (typeof REQUIRED_MIGRATIONS)[number]));

  if (missingOnDisk.length > 0 || extraOnDisk.length > 0) {
    console.error('Migration manifest mismatch between migrations/ and src/worker/d1-bootstrap.ts');
    if (missingOnDisk.length > 0) console.error('Missing SQL files:', missingOnDisk.join(', '));
    if (extraOnDisk.length > 0) console.error('Unregistered SQL files:', extraOnDisk.join(', '));
    process.exit(1);
  }

  const manifest = diskFiles.map((file) => {
    const content = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    return { file, sha256: sha256Hex(content), bytes: Buffer.byteLength(content, 'utf8') };
  });

  if (args.has('--apply-local')) {
    const dbArg = process.argv.find((a) => a.startsWith('--db='));
    const dbPath = dbArg ? dbArg.slice(5) : path.resolve(process.cwd(), '.data/worker-manager.db');
    const db = new LocalD1Database(dbPath);
    db.applyMigrations(migrationsDir);
    console.log(`Applied ${manifest.length} migrations cleanly to ${dbPath}`);
  } else {
    console.log(`Verified ${manifest.length} D1 migrations match REQUIRED_MIGRATIONS:`);
    for (const item of manifest) {
      console.log(`  - ${item.file} (${item.bytes} B, sha256:${item.sha256.slice(0, 12)})`);
    }
  }
}

main();
