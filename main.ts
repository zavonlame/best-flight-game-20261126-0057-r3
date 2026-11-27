// Canyon Courier, round 3 — the hand-in.
//
// A plain Node 22 program, standard library only. It gathers the game and
// the four screenshots that sit beside this file, puts them into the output
// directory the grader provides, and writes the dossier the judge reads
// with the vendored make.fun helper.
//
// The grader runs it twice and wants the same bytes both times, so this
// program reads nothing from the clock, the network or the machine it runs
// on: it walks files in a fixed order, copies them, and writes one dossier.
//
// The screenshots in screenshots/ are renders this entry's maker took of
// the game running in a desktop browser. This program never renders
// anything: the grader's container has no browser, so a program that tried
// to take its own screenshots there would fail. It only copies what is
// already here, which is why the two runs always agree byte for byte.
//
// Try it at home:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// The scorer's caps, copied from the kit's RULES.txt (the gate section):
// the entry is refused when any of these is over, so a bad hand-in stops
// here with a plain message instead of failing far away on the server.
const CAPS = {
  dossier: 163840,
  shotCount: 4,
  shotBytes: 262144,
  gameFiles: 993,
  gameBytes: 50331648,
  pathBytes: 1000,
  indexBytes: 1048576,
};

function fail(message) {
  throw new Error(`canyon-courier r3 — ${message}`);
}

// Walk a directory depth-first in readdir order and return every file
// under it, relative to it. Directories are never listed, only files.
function everyFile(dir, prefix = '') {
  const found = [];
  for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) found.push(...everyFile(dir, rel));
    else if (entry.isFile()) found.push(rel);
  }
  return found;
}

function checkGame(root) {
  const gameDir = join(root, 'game');
  const index = join(gameDir, 'index.html');
  if (!existsSync(index)) fail('game/index.html is missing');
  if (statSync(index).size > CAPS.indexBytes) fail('game/index.html is over 1 MiB');

  const files = everyFile(gameDir);
  if (files.length > CAPS.gameFiles) fail(`game/ holds ${files.length} files, the cap is ${CAPS.gameFiles}`);
  let bytes = 0;
  for (const rel of files) {
    if (Buffer.byteLength(rel, 'utf8') > CAPS.pathBytes) fail(`game path too long: ${rel}`);
    bytes += statSync(join(gameDir, rel)).size;
  }
  if (bytes > CAPS.gameBytes) fail(`game/ is ${bytes} bytes, the cap is ${CAPS.gameBytes}`);
  return { count: files.length, bytes };
}

function checkShots(root) {
  const shotsDir = join(root, 'screenshots');
  if (!existsSync(shotsDir)) fail('screenshots/ is missing');
  const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
  if (shots.length !== CAPS.shotCount) {
    fail(`screenshots/ holds ${shots.length} images, this round ships ${CAPS.shotCount}`);
  }
  for (const name of shots) {
    const size = statSync(join(shotsDir, name)).size;
    if (size > CAPS.shotBytes) fail(`screenshot ${name} is ${size} bytes, the cap is 256 KiB`);
  }
  return shots;
}

function handIn(root, outDir) {
  const game = checkGame(root);
  const shots = checkShots(root);

  mkdirSync(outDir, { recursive: true });
  cpSync(join(root, 'game'), join(outDir, 'game'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  cpSync(join(root, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

  const dossier = buildDossier(outDir, {
    text_max_bytes: CAPS.dossier,
    screenshots: { max: CAPS.shotCount, max_bytes: CAPS.shotBytes },
    game_max_files: CAPS.gameFiles,
    game_max_bytes: CAPS.gameBytes,
    game_path_max_bytes: CAPS.pathBytes,
  });
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  return { game, shots, dossierBytes: Buffer.byteLength(dossier, 'utf8') };
}

const here = resolve(fileURLToPath(new URL('.', import.meta.url)));
const target = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const result = handIn(here, target);
console.log(
  `canyon-courier r3: handed in ${result.game.count} game files ` +
    `(${result.game.bytes} bytes), ${result.shots.length} screenshots, ` +
    `dossier.json ${result.dossierBytes} bytes.`,
);
