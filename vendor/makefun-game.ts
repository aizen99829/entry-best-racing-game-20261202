// vendor/makefun-game.ts — konfigurasi bersama dan fungsi validasi/pemeriksaan
// untuk entri "Turbo Circuit" (bounty best-racing-game-20261202-2000).
//
// Modul ini dipakai oleh main.ts (smoke check + serve). Hanya memakai API
// bawaan Node. Semua sintaks di sini erasable TypeScript (tanpa enum atau
// parameter property) supaya bisa dijalankan langsung oleh Node 22+.

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// ---------------------------------------------------------------------------
// Konfigurasi game bersama
// ---------------------------------------------------------------------------

export const GAME_CONFIG = {
  title: "Turbo Circuit",
  bountySlug: "best-racing-game-20261202-2000",
  entryRepo: "entry-best-racing-game-20261202",
  canvasWidth: 960,
  canvasHeight: 640,
  trackWidth: 110,
  startLives: 3,
  aiOpponents: 5,
  minScreenshots: 3,
} as const;

export const REQUIRED_FILES: string[] = [
  "main.ts",
  "vendor/makefun-game.ts",
  "game/index.html",
  "game/style.css",
  "game/game.js",
  "README.md",
  "prompt.txt",
];

export const README_BADGE_MARKERS: string[] = [
  "make.fun/badge/best-racing-game-20261202-2000.svg",
  "best-racing-game-20261202-2000/aizen99829/entry-best-racing-game-20261202/rank.svg",
  "best-racing-game-20261202-2000/aizen99829/entry-best-racing-game-20261202/reward.svg",
];

// ---------------------------------------------------------------------------
// Hasil pemeriksaan
// ---------------------------------------------------------------------------

export interface CheckResult {
  name: string;
  ok: boolean;
  detail: string;
}

function pass(name: string, detail: string): CheckResult {
  return { name, ok: true, detail };
}

function fail(name: string, detail: string): CheckResult {
  return { name, ok: false, detail };
}

function readTextIfExists(path: string): string | null {
  try {
    if (!existsSync(path) || !statSync(path).isFile()) return null;
    return readFileSync(path, "utf-8");
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Pemeriksaan file
// ---------------------------------------------------------------------------

export function checkRequiredFiles(root: string): CheckResult[] {
  return REQUIRED_FILES.map((rel) => {
    const full = join(root, rel);
    if (!existsSync(full)) return fail(`file ada: ${rel}`, "tidak ditemukan");
    const size = statSync(full).size;
    if (size === 0) return fail(`file ada: ${rel}`, "file kosong (0 byte)");
    return pass(`file ada: ${rel}`, `${size} byte`);
  });
}

export function checkHtmlCanvas(path: string): CheckResult {
  const text = readTextIfExists(path);
  if (text === null) return fail("game/index.html", "tidak ditemukan");
  if (!text.includes("<canvas")) return fail("game/index.html", "tidak ada elemen <canvas>");
  if (!text.includes('id="game"')) return fail("game/index.html", "canvas tanpa id=\"game\"");
  if (!text.includes("game.js")) return fail("game/index.html", "tidak memuat game.js");
  if (!text.includes("style.css")) return fail("game/index.html", "tidak memuat style.css");
  return pass("game/index.html", "canvas + skrip + stylesheet terhubung");
}

export function checkGameScript(path: string): CheckResult {
  const text = readTextIfExists(path);
  if (text === null) return fail("game/game.js", "tidak ditemukan");
  if (text.length < 2000) return fail("game/game.js", `terlalu pendek (${text.length} karakter)`);
  if (!text.includes("requestAnimationFrame")) {
    return fail("game/game.js", "tidak ada game loop (requestAnimationFrame)");
  }
  if (!text.includes("addEventListener")) {
    return fail("game/game.js", "tidak ada input listener (keyboard/mouse)");
  }
  return pass("game/game.js", `${text.length} karakter, loop + input ada`);
}

// ---------------------------------------------------------------------------
// Pemeriksaan screenshot (PNG asli, bukan mockup)
// ---------------------------------------------------------------------------

const PNG_SIGNATURE: number[] = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export function checkPngFiles(dir: string, minimum: number): CheckResult[] {
  let names: string[] = [];
  try {
    names = readdirSync(dir).filter((n) => n.toLowerCase().endsWith(".png")).sort();
  } catch {
    return [fail("screenshots/", "folder screenshots/ tidak ditemukan")];
  }
  if (names.length < minimum) {
    return [fail("screenshots/", `hanya ${names.length} PNG, butuh >= ${minimum}`)];
  }
  const bad: string[] = [];
  const good: string[] = [];
  for (const name of names) {
    try {
      const buf = readFileSync(join(dir, name));
      const isPng = PNG_SIGNATURE.every((b, i) => buf[i] === b);
      if (!isPng || buf.length < 5000) bad.push(`${name} (bukan PNG valid / terlalu kecil)`);
      else good.push(`${name} (${Math.round(buf.length / 1024)} KB)`);
    } catch {
      bad.push(`${name} (tidak bisa dibaca)`);
    }
  }
  if (bad.length > 0) return [fail("screenshots/", `bermasalah: ${bad.join("; ")}`)];
  return [pass("screenshots/", `${good.length} PNG asli: ${good.join(", ")}`)];
}

// ---------------------------------------------------------------------------
// Pemeriksaan badge README
// ---------------------------------------------------------------------------

export function checkReadmeBadges(path: string): CheckResult {
  const text = readTextIfExists(path);
  if (text === null) return fail("README.md badge", "README.md tidak ditemukan");
  const missing = README_BADGE_MARKERS.filter((marker) => !text.includes(marker));
  if (missing.length > 0) {
    return fail("README.md badge", `${missing.length} badge make.fun hilang`);
  }
  return pass("README.md badge", "3 badge make.fun ada (bounty, rank, reward)");
}

// ---------------------------------------------------------------------------
// Ringkasan
// ---------------------------------------------------------------------------

export interface CheckSummary {
  text: string;
  allOk: boolean;
}

export function formatCheckSummary(results: CheckResult[]): CheckSummary {
  const lines = results.map((r) => `${r.ok ? "PASS" : "FAIL"}  ${r.name} — ${r.detail}`);
  const passed = results.filter((r) => r.ok).length;
  const text = [...lines, `Hasil: ${passed}/${results.length} pemeriksaan lolos`].join("\n");
  return { text, allOk: passed === results.length };
}
