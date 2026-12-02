// Turbo Circuit — game balapan arcade top-down (HTML5 Canvas, tanpa dependensi).
// Sirkuit tertutup dari spline Catmull-Rom; 1 pemain + 5 lawan AI; skor,
// nyawa, putaran, ronde; kontrol keyboard + mouse; layar game over + restart.

(function () {
  "use strict";

  // -------------------------------------------------------------------------
  // Konfigurasi
  // -------------------------------------------------------------------------
  var W = 960, H = 640;
  var TRACK_WIDTH = 110;
  var HALF_TRACK = TRACK_WIDTH / 2;
  var START_LIVES = 3;
  var PLAYER_MAX_SPEED = 330;
  var AI_COUNT = 5;

  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d");

  var hudScore = document.getElementById("hud-score");
  var hudLives = document.getElementById("hud-lives");
  var hudLap = document.getElementById("hud-lap");
  var hudRound = document.getElementById("hud-round");
  var hudSpeed = document.getElementById("hud-speed");
  var hudTime = document.getElementById("hud-time");
  var menuEl = document.getElementById("menu");
  var overEl = document.getElementById("gameover");
  var pausedEl = document.getElementById("paused");
  var toastEl = document.getElementById("toast");

  // -------------------------------------------------------------------------
  // Sirkuit: titik kontrol -> spline Catmull-Rom tertutup -> titik sampel
  // -------------------------------------------------------------------------
  var CONTROL_POINTS = [
    [170, 150], [430, 105], [700, 130], [830, 250],
    [800, 470], [600, 545], [340, 545], [150, 470], [110, 300]
  ];

  function catmullRom(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }

  var track = [];
  (function buildTrack() {
    var n = CONTROL_POINTS.length, steps = 26;
    for (var i = 0; i < n; i++) {
      var p0 = CONTROL_POINTS[(i - 1 + n) % n];
      var p1 = CONTROL_POINTS[i];
      var p2 = CONTROL_POINTS[(i + 1) % n];
      var p3 = CONTROL_POINTS[(i + 2) % n];
      for (var s = 0; s < steps; s++) {
        var t = s / steps;
        track.push({
          x: catmullRom(p0[0], p1[0], p2[0], p3[0], t),
          y: catmullRom(p0[1], p1[1], p2[1], p3[1], t)
        });
      }
    }
  })();
  var TRACK_N = track.length;

  function trackAngleAt(i) {
    var a = track[i], b = track[(i + 1) % TRACK_N];
    return Math.atan2(b.y - a.y, b.x - a.x);
  }

  // Cari indeks titik trek terdekat, mulai dari tebakan terakhir (jendela kecil).
  function nearestTrackIndex(x, y, hint) {
    var best = hint, bestD = Infinity;
    for (var k = -40; k <= 40; k++) {
      var i = (hint + k + TRACK_N * 2) % TRACK_N;
      var dx = track[i].x - x, dy = track[i].y - y;
      var d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  // -------------------------------------------------------------------------
  // State game
  // -------------------------------------------------------------------------
  var state = "menu"; // menu | playing | paused | gameover
  var demoDrive = false; // true hanya bila ?demo=race / ?demo=gameover (screenshot)
  var score = 0, lives = START_LIVES, lap = 1, round = 1;
  var raceTime = 0, bestLapTime = 0, lapStartTime = 0;
  var boostEnergy = 100;
  var cars = [];
  var hazards = [];
  var particles = [];
  var floaters = [];
  var grassDots = [];

  for (var g = 0; g < 260; g++) {
    grassDots.push({
      x: Math.random() * W, y: Math.random() * H,
      r: 2 + Math.random() * 5, shade: Math.random()
    });
  }

  // -------------------------------------------------------------------------
  // Input: keyboard + mouse
  // -------------------------------------------------------------------------
  var keys = {};
  var mouse = { x: W / 2, y: H / 2, down: false };

  var GAME_KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"];

  window.addEventListener("keydown", function (e) {
    keys[e.code] = true;
    if (GAME_KEYS.indexOf(e.code) >= 0) e.preventDefault();
    if (e.code === "Enter" || e.code === "KeyR") {
      if (state === "menu" || state === "gameover") startGame();
    }
    if (e.code === "KeyP") {
      if (state === "playing") pauseGame();
      else if (state === "paused") resumeGame();
    }
  });
  window.addEventListener("keyup", function (e) { keys[e.code] = false; });

  function canvasPos(e) {
    var r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (W / r.width),
      y: (e.clientY - r.top) * (H / r.height)
    };
  }
  canvas.addEventListener("mousemove", function (e) {
    var p = canvasPos(e); mouse.x = p.x; mouse.y = p.y;
  });
  canvas.addEventListener("mousedown", function (e) {
    var p = canvasPos(e); mouse.x = p.x; mouse.y = p.y; mouse.down = true;
  });
  window.addEventListener("mouseup", function () { mouse.down = false; });

  document.getElementById("start-btn").addEventListener("click", startGame);
  document.getElementById("restart-btn").addEventListener("click", startGame);

  // -------------------------------------------------------------------------
  // Mobil
  // -------------------------------------------------------------------------
  var AI_COLORS = [
    { body: "#e63946", name: "Merah" },
    { body: "#4361ee", name: "Biru" },
    { body: "#06d6a0", name: "Hijau" },
    { body: "#ff9f1c", name: "Oranye" },
    { body: "#9b5de5", name: "Ungu" }
  ];

  function makeCar(index, isPlayer, color) {
    var p = track[index];
    return {
      x: p.x, y: p.y,
      angle: trackAngleAt(index),
      speed: 0,
      index: index,
      progress: 0,
      lap: 1,
      isPlayer: isPlayer,
      color: color,
      invuln: 0,
      spin: 0,
      wasAhead: false
    };
  }

  function spawnHazards() {
    hazards = [];
    var count = Math.min(2 + round, 8);
    for (var i = 0; i < count; i++) {
      var idx = Math.floor(TRACK_N * (0.15 + Math.random() * 0.8));
      var p = track[idx];
      var off = (Math.random() - 0.5) * (TRACK_WIDTH - 60);
      var a = trackAngleAt(idx) + Math.PI / 2;
      hazards.push({
        x: p.x + Math.cos(a) * off,
        y: p.y + Math.sin(a) * off,
        kind: Math.random() < 0.5 ? "oil" : "cone",
        hit: false
      });
    }
  }

  function startGame() {
    score = 0; lives = START_LIVES; lap = 1; round = 1;
    raceTime = 0; bestLapTime = 0; lapStartTime = 0;
    boostEnergy = 100;
    particles = []; floaters = [];
    cars = [];
    cars.push(makeCar(0, true, { body: "#ffd23f", name: "Kamu" }));
    var offsets = [34, 68, 102, -34, -68];
    for (var i = 0; i < AI_COUNT; i++) {
      var idx = (offsets[i] + TRACK_N) % TRACK_N;
      var ai = makeCar(idx, false, AI_COLORS[i]);
      ai.progress = offsets[i];
      cars.push(ai);
    }
    var player = cars[0];
    for (var j = 1; j < cars.length; j++) {
      cars[j].wasAhead = cars[j].progress > player.progress + 5;
    }
    spawnHazards();
    state = "playing";
    menuEl.classList.add("hidden");
    overEl.classList.add("hidden");
    pausedEl.classList.add("hidden");
    updateHud();
    showToast("GAS! Salip semua lawan!");
  }

  function pauseGame() {
    state = "paused";
    pausedEl.classList.remove("hidden");
  }

  function resumeGame() {
    state = "playing";
    pausedEl.classList.add("hidden");
  }

  function gameOver() {
    state = "gameover";
    toastEl.style.opacity = "0";
    clearTimeout(showToast._t);
    document.getElementById("final-score").textContent = score;
    document.getElementById("final-laps").textContent = Math.max(0, lap - 1);
    document.getElementById("final-time").textContent = fmtTime(raceTime);
    overEl.classList.remove("hidden");
    updateHud();
  }

  function damage(n, message) {
    var player = cars[0];
    if (!player || player.invuln > 0 || state !== "playing" || demoDrive) return;
    lives -= n;
    player.invuln = 2;
    player.speed *= 0.4;
    spawnSparks(player.x, player.y, 14);
    showToast(message + "  -" + n + " nyawa");
    if (lives <= 0) {
      lives = 0;
      updateHud();
      gameOver();
    }
    updateHud();
  }

  // -------------------------------------------------------------------------
  // Partikel & teks melayang
  // -------------------------------------------------------------------------
  function spawnSmoke(x, y) {
    particles.push({
      x: x, y: y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30,
      life: 0.7, maxLife: 0.7, size: 5 + Math.random() * 6, color: "200,200,200"
    });
  }

  function spawnSparks(x, y, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, s = 60 + Math.random() * 160;
      particles.push({
        x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: 0.4, maxLife: 0.4, size: 2 + Math.random() * 3, color: "255,200,60"
      });
    }
  }

  function addFloater(x, y, text) {
    floaters.push({ x: x, y: y, text: text, life: 1.2 });
  }

  function showToast(text) {
    toastEl.textContent = text;
    toastEl.style.opacity = "1";
    clearTimeout(showToast._t);
    showToast._t = setTimeout(function () { toastEl.style.opacity = "0"; }, 1500);
  }

  function fmtTime(s) {
    var m = Math.floor(s / 60);
    var sec = (s - m * 60).toFixed(1);
    return m + ":" + (sec < 10 ? "0" : "") + sec;
  }

  // -------------------------------------------------------------------------
  // Update
  // -------------------------------------------------------------------------
  function turnToward(car, targetAngle, rate, dt) {
    var diff = targetAngle - car.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    var step = Math.max(-rate * dt, Math.min(rate * dt, diff));
    car.angle += step;
  }

  function updatePlayer(dt) {
    var p = cars[0];
    var gas = keys["ArrowUp"] || keys["KeyW"] || mouse.down;
    var brake = keys["ArrowDown"] || keys["KeyS"];
    var left = keys["ArrowLeft"] || keys["KeyA"];
    var right = keys["ArrowRight"] || keys["KeyD"];
    var wantBoost = keys["Space"] && boostEnergy > 1;

    if (demoDrive) {
      // Mode demo (screenshot): pemain menyetir sendiri mengikuti trek.
      var tp = track[(p.index + 16) % TRACK_N];
      turnToward(p, Math.atan2(tp.y - p.y, tp.x - p.x), 3.2, dt);
      if (p.speed < 280) p.speed += 260 * dt;
      else p.speed -= 120 * dt;
    } else if (p.spin > 0) {
      p.spin -= dt;
      p.angle += 7 * dt;
      p.speed *= (1 - 1.2 * dt);
    } else {
      var accel = wantBoost ? 380 : 260;
      if (gas) p.speed += accel * dt;
      if (brake) p.speed -= (p.speed > 0 ? 420 : 200) * dt;
      p.speed -= p.speed * 0.35 * dt; // hambatan udara
      var maxSpeed = wantBoost ? PLAYER_MAX_SPEED * 1.35 : PLAYER_MAX_SPEED;
      if (p.speed > maxSpeed) p.speed = maxSpeed;
      if (p.speed < -120) p.speed = -120;

      var steer = (left ? -1 : 0) + (right ? 1 : 0);
      if (mouse.down && steer === 0) {
        // Mouse: belokkan mobil menuju posisi kursor.
        var want = Math.atan2(mouse.y - p.y, mouse.x - p.x);
        turnToward(p, want, 3.2, dt);
      } else if (steer !== 0) {
        var grip = Math.min(1, Math.abs(p.speed) / 120);
        p.angle += steer * 2.7 * grip * dt * (p.speed < 0 ? -1 : 1);
      }
    }

    if (wantBoost) {
      boostEnergy = Math.max(0, boostEnergy - 40 * dt);
      if (Math.random() < 0.5) spawnSmoke(p.x - Math.cos(p.angle) * 18, p.y - Math.sin(p.angle) * 18);
    } else {
      boostEnergy = Math.min(100, boostEnergy + 12 * dt);
    }

    p.x += Math.cos(p.angle) * p.speed * dt;
    p.y += Math.sin(p.angle) * p.speed * dt;

    var near = nearestTrackIndex(p.x, p.y, p.index);
    p.index = near.index;
    if (near.dist > HALF_TRACK - 16) {
      // Menabrak pembatas: dorong kembali ke dalam trek, perlambat.
      var tp = track[p.index];
      var nx = (p.x - tp.x) / (near.dist || 1), ny = (p.y - tp.y) / (near.dist || 1);
      var limit = HALF_TRACK - 16;
      p.x = tp.x + nx * limit;
      p.y = tp.y + ny * limit;
      if (Math.abs(p.speed) > 200) damage(1, "Menabrak pembatas!");
      p.speed *= 0.55;
      spawnSparks(p.x, p.y, 3);
    } else if (near.dist > HALF_TRACK - 34 && Math.abs(p.speed) > 120) {
      // Di rumput / bahu jalan: seret berat + asap ban sesekali.
      p.speed *= (1 - 0.9 * dt);
      if (Math.random() < 0.3) spawnSmoke(p.x, p.y);
    }

    // Rintangan.
    for (var i = 0; i < hazards.length; i++) {
      var hz = hazards[i];
      if (hz.hit) continue;
      var dx = hz.x - p.x, dy = hz.y - p.y;
      if (dx * dx + dy * dy < 26 * 26) {
        hz.hit = true;
        if (hz.kind === "oil") {
          p.spin = 0.6;
          p.speed *= 0.6;
          showToast("Licin! Kena oli!");
        } else {
          p.speed *= 0.45;
          spawnSparks(p.x, p.y, 8);
          showToast("Menabrak cone!");
        }
      }
    }
  }

  function updateAi(car, dt) {
    var targetIdx = (car.index + 16) % TRACK_N;
    var tp = track[targetIdx];
    turnToward(car, Math.atan2(tp.y - car.y, tp.x - car.x), 3.0, dt);
    var targetSpeed = Math.min(200 + round * 16, 305);
    if (car.speed < targetSpeed) car.speed += 200 * dt;
    else car.speed -= 120 * dt;
    car.x += Math.cos(car.angle) * car.speed * dt;
    car.y += Math.sin(car.angle) * car.speed * dt;
    var near = nearestTrackIndex(car.x, car.y, car.index);
    car.index = near.index;
    if (near.dist > HALF_TRACK - 14) {
      var p0 = track[car.index];
      var nx = (car.x - p0.x) / (near.dist || 1), ny = (car.y - p0.y) / (near.dist || 1);
      car.x = p0.x + nx * (HALF_TRACK - 14);
      car.y = p0.y + ny * (HALF_TRACK - 14);
      car.speed *= 0.7;
    }
  }

  function updateProgress(car, dt) {
    var delta = car.index - car._lastIndex;
    if (car._lastIndex === undefined) { car._lastIndex = car.index; return; }
    if (delta > TRACK_N / 2) delta -= TRACK_N;
    if (delta < -TRACK_N / 2) delta += TRACK_N;
    car.progress += delta;
    car._lastIndex = car.index;
  }

  function updateScoring() {
    var player = cars[0];
    // Putaran selesai.
    if (player.progress >= TRACK_N) {
      player.progress -= TRACK_N;
      for (var i = 1; i < cars.length; i++) cars[i].progress -= TRACK_N;
      lap++;
      round = lap;
      var lapTime = raceTime - lapStartTime;
      lapStartTime = raceTime;
      if (bestLapTime === 0 || lapTime < bestLapTime) bestLapTime = lapTime;
      score += 500;
      addFloater(player.x, player.y - 30, "+500 PUTARAN!");
      showToast("Putaran " + (lap - 1) + " selesai! +500  •  Ronde " + round);
      spawnHazards();
    }
    // Menyalip lawan.
    for (var j = 1; j < cars.length; j++) {
      var ai = cars[j];
      if (ai.wasAhead && player.progress > ai.progress + 5) {
        ai.wasAhead = false;
        score += 100;
        addFloater(player.x, player.y - 30, "+100 MENYALIP!");
        showToast("Menyalip " + ai.color.name + "! +100");
      } else if (!ai.wasAhead && ai.progress > player.progress + 5) {
        ai.wasAhead = true;
      }
    }
  }

  function updateCollisions() {
    var player = cars[0];
    for (var i = 1; i < cars.length; i++) {
      var ai = cars[i];
      var dx = ai.x - player.x, dy = ai.y - player.y;
      var d2 = dx * dx + dy * dy;
      if (d2 < 32 * 32 && d2 > 0.01) {
        var d = Math.sqrt(d2);
        var push = (32 - d) / 2;
        var nx = dx / d, ny = dy / d;
        player.x -= nx * push; player.y -= ny * push;
        ai.x += nx * push; ai.y += ny * push;
        var rel = Math.abs(player.speed - ai.speed);
        player.speed *= 0.7; ai.speed *= 0.7;
        if (rel > 60) damage(1, "Tabrakan dengan lawan!");
      }
    }
  }

  function update(dt) {
    if (state !== "playing") return;
    raceTime += dt;
    updatePlayer(dt);
    for (var i = 1; i < cars.length; i++) updateAi(cars[i], dt);
    for (var j = 0; j < cars.length; j++) updateProgress(cars[j], dt);
    updateScoring();
    updateCollisions();
    var player = cars[0];
    if (player.invuln > 0) player.invuln -= dt;
    for (var k = particles.length - 1; k >= 0; k--) {
      var pt = particles[k];
      pt.life -= dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      if (pt.life <= 0) particles.splice(k, 1);
    }
    for (var f = floaters.length - 1; f >= 0; f--) {
      floaters[f].life -= dt;
      floaters[f].y -= 24 * dt;
      if (floaters[f].life <= 0) floaters.splice(f, 1);
    }
    updateHud();
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawTrack() {
    ctx.beginPath();
    ctx.moveTo(track[0].x, track[0].y);
    for (var i = 1; i < TRACK_N; i++) ctx.lineTo(track[i].x, track[i].y);
    ctx.closePath();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = "#f5f5f5";
    ctx.lineWidth = TRACK_WIDTH + 10;
    ctx.stroke();
    ctx.strokeStyle = "#3d434f";
    ctx.lineWidth = TRACK_WIDTH;
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 4;
    ctx.setLineDash([22, 26]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Garis start kotak-kotak.
    var a = trackAngleAt(0);
    ctx.save();
    ctx.translate(track[0].x, track[0].y);
    ctx.rotate(a);
    for (var r2 = 0; r2 < 2; r2++) {
      for (var c = 0; c < 8; c++) {
        ctx.fillStyle = (r2 + c) % 2 === 0 ? "#111" : "#fff";
        ctx.fillRect(-7 + r2 * 7, -HALF_TRACK + c * (TRACK_WIDTH / 8), 7, TRACK_WIDTH / 8);
      }
    }
    ctx.restore();
  }

  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    if (car.isPlayer && car.invuln > 0 && Math.floor(raceTime * 10) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }
    // Roda.
    ctx.fillStyle = "#141414";
    ctx.fillRect(-13, -12, 9, 5);
    ctx.fillRect(5, -12, 9, 5);
    ctx.fillRect(-13, 7, 9, 5);
    ctx.fillRect(5, 7, 9, 5);
    // Bodi.
    ctx.fillStyle = car.color.body;
    rr(-18, -10, 36, 20, 6);
    ctx.fill();
    // Garis tengah bodi + kokpit.
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillRect(-2, -8, 4, 16);
    ctx.fillStyle = "#182234";
    rr(-4, -7, 12, 14, 3);
    ctx.fill();
    // Lampu depan.
    ctx.fillStyle = "#fff7ae";
    ctx.fillRect(15, -8, 3, 4);
    ctx.fillRect(15, 4, 3, 4);
    ctx.restore();
  }

  function drawHazards() {
    for (var i = 0; i < hazards.length; i++) {
      var hz = hazards[i];
      if (hz.hit) continue;
      if (hz.kind === "oil") {
        ctx.fillStyle = "rgba(10,10,16,0.85)";
        ctx.beginPath();
        ctx.ellipse(hz.x, hz.y, 20, 13, 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(120,90,255,0.5)";
        ctx.beginPath();
        ctx.ellipse(hz.x - 4, hz.y - 3, 8, 4, 0.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "#ff6b35";
        ctx.beginPath();
        ctx.moveTo(hz.x, hz.y - 14);
        ctx.lineTo(hz.x + 12, hz.y + 10);
        ctx.lineTo(hz.x - 12, hz.y + 10);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillRect(hz.x - 7, hz.y - 2, 14, 5);
      }
    }
  }

  function render() {
    // Rumput.
    ctx.fillStyle = "#2f9e44";
    ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < grassDots.length; i++) {
      var gd = grassDots[i];
      ctx.fillStyle = gd.shade < 0.5 ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.07)";
      ctx.beginPath();
      ctx.arc(gd.x, gd.y, gd.r, 0, Math.PI * 2);
      ctx.fill();
    }
    drawTrack();
    drawHazards();
    for (var c = 0; c < cars.length; c++) drawCar(cars[c]);
    // Partikel.
    for (var p = 0; p < particles.length; p++) {
      var pt = particles[p];
      ctx.fillStyle = "rgba(" + pt.color + "," + (pt.life / pt.maxLife).toFixed(2) + ")";
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    // Garis kecepatan saat ngebut.
    var player = cars[0];
    if (player && state === "playing" && Math.abs(player.speed) > 250) {
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = 2;
      for (var s = 0; s < 8; s++) {
        var sx = Math.random() * W, sy = Math.random() * H;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - Math.cos(player.angle) * 34, sy - Math.sin(player.angle) * 34);
        ctx.stroke();
      }
    }
    // Teks melayang.
    ctx.font = "900 20px 'Segoe UI', Arial, sans-serif";
    ctx.textAlign = "center";
    for (var f = 0; f < floaters.length; f++) {
      var fl = floaters[f];
      ctx.fillStyle = "rgba(255,210,63," + Math.min(1, fl.life).toFixed(2) + ")";
      ctx.fillText(fl.text, fl.x, fl.y);
    }
    // Boost meter (bar kecil di bawah mobil pemain).
    if (player && state === "playing") {
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(player.x - 22, player.y + 24, 44, 6);
      ctx.fillStyle = boostEnergy > 25 ? "#06d6a0" : "#ff5d7a";
      ctx.fillRect(player.x - 21, player.y + 25, 42 * (boostEnergy / 100), 4);
    }
  }

  // -------------------------------------------------------------------------
  // HUD
  // -------------------------------------------------------------------------
  function updateHud() {
    hudScore.textContent = String(score);
    var hearts = "";
    for (var i = 0; i < START_LIVES; i++) hearts += i < lives ? "♥" : "♡";
    hudLives.textContent = hearts;
    hudLap.textContent = String(lap);
    hudRound.textContent = String(round);
    var player = cars[0];
    var kmh = player ? Math.round(Math.abs(player.speed) * 0.9) : 0;
    hudSpeed.textContent = kmh + " km/h";
    hudTime.textContent = fmtTime(raceTime);
  }

  // -------------------------------------------------------------------------
  // Loop utama + backdrop menu + mode demo untuk screenshot
  // -------------------------------------------------------------------------
  function setupBackdrop() {
    cars = [];
    cars.push(makeCar(0, true, { body: "#ffd23f", name: "Kamu" }));
    var offsets = [34, 68, 102, -34, -68];
    for (var i = 0; i < AI_COUNT; i++) {
      cars.push(makeCar((offsets[i] + TRACK_N) % TRACK_N, false, AI_COLORS[i]));
    }
    updateHud();
  }

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  setupBackdrop();
  requestAnimationFrame(frame);

  // ?demo=race -> langsung balapan (untuk screenshot).
  // ?demo=gameover -> balapan lalu tampilkan layar game over (untuk screenshot).
  var params = new URLSearchParams(window.location.search);
  var demo = params.get("demo");
  if (demo === "race" || demo === "gameover") {
    demoDrive = true;
    startGame();
    if (demo === "gameover") {
      setTimeout(function () {
        if (state === "playing") {
          lives = 0;
          gameOver();
        }
      }, 1200);
    }
  }
})();
