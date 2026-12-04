// Copies the built plugin into a vault: npm run deploy -- "/path/to/vault" (or set OBSIDIAN_VAULT).
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const vaultArg = process.argv[2] ?? process.env.OBSIDIAN_VAULT;
if (!vaultArg) {
	console.error('Usage: npm run deploy -- "/path/to/vault"  (or set OBSIDIAN_VAULT)');
	process.exit(1);
}

const vault = resolve(vaultArg);
if (!existsSync(join(vault, '.obsidian'))) {
	console.error(`Not an Obsidian vault (no .obsidian folder): ${vault}`);
	process.exit(1);
}

const files = ['main.js', 'manifest.json', 'styles.css'];
const missing = files.filter((file) => !existsSync(file));
if (missing.length) {
	console.error(`Missing ${missing.join(', ')}. Run "npm run build" first.`);
	process.exit(1);
}

const { id } = JSON.parse(readFileSync('manifest.json', 'utf8'));
const target = join(vault, '.obsidian', 'plugins', id);
mkdirSync(target, { recursive: true });
for (const file of files) copyFileSync(file, join(target, file));
console.log(`Copied ${files.join(', ')} to ${target}`);
