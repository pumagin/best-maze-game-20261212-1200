// Hand-in program for "Lantern of the Sunken Vault".
// Copies game/ and screenshots/ beside this file into the output directory
// (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere) and writes
// dossier.json there with the kit's buildDossier, byte for byte as the
// scorer rebuilds it. Runs on Node 22.18+ with no dependencies.

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const here = dirname(fileURLToPath(import.meta.url));

// MAKEFUN_OUTPUT_DIR: absolute as-is, relative resolved from this repo root.
// Unset means the grader's /output.
const requested = process.env.MAKEFUN_OUTPUT_DIR;
const out = requested === undefined
  ? "/output"
  : isAbsolute(requested) ? requested : resolve(here, requested);

mkdirSync(out, { recursive: true });
cpSync(join(here, "game"), join(out, "game"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}

// The gate's caps: 160 KiB of dossier text, at most 4 screenshots of
// 256 KiB, game/ within 993 entries and 48 MiB, paths within 1000 bytes.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, "dossier.json"), dossier);
  console.log(`wrote ${join(out, "dossier.json")} (${dossier.length} bytes)`);
} catch (error) {
  console.error(`main.ts: dossier refused: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
