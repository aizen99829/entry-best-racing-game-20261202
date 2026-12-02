// main.ts — entrypoint untuk "Turbo Circuit", game balapan arcade top-down
// yang dibangun untuk bounty make.fun "best-racing-game-20261202-2000".
//
// Cara pakai:
//   node main.ts                  Smoke check cepat (keluar 0 bila semua beres)
//   node main.ts --serve           Menyajikan game lewat HTTP lokal
//   node main.ts --serve --port 8123
//
// Hanya memakai API bawaan Node — tanpa API Deno, tanpa dependensi luar,
// tanpa akses jaringan. Semua yang disentuh entrypoint ini ada di dalam
// repository, jadi grading tetap sepenuhnya in-repo.

import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  GAME_CONFIG,
  checkGameScript,
  checkHtmlCanvas,
  checkPngFiles,
  checkReadmeBadges,
  checkRequiredFiles,
  formatCheckSummary,
} from "./vendor/makefun-game.ts";
import type { CheckResult } from "./vendor/makefun-game.ts";

// ---------------------------------------------------------------------------
// Path dan argumen CLI
// ---------------------------------------------------------------------------

const ROOT_DIR: string = resolve(fileURLToPath(new URL(".", import.meta.url)));
const GAME_DIR: string = join(ROOT_DIR, "game");
const SCREENSHOTS_DIR: string = join(ROOT_DIR, "screenshots");
const README_PATH: string = join(ROOT_DIR, "README.md");
const DEFAULT_PORT = 8080;

interface CliOptions {
  serve: boolean;
  port: number;
  help: boolean;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { serve: false, port: DEFAULT_PORT, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--serve") {
      options.serve = true;
    } else if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--port" && i + 1 < argv.length) {
      const parsed = Number(argv[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) {
        options.port = parsed;
      }
      i++;
    }
  }
  return options;
}

// ---------------------------------------------------------------------------
// Smoke check (mode default, tanpa argumen)
// ---------------------------------------------------------------------------
// Memeriksa bahwa semua file game ada dan terbentuk dengan baik, lalu
// mencetak ringkasan. Sengaja cepat dan tanpa server: grader cukup
// menjalankan `node main.ts` dan melihat exit code 0 dalam < 10 detik.

function runSmokeCheck(): boolean {
  console.log(`Turbo Circuit — smoke check (${GAME_CONFIG.title})`);
  console.log(`Bounty: ${GAME_CONFIG.bountySlug} | repo root: ${ROOT_DIR}`);
  console.log("");

  const results: CheckResult[] = [];
  results.push(...checkRequiredFiles(ROOT_DIR));
  results.push(checkHtmlCanvas(join(GAME_DIR, "index.html")));
  results.push(checkGameScript(join(GAME_DIR, "game.js")));
  results.push(...checkPngFiles(SCREENSHOTS_DIR, 3));
  results.push(checkReadmeBadges(README_PATH));

  const summary = formatCheckSummary(results);
  console.log(summary.text);
  console.log("");
  if (summary.allOk) {
    console.log("SMOKE CHECK OK — semua file game ada dan terbentuk dengan baik.");
    console.log("Jalankan `node main.ts --serve` untuk memainkan game di browser.");
  } else {
    console.log("SMOKE CHECK GAGAL — lihat baris FAIL di atas.");
  }
  return summary.allOk;
}

// ---------------------------------------------------------------------------
// Mode serve: server HTTP lokal untuk folder game/
// ---------------------------------------------------------------------------
// Hanya menyajikan file di dalam game/. Path di luar folder ditolak supaya
// tidak ada directory traversal. Port default 8080, bisa diubah --port.

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function startServer(port: number): void {
  const server = createServer((req, res) => {
    try {
      const rawPath = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname);
      const requestPath = rawPath === "/" ? "/index.html" : rawPath;
      const filePath = resolve(join(GAME_DIR, `.${requestPath}`));
      if (!filePath.startsWith(GAME_DIR)) {
        res.writeHead(403, { "content-type": "text/plain; charset=utf-8" });
        res.end("Forbidden\n");
        return;
      }
      if (!existsSync(filePath) || !statSync(filePath).isFile()) {
        res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
        res.end("Not found\n");
        return;
      }
      const body = readFileSync(filePath);
      const type = MIME_TYPES[extname(filePath).toLowerCase()] ?? "application/octet-stream";
      res.writeHead(200, { "content-type": type, "content-length": body.length });
      res.end(body);
    } catch {
      res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
      res.end("Internal error\n");
    }
  });

  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.error(`Port ${port} sudah dipakai. Coba port lain: node main.ts --serve --port 8123`);
    } else {
      console.error(`Server gagal dijalankan: ${err.message}`);
    }
    process.exitCode = 1;
  });

  server.listen(port, () => {
    console.log(`Turbo Circuit berjalan di http://localhost:${port}/`);
    console.log("Buka di browser desktop, tekan Enter atau klik untuk mulai balapan.");
    console.log("Tekan Ctrl+C untuk berhenti.");
  });
}

// ---------------------------------------------------------------------------
// Entrypoint
// ---------------------------------------------------------------------------

function printHelp(): void {
  console.log(`Turbo Circuit — ${GAME_CONFIG.title}`);
  console.log("");
  console.log("Penggunaan:");
  console.log("  node main.ts                  Smoke check (default, cepat)");
  console.log("  node main.ts --serve           Sajikan game lewat HTTP lokal");
  console.log("  node main.ts --serve --port N  Pilih port (default 8080)");
  console.log("  node main.ts --help            Tampilkan bantuan ini");
  console.log("");
  console.log("Kontrol di dalam game:");
  console.log("  Panah / WASD = gas, rem, belok | Spasi = boost | P = jeda");
  console.log("  Mouse: tahan klik = gas, arahkan kursor untuk belok");
  console.log("  Enter / klik = mulai atau mulai ulang");
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    process.exitCode = 0;
    return;
  }
  if (options.serve) {
    startServer(options.port);
    return;
  }
  process.exitCode = runSmokeCheck() ? 0 : 1;
}

main();
