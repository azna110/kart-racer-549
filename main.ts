// Lantern Drift Grand Prix — hand-in program (Node 22, standard library
// only). Copies this repository's game/ and screenshots/ into /output
// (MAKEFUN_OUTPUT_DIR outside the grader) and writes dossier.json with
// the kit's vendored buildDossier, byte for byte as the gate rebuilds it.
// The output mount itself is never removed — only its children are
// cleared — and cleanup trouble never fails the run.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
try {
  for (const child of readdirSync(out)) {
    try { rmSync(join(out, child), { recursive: true, force: true }); } catch { /* keep going */ }
  }
} catch { /* an unreadable mount still gets the copy attempt below */ }

cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
console.log('Lantern Drift Grand Prix handed in: game/, screenshots/, dossier.json');
