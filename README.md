[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/aizen99829/entry-best-racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/aizen99829/entry-best-racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Turbo Circuit — Top-Down Racing

Game balapan arcade 2D top-down yang digambar di HTML5 Canvas. Kamu membalap mengelilingi sirkuit tertutup melawan 5 mobil AI, menyalip lawan untuk skor, menyelesaikan putaran demi putaran, dan bertahan selama mungkin — tiap putaran lawan makin cepat dan rintangan makin banyak.

## Fitur

- **Sirkuit tertutup dengan tikungan** — trek dibangun dari spline Catmull-Rom, bukan oval polos.
- **5 lawan AI** yang mengikuti trek, melambat di tikungan, dan makin cepat tiap ronde.
- **Skor, nyawa, putaran, dan ronde** — salip lawan +100, selesaikan putaran +500; nyawa berkurang saat menabrak pembatas atau lawan.
- **Rintangan** — genangan oli (mobil berputar) dan cone mulai ronde 2, posisi acak tiap putaran.
- **Boost (Spasi)** dengan meter energi yang terisi ulang.
- **Efek kecepatan** — asap ban, percikan tabrakan, garis gerak saat ngebut, dan teks skor melayang.
- **Layar game over** dengan skor akhir, jumlah putaran, dan waktu — lalu mulai ulang dengan sekali klik.
- **Tanpa dependensi** — hanya HTML, CSS, dan JavaScript polos di atas Canvas.

## Cara menjalankan

Butuh Node 22+ saja, tanpa instalasi dependensi.

```bash
# Smoke check — memeriksa semua file game, README, dan screenshot (exit 0 bila lolos)
node main.ts

# Mainkan di browser — server HTTP lokal di http://localhost:8080/
node main.ts --serve

# Pilih port lain
node main.ts --serve --port 8123
```

Atau buka langsung `game/index.html` di browser (semua file statis).

## Kontrol

| Input | Aksi |
| --- | --- |
| `↑` / `W` | Gas |
| `↓` / `S` | Rem / mundur |
| `←` `→` / `A` `D` | Belok |
| `Spasi` | Boost (pakai meter energi) |
| `P` | Jeda / lanjut |
| `Enter` / `R` | Mulai / mulai ulang |
| Mouse | Tahan klik = gas, arahkan kursor untuk belok |

## Screenshot

![Layar awal Turbo Circuit](screenshots/shot-menu.png)
![Balapan di tengah sirkuit](screenshots/shot-race.png)
![Balapan putaran akhir](screenshots/shot-race-late.png)
![Layar game over](screenshots/shot-gameover.png)

## Struktur proyek

```text
main.ts                  Entrypoint — smoke check (default) dan --serve
vendor/makefun-game.ts   Konfigurasi bersama + fungsi validasi/pemeriksaan
game/
  index.html             Halaman game (canvas + HUD + overlay)
  style.css              Tampilan HUD dan overlay
  game.js                Logika game: trek, fisika, AI, skor, render
screenshots/            Tangkapan layar asli dari game yang berjalan
prompt.txt               Prompt prosa yang dipakai untuk build ini
```
