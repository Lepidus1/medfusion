/**
 * Setup script — creates the default admin user on first run.
 * Run once: npx tsx src/setup.ts
 */
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { config } from './config';
import { userExists, createUser } from './db';

async function main() {
  if (userExists()) {
    console.log('[setup] Admin user already exists. Skipping.');
    return;
  }

  const hash = await bcrypt.hash(config.adminPassword, 12);
  createUser(uuidv4(), config.adminUsername, hash);
  console.log(`[setup] Created admin user: ${config.adminUsername}`);
}

main().catch((err) => {
  console.error('[setup] Error:', err);
  process.exit(1);
});
