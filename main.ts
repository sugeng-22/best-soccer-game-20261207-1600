// Harbor Cup Soccer — the entrypoint that hands the game to make.fun.
//
// The fixture this file ships: Sunset Strikers (home, amber) against Harbor
// Rovers (away, teal), five a side on the harbour-side pitch, three minutes
// on the clock — two halves of ninety seconds, the clock counting up to 03:00.
// The playable game lives in game/ beside this file; its renders live in
// screenshots/, four frames of the match from kick-off to full time.
//
// This file does three jobs and nothing else:
//   1. it checks the entry is complete before anything is copied,
//   2. it copies game/ and screenshots/ into the output directory,
//   3. it asks make.fun's own library to write the dossier describing them.
// With MAKEFUN_OUTPUT_DIR unset it writes to /output, the directory the
// platform mounts. Run it from entry/ like this:
//   MAKEFUN_OUTPUT_DIR=/tmp/soccer-out node main.ts

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

// ---------------------------------------------------------------- the match

// The fixture, in one place, so the log line at the end names the game it shipped.
const MATCH = {
  title: 'Harbor Cup Soccer',
  home: 'Sunset Strikers',
  away: 'Harbor Rovers',
  playersPerSide: 5,
  matchSeconds: 180,
  halfSeconds: 90,
};

// ---------------------------------------------------------------- the limits

// Where the bundle goes when the caller does not say otherwise.
const FALLBACK_OUTPUT_DIR = '/output';
// The dossier's file name inside the output directory.
const DOSSIER_FILENAME = 'dossier.json';
// A match needs at least a kick-off, a passage of play and a full-time frame,
// and the dossier holds no more than four.
const MIN_SHOTS = 3;
const MAX_SHOTS = 4;
// The most bytes one screenshot may be — the same cap the dossier enforces.
const MAX_SHOT_BYTES = 262144;
// The caps the bounty hands its own dossier builder: the text budget, the
// screenshot count and size, and the game tree's file count, byte total and
// longest path. They are the gate's numbers, repeated here so this program
// fails exactly where the scorer would.
const DOSSIER_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// The two signatures a screenshot may wear: a JPEG starts FF D8 FF, a PNG
// starts with its eight-byte mark.
const JPEG_MARK = [0xff, 0xd8, 0xff];
const PNG_MARK = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const SHOT_SUFFIXES = ['.jpg', '.jpeg', '.png'];

// ---------------------------------------------------------------- the folders

// The directory this file lives in — game/ and screenshots/ sit beside it.
const entryDir = (): string => dirname(fileURLToPath(import.meta.url));

// The output directory: the caller's choice, or the platform's mount.
const outputDir = (): string => process.env.MAKEFUN_OUTPUT_DIR ?? FALLBACK_OUTPUT_DIR;

// ---------------------------------------------------------------- checks

/** A complaint that stops the run before anything is copied. */
function refuse(message: string): never {
  throw new Error(`Harbor Cup Soccer entry refused: ${message}`);
}

/** Whether `bytes` opens with `mark`. */
const opensWith = (bytes: Uint8Array, mark: readonly number[]): boolean =>
  bytes.length >= mark.length && mark.every((b, i) => bytes[i] === b);

/**
 * The entry's own once-over, before a single file is copied: the game must
 * have its front door, and the screenshots must be three or four real
 * JPEG/PNG frames, none over the byte cap. Anything else is a broken entry,
 * and it is better to say so now than to ship a dossier about one.
 */
function checkEntry(gameDir: string, shotsDir: string): void {
  const frontDoor = join(gameDir, 'index.html');
  if (!existsSync(frontDoor) || !statSync(frontDoor).isFile()) {
    refuse('game/index.html is missing: a game needs its page at the root of game/');
  }
  if (!existsSync(shotsDir) || !statSync(shotsDir).isDirectory()) {
    refuse('screenshots/ is missing: a game needs its match frames beside game/');
  }
  const shots = readdirSync(shotsDir, { withFileTypes: true });
  const frames = shots.filter((entry) => entry.isFile());
  const strays = shots.filter((entry) => !entry.isFile());
  if (strays.length > 0) {
    refuse(`screenshots/ holds ${strays[0]!.name}, which is not an image file`);
  }
  if (frames.length < MIN_SHOTS || frames.length > MAX_SHOTS) {
    refuse(`screenshots/ holds ${frames.length} frames: a match needs ${MIN_SHOTS} to ${MAX_SHOTS}`);
  }
  for (const frame of frames) {
    const name = frame.name.toLowerCase();
    if (!SHOT_SUFFIXES.some((suffix) => name.endsWith(suffix))) {
      refuse(`screenshots/${frame.name} is not a JPEG or PNG frame`);
    }
    const bytes = readFileSync(join(shotsDir, frame.name));
    if (!opensWith(bytes, JPEG_MARK) && !opensWith(bytes, PNG_MARK)) {
      refuse(`screenshots/${frame.name} wears no JPEG or PNG signature`);
    }
    if (bytes.length > MAX_SHOT_BYTES) {
      refuse(`screenshots/${frame.name} is ${bytes.length} bytes, over the ${MAX_SHOT_BYTES} a frame may be`);
    }
  }
}

// ---------------------------------------------------------------- the copy

/** A directory tree copied file by file, directories made as they are met. */
function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const source = join(from, entry.name);
    const target = join(to, entry.name);
    if (entry.isDirectory()) {
      copyTree(source, target);
    } else if (entry.isFile()) {
      copyFileSync(source, target);
    } else {
      refuse(`${source} is neither a file nor a directory, so it cannot be shipped`);
    }
  }
}

// ---------------------------------------------------------------- the dossier

/**
 * The dossier for the copied entry, written beside it. A refusal from the
 * library means the entry breaks the bounty's own rules, so the report goes
 * to stderr in plain words and the run ends with a failure; any other error
 * is not this program's to explain, and it travels on untouched.
 */
function writeDossier(dir: string): void {
  let dossier: Uint8Array;
  try {
    dossier = buildDossier(dir, DOSSIER_CAPS);
  } catch (error) {
    if (error instanceof DossierError) {
      console.error(
        'Harbor Cup Soccer was turned away by the dossier check: ' +
          `${error.message} (limit: ${error.limit ?? 'the entry itself'}). ` +
          'Fix the entry and run this file again.',
      );
      process.exit(1);
    }
    throw error;
  }
  writeFileSync(join(dir, DOSSIER_FILENAME), dossier);
}

// ---------------------------------------------------------------- the run

function main(): void {
  const home = entryDir();
  const out = resolve(outputDir());
  const gameDir = join(home, 'game');
  const shotsDir = join(home, 'screenshots');

  // The output directory is made fresh: a stale game/ or screenshots/ from
  // an earlier run must never leak into this one.
  mkdirSync(out, { recursive: true });
  rmSync(join(out, 'game'), { recursive: true, force: true });
  rmSync(join(out, 'screenshots'), { recursive: true, force: true });

  checkEntry(gameDir, shotsDir);
  copyTree(gameDir, join(out, 'game'));
  copyTree(shotsDir, join(out, 'screenshots'));
  writeDossier(out);

  const minutes = Math.floor(MATCH.matchSeconds / 60);
  const seconds = String(MATCH.matchSeconds % 60).padStart(2, '0');
  console.log(
    `${MATCH.title} ready in ${out}: ${MATCH.home} vs ${MATCH.away}, ` +
      `${MATCH.playersPerSide} a side, ${minutes}:${seconds} — game/, screenshots/ and ${DOSSIER_FILENAME}.`,
  );
}

main();
