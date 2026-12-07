// main.ts — Lantern Derby's hand-in program.
//
// Run by the grader in a fresh container (Node 22, standard library
// only, no network): it copies the playable game and its screenshots
// from this repository into the output directory, then writes the
// dossier the judge reads, built by the kit's own library so the bytes
// match the gate's rebuild exactly. Outside the grader the output
// directory comes from MAKEFUN_OUTPUT_DIR and defaults to /output.

import { cpSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The dossier caps the competition sets: source text is capped at
// 160 KiB and an entry hands in at most 4 screenshots of 256 KiB.
const DOSSIER_CAPS = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
};

function handIn() {
  for (const part of ['game', 'screenshots']) {
    const from = join(repoRoot, part);
    const to = join(outputDir, part);
    if (!existsSync(from)) throw new Error(`main.ts: the repository has no ${part}/ directory`);
    rmSync(to, { recursive: true, force: true });
    cpSync(from, to, { recursive: true });
  }
  const dossier = buildDossier(outputDir, DOSSIER_CAPS);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
}

handIn();
