(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const W = 1120;
  const H = 580;

  // UI elements
  const hudScore = document.getElementById("hudScore");
  const hudBest = document.getElementById("hudBest");
  const hudCombo = document.getElementById("hudCombo");
  const hudReefFill = document.getElementById("hudReefFill");
  const hudReefText = document.getElementById("hudReefText");
  const hudStage = document.getElementById("hudStage");
  const hudLives = document.getElementById("hudLives");
  const dashFill = document.getElementById("dashFill");
  const heroReefPct = document.getElementById("heroReefPct");
  const heroReefBar = document.getElementById("heroReefBar");
  const speciesItems = document.querySelectorAll(".species-item");

  const telPlankton = document.getElementById("telPlankton");
  const telPlastics = document.getElementById("telPlastics");
  const telPearls = document.getElementById("telPearls");
  const telTime = document.getElementById("telTime");

  const overlay = document.getElementById("gameOverlay");
  const overlayBadge = document.getElementById("overlayBadge");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayDesc = document.getElementById("overlayDesc");
  const startBtn = document.getElementById("startBtn");
  const resumeBtn = document.getElementById("resumeBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const restartBtn = document.getElementById("restartBtn");
  const soundToggle = document.getElementById("soundToggle");
  const judgeModeToggle = document.getElementById("judgeModeToggle");
  const gameToast = document.getElementById("gameToast");

  // Fish evolution stages
  const STAGES = [
    { name: "Clownfish", threshold: 0, radius: 22, speed: 340, body: "#ff7a45", stripe: "#fff6ec", fin: "#ffd166" },
    { name: "Butterflyfish", threshold: 250, radius: 26, speed: 375, body: "#ffd166", stripe: "#163042", fin: "#ff8f5b" },
    { name: "Royal Tang", threshold: 650, radius: 30, speed: 410, body: "#2fb8ff", stripe: "#0b2447", fin: "#ffd166" },
    { name: "Manta Guardian", threshold: 1200, radius: 36, speed: 445, body: "#38f9d7", stripe: "#063a4d", fin: "#a5fff0" }
  ];

  // Web Audio Synth (zero external files)
  class SoundFX {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }

    unlock() {
      if (!this.ctx && typeof (window.AudioContext || window.webkitAudioContext) !== "undefined") {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }

    playTone(freq, endFreq, duration, type = "sine", vol = 0.08) {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    pop(combo = 1) {
      const base = 360 + Math.min(combo, 10) * 35;
      this.playTone(base, base * 1.45, 0.11, "sine", 0.085);
    }

    pearl() {
      this.playTone(580, 880, 0.14, "triangle", 0.1);
      setTimeout(() => this.playTone(880, 1240, 0.18, "sine", 0.08), 65);
    }

    dash() {
      this.playTone(220, 90, 0.22, "sawtooth", 0.055);
    }

    clearPlastic() {
      this.playTone(300, 620, 0.14, "triangle", 0.09);
    }

    hurt() {
      this.playTone(190, 68, 0.32, "sawtooth", 0.11);
    }

    levelUp() {
      const notes = [440, 554, 659, 880];
      notes.forEach((n, idx) => {
        setTimeout(() => this.playTone(n, n * 1.04, 0.2, "triangle", 0.09), idx * 75);
      });
    }
  }

  const sfx = new SoundFX();

  // Persistent state
  const BEST_KEY = "reefpulse_best_score";
  let bestScore = Number(localStorage.getItem(BEST_KEY) || 0);
  hudBest.textContent = bestScore.toLocaleString();

  // Input state
  const keys = new Set();
  const pointer = { active: false, x: W * 0.35, y: H * 0.5 };

  // Game state
  let mode = "idle"; // idle | playing | paused | gameover | victory
  let score = 0;
  let lives = 3;
  let reefHealth = 28; // 0..100
  let stageIndex = 0;
  let combo = 1;
  let comboTimer = 0;
  let elapsed = 0;
  let screenShake = 0;
  let toastTimer = 0;
  let victoryShown = false;

  let stats = { plankton: 0, plastics: 0, pearls: 0 };

  const player = {
    x: W * 0.3,
    y: H * 0.5,
    vx: 0,
    vy: 0,
    angle: 0,
    facing: 1,
    tailPhase: 0,
    dashCharge: 1,
    dashTimer: 0,
    invulnTimer: 0
  };

  let planktonList = [];
  let pearlList = [];
  let plasticList = [];
  let predatorList = [];
  let particles = [];
  let floatingTexts = [];
  let bgBubbles = [];
  let corals = [];
  let kelp = [];

  let spawnTimers = { plankton: 0, pearl: 0, plastic: 0, predator: 0 };

  function initEnvironment() {
    corals = [];
    const coralCount = 15;
    for (let i = 0; i < coralCount; i++) {
      corals.push({
        x: 45 + (i / (coralCount - 1)) * (W - 90) + (Math.random() - 0.5) * 24,
        h: 44 + Math.random() * 68,
        type: i % 3,
        hue: [340, 175, 38, 290, 18][i % 5],
        branches: 3 + (i % 3),
        swayOffset: Math.random() * Math.PI * 2
      });
    }

    kelp = [];
    for (let i = 0; i < 12; i++) {
      kelp.push({
        x: 30 + Math.random() * (W - 60),
        segments: 5 + Math.floor(Math.random() * 4),
        segLen: 18 + Math.random() * 10,
        phase: Math.random() * Math.PI * 2
      });
    }

    bgBubbles = [];
    for (let i = 0; i < 30; i++) {
      bgBubbles.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: 2 + Math.random() * 5,
        speed: 18 + Math.random() * 34,
        wobble: Math.random() * Math.PI * 2
      });
    }
  }

  function resetGame() {
    score = 0;
    lives = 3;
    reefHealth = 28;
    stageIndex = 0;
    combo = 1;
    comboTimer = 0;
    elapsed = 0;
    screenShake = 0;
    victoryShown = false;
    stats = { plankton: 0, plastics: 0, pearls: 0 };

    player.x = W * 0.3;
    player.y = H * 0.48;
    player.vx = 0;
    player.vy = 0;
    player.angle = 0;
    player.facing = 1;
    player.dashCharge = 1;
    player.dashTimer = 0;
    player.invulnTimer = 1.2;

    planktonList = [];
    pearlList = [];
    plasticList = [];
    predatorList = [];
    particles = [];
    floatingTexts = [];
    spawnTimers = { plankton: 0, pearl: 3, plastic: 1.5, predator: 4 };

    for (let i = 0; i < 10; i++) spawnPlankton(true);
    for (let i = 0; i < 3; i++) spawnPlastic(true);
    spawnPearl();

    syncHUD();
  }

  function showToast(msg) {
    gameToast.textContent = msg;
    gameToast.classList.add("show");
    toastTimer = 2.2;
  }

  function spawnPlankton(randomX = false) {
    planktonList.push({
      x: randomX ? 90 + Math.random() * (W - 180) : W + 24,
      y: 65 + Math.random() * (H - 175),
      r: 7 + Math.random() * 5,
      vx: randomX ? (Math.random() - 0.5) * 40 : -(55 + Math.random() * 65),
      vy: (Math.random() - 0.5) * 28,
      phase: Math.random() * Math.PI * 2
    });
  }

  function spawnPearl() {
    pearlList.push({
      x: 110 + Math.random() * (W - 220),
      y: 75 + Math.random() * (H - 185),
      r: 12,
      life: 11,
      pulse: Math.random() * Math.PI * 2
    });
  }

  function spawnPlastic(randomX = false) {
    plasticList.push({
      x: randomX ? W * 0.5 + Math.random() * (W * 0.44) : W + 36,
      y: 70 + Math.random() * (H - 180),
      r: 17 + Math.random() * 7,
      vx: -(65 + Math.random() * 55 + reefHealth * 0.25),
      vy: (Math.random() - 0.5) * 32,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 1.4,
      kind: Math.floor(Math.random() * 3)
    });
  }

  function spawnPredator() {
    const fromRight = Math.random() > 0.25;
    const isJelly = Math.random() > 0.55;
    predatorList.push({
      kind: isJelly ? "jelly" : "shark",
      x: fromRight ? W + 65 : -65,
      y: 80 + Math.random() * (H - 210),
      vx: (fromRight ? -1 : 1) * (isJelly ? 80 + Math.random() * 35 : 135 + Math.random() * 55),
      vy: 0,
      r: isJelly ? 24 : 28,
      phase: Math.random() * Math.PI * 2
    });
  }

  function addParticles(x, y, color, count = 10, speed = 130) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 2.5 + Math.random() * 4.5,
        color,
        life: 0.45 + Math.random() * 0.45,
        maxLife: 0.9
      });
    }
  }

  function addFloatingText(x, y, text, color = "#38f9d7") {
    floatingTexts.push({ x, y, text, color, life: 0.95 });
  }

  function triggerDash() {
    if (mode !== "playing") return;
    if (player.dashCharge < 0.35 || player.dashTimer > 0) return;
    player.dashTimer = stageIndex >= 2 ? 0.34 : 0.26;
    player.dashCharge = Math.max(0, player.dashCharge - 0.55);
    sfx.dash();
    addParticles(player.x, player.y, "#38f9d7", 14, 180);
  }

  function checkEvolution() {
    let newIndex = 0;
    for (let i = STAGES.length - 1; i >= 0; i--) {
      if (score >= STAGES[i].threshold) {
        newIndex = i;
        break;
      }
    }
    if (newIndex > stageIndex) {
      stageIndex = newIndex;
      sfx.levelUp();
      reefHealth = Math.min(100, reefHealth + 6);
      addParticles(player.x, player.y, "#ffd166", 24, 210);
      showToast(`Evolved into ${STAGES[stageIndex].name}!`);
      addFloatingText(player.x, player.y - 36, `EVOLVED: ${STAGES[stageIndex].name}!`, "#ffd166");
    }
  }

  function getHealthLabel(pct) {
    if (pct >= 100) return "Thriving Bloom!";
    if (pct >= 75) return "Vibrant Reef";
    if (pct >= 50) return "Healing Fast";
    if (pct >= 25) return "Recovering";
    return "Bleached Risk";
  }

  function syncHUD() {
    hudScore.textContent = score.toLocaleString();
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem(BEST_KEY, String(bestScore));
    }
    hudBest.textContent = bestScore.toLocaleString();
    hudCombo.textContent = `x${combo}`;

    const pct = Math.round(Math.max(0, Math.min(100, reefHealth)));
    hudReefFill.style.width = `${pct}%`;
    hudReefText.textContent = `${pct}% • ${getHealthLabel(pct)}`;
    if (heroReefPct) heroReefPct.textContent = `${pct}%`;
    if (heroReefBar) heroReefBar.style.width = `${pct}%`;

    hudStage.textContent = STAGES[stageIndex].name;
    hudLives.textContent = lives > 0 ? "❤️".repeat(lives) : "—";
    dashFill.style.width = `${Math.round(player.dashCharge * 100)}%`;

    speciesItems.forEach((el, idx) => {
      el.classList.toggle("active", idx === stageIndex);
    });

    telPlankton.textContent = String(stats.plankton);
    telPlastics.textContent = String(stats.plastics);
    telPearls.textContent = String(stats.pearls);

    const mins = String(Math.floor(elapsed / 60)).padStart(2, "0");
    const secs = String(Math.floor(elapsed % 60)).padStart(2, "0");
    telTime.textContent = `${mins}:${secs}`;

    // Notify app.js leaderboard if available
    if (typeof window.onReefPulseScoreUpdate === "function") {
      window.onReefPulseScoreUpdate({
        score: bestScore,
        stage: STAGES[stageIndex].name,
        reefHealth: pct
      });
    }
  }

  function showOverlay(badge, title, desc, showResume = false) {
    overlayBadge.textContent = badge;
    overlayTitle.textContent = title;
    overlayDesc.textContent = desc;
    resumeBtn.classList.toggle("hidden", !showResume);
    startBtn.textContent = showResume ? "↻ Restart Run" : mode === "idle" ? "▶ Start Swimming" : "▶ Play Again";
    overlay.classList.remove("hidden");
  }

  function hideOverlay() {
    overlay.classList.add("hidden");
  }

  function startGame() {
    sfx.unlock();
    resetGame();
    mode = "playing";
    hideOverlay();
    pauseBtn.textContent = "Pause";
    showToast("Swim & hit Space to Bubble Dash!");
  }

  function togglePause() {
    if (mode === "playing") {
      mode = "paused";
      pauseBtn.textContent = "Resume";
      showOverlay("PAUSED", "Take a Breather", "Your coral reef is waiting right where you left it.", true);
    } else if (mode === "paused") {
      mode = "playing";
      pauseBtn.textContent = "Pause";
      hideOverlay();
    }
  }

  function takeDamage(sourceX, sourceY, label) {
    if (player.invulnTimer > 0) return;
    lives -= 1;
    combo = 1;
    comboTimer = 0;
    reefHealth = Math.max(8, reefHealth - 6);
    player.invulnTimer = 1.6;
    screenShake = 11;
    sfx.hurt();
    addParticles(player.x, player.y, "#ff6b6b", 18, 170);
    addFloatingText(player.x, player.y - 30, label, "#ff8787");

    // Knockback away from hazard
    const dx = player.x - sourceX;
    const dy = player.y - sourceY;
    const dist = Math.hypot(dx, dy) || 1;
    player.vx = (dx / dist) * 320;
    player.vy = (dy / dist) * 320;

    if (lives <= 0) {
      mode = "gameover";
      syncHUD();
      showOverlay(
        "RUN COMPLETE",
        `Final Score: ${score.toLocaleString()}`,
        `You evolved to ${STAGES[stageIndex].name}, rescued ${stats.plankton} plankton, and cleared ${stats.plastics} microplastics!`,
        false
      );
    }
  }

  function update(dt) {
    // Background bubbles always move
    for (const b of bgBubbles) {
      b.y -= b.speed * dt;
      b.wobble += dt * 1.4;
      b.x += Math.sin(b.wobble) * 10 * dt;
      if (b.y < -20) {
        b.y = H + 20;
        b.x = Math.random() * W;
      }
    }

    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) gameToast.classList.remove("show");
    }

    if (mode !== "playing") {
      player.tailPhase += dt * 6;
      return;
    }

    elapsed += dt;
    const growthMult = judgeModeToggle.checked ? 2.0 : 1.0;

    if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 28);
    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);

    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) combo = 1;
    }

    // Dash recharge & timer
    if (player.dashTimer > 0) {
      player.dashTimer = Math.max(0, player.dashTimer - dt);
    } else {
      player.dashCharge = Math.min(1, player.dashCharge + dt * 0.42);
    }

    const stage = STAGES[stageIndex];
    const dashMult = player.dashTimer > 0 ? 1.95 : 1;

    // Input direction
    let ix = 0;
    let iy = 0;
    if (keys.has("ArrowLeft") || keys.has("KeyA")) ix -= 1;
    if (keys.has("ArrowRight") || keys.has("KeyD")) ix += 1;
    if (keys.has("ArrowUp") || keys.has("KeyW")) iy -= 1;
    if (keys.has("ArrowDown") || keys.has("KeyS")) iy += 1;

    if (ix !== 0 || iy !== 0) {
      pointer.active = false;
      const len = Math.hypot(ix, iy);
      const targetVx = (ix / len) * stage.speed * dashMult;
      const targetVy = (iy / len) * stage.speed * dashMult;
      player.vx += (targetVx - player.vx) * Math.min(1, dt * 10);
      player.vy += (targetVy - player.vy) * Math.min(1, dt * 10);
    } else if (pointer.active) {
      const dx = pointer.x - player.x;
      const dy = pointer.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) {
        const pull = Math.min(1, dist / 95);
        const targetVx = (dx / dist) * stage.speed * pull * dashMult;
        const targetVy = (dy / dist) * stage.speed * pull * dashMult;
        player.vx += (targetVx - player.vx) * Math.min(1, dt * 11);
        player.vy += (targetVy - player.vy) * Math.min(1, dt * 11);
      } else {
        player.vx *= Math.pow(0.05, dt);
        player.vy *= Math.pow(0.05, dt);
      }
    } else {
      player.vx *= Math.pow(0.08, dt);
      player.vy *= Math.pow(0.08, dt);
    }

    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Boundaries (above coral floor)
    const pad = stage.radius + 8;
    player.x = Math.max(pad, Math.min(W - pad, player.x));
    player.y = Math.max(pad + 10, Math.min(H - 92, player.y));

    if (Math.abs(player.vx) > 12) {
      player.facing = player.vx >= 0 ? 1 : -1;
    }
    const speedMag = Math.hypot(player.vx, player.vy);
    player.angle = Math.max(-0.42, Math.min(0.42, (player.vy / 420) * player.facing));
    player.tailPhase += dt * (8 + speedMag * 0.035);

    if (player.dashTimer > 0 && Math.random() < 0.7) {
      particles.push({
        x: player.x - player.facing * stage.radius,
        y: player.y + (Math.random() - 0.5) * 18,
        vx: -player.vx * 0.2,
        vy: (Math.random() - 0.5) * 40,
        r: 4 + Math.random() * 4,
        color: "#7cf9e8",
        life: 0.35,
        maxLife: 0.35
      });
    }

    // Spawning
    spawnTimers.plankton -= dt;
    if (spawnTimers.plankton <= 0 && planktonList.length < 18) {
      spawnPlankton(false);
      spawnTimers.plankton = 0.72;
    }

    spawnTimers.pearl -= dt;
    if (spawnTimers.pearl <= 0 && pearlList.length < 2) {
      spawnPearl();
      spawnTimers.pearl = 7.5;
    }

    spawnTimers.plastic -= dt;
    if (spawnTimers.plastic <= 0 && plasticList.length < 7) {
      spawnPlastic(false);
      spawnTimers.plastic = Math.max(1.5, 2.8 - elapsed * 0.012);
    }

    spawnTimers.predator -= dt;
    if (spawnTimers.predator <= 0 && predatorList.length < (elapsed > 35 ? 3 : 2)) {
      spawnPredator();
      spawnTimers.predator = Math.max(4.2, 6.8 - elapsed * 0.02);
    }

    // Butterflyfish & up get subtle plankton magnet aura
    const magnetRange = stageIndex >= 1 ? 85 + stageIndex * 20 : 0;

    // Update plankton
    for (let i = planktonList.length - 1; i >= 0; i--) {
      const p = planktonList[i];
      p.phase += dt * 3;
      p.x += p.vx * dt;
      p.y += (p.vy + Math.sin(p.phase) * 18) * dt;

      const dx = player.x - p.x;
      const dy = player.y - p.y;
      const dist = Math.hypot(dx, dy);

      if (magnetRange > 0 && dist < magnetRange) {
        p.x += (dx / dist) * 200 * dt;
        p.y += (dy / dist) * 200 * dt;
      }

      if (dist < stage.radius + p.r + 4) {
        combo = Math.min(8, combo + 1);
        comboTimer = 3.2;
        const pts = 10 * combo;
        score += pts;
        stats.plankton += 1;
        reefHealth = Math.min(100, reefHealth + 1.45 * growthMult);
        sfx.pop(combo);
        addParticles(p.x, p.y, "#5ef2a8", 9, 120);
        addFloatingText(p.x, p.y - 10, `+${pts}`, "#5ef2a8");
        planktonList.splice(i, 1);
        checkEvolution();
        continue;
      }

      if (p.x < -30) planktonList.splice(i, 1);
    }

    // Update pearls
    for (let i = pearlList.length - 1; i >= 0; i--) {
      const p = pearlList[i];
      p.life -= dt;
      p.pulse += dt * 4;
      const dist = Math.hypot(player.x - p.x, player.y - p.y);
      if (dist < stage.radius + p.r + 6) {
        const pts = 40 * Math.max(1, Math.floor(combo / 2));
        score += pts;
        stats.pearls += 1;
        reefHealth = Math.min(100, reefHealth + 4.8 * growthMult);
        player.dashCharge = 1;
        sfx.pearl();
        addParticles(p.x, p.y, "#ffd166", 16, 175);
        addFloatingText(p.x, p.y - 14, `PEARL +${pts}!`, "#ffd166");
        pearlList.splice(i, 1);
        checkEvolution();
        continue;
      }
      if (p.life <= 0) pearlList.splice(i, 1);
    }

    // Update plastics
    for (let i = plasticList.length - 1; i >= 0; i--) {
      const pl = plasticList[i];
      pl.x += pl.vx * dt;
      pl.y += pl.vy * dt;
      pl.rot += pl.rotSpeed * dt;
      if (pl.y < 55 || pl.y > H - 110) pl.vy *= -1;

      const dist = Math.hypot(player.x - pl.x, player.y - pl.y);
      if (dist < stage.radius + pl.r - 2) {
        if (player.dashTimer > 0) {
          score += 35;
          stats.plastics += 1;
          reefHealth = Math.min(100, reefHealth + 3.2 * growthMult);
          sfx.clearPlastic();
          addParticles(pl.x, pl.y, "#4cc9f0", 16, 190);
          addFloatingText(pl.x, pl.y - 14, "CLEANED +35!", "#4cc9f0");
          plasticList.splice(i, 1);
          checkEvolution();
          continue;
        } else {
          takeDamage(pl.x, pl.y, "MICROPLASTIC!");
          plasticList.splice(i, 1);
          continue;
        }
      }
      if (pl.x < -50) plasticList.splice(i, 1);
    }

    // Update predators
    for (let i = predatorList.length - 1; i >= 0; i--) {
      const pr = predatorList[i];
      pr.phase += dt * 3.5;
      pr.x += pr.vx * dt;
      if (pr.kind === "jelly") {
        pr.y += Math.sin(pr.phase) * 58 * dt;
      } else {
        pr.y += Math.sin(pr.phase * 0.7) * 26 * dt;
      }

      const dist = Math.hypot(player.x - pr.x, player.y - pr.y);
      if (dist < stage.radius + pr.r - 6) {
        if (player.dashTimer > 0 && stageIndex === 3) {
          // Manta Guardian can deflect predators with dash!
          score += 60;
          sfx.clearPlastic();
          addParticles(pr.x, pr.y, "#38f9d7", 18, 200);
          addFloatingText(pr.x, pr.y - 18, "DEFLECTED +60!", "#38f9d7");
          predatorList.splice(i, 1);
          continue;
        } else {
          takeDamage(pr.x, pr.y, pr.kind === "jelly" ? "ZAPPED!" : "CHOMPED!");
        }
      }

      if (pr.x < -90 || pr.x > W + 90) predatorList.splice(i, 1);
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.2, dt);
      pt.vy *= Math.pow(0.2, dt);
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    // Floating texts
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 42 * dt;
      ft.life -= dt;
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }

    // Celebrate 100% reef bloom once (keep playing for high score!)
    if (reefHealth >= 100 && !victoryShown) {
      victoryShown = true;
      score += 250;
      sfx.levelUp();
      addParticles(W * 0.5, H * 0.45, "#38f9d7", 36, 260);
      addParticles(W * 0.5, H * 0.45, "#ffd166", 28, 240);
      showToast("🎉 Reef Bloom 100%! +250 Bonus! Keep going!");
      addFloatingText(player.x, player.y - 44, "REEF SAVED +250!", "#ffd166");
    }

    syncHUD();
  }

  // Rendering helpers
  function drawBackground(time) {
    const vitality = reefHealth / 100;
    const topR = Math.round(12 - vitality * 4);
    const topG = Math.round(52 + vitality * 60);
    const topB = Math.round(78 + vitality * 68);

    const botR = Math.round(5 + vitality * 2);
    const botG = Math.round(24 + vitality * 26);
    const botB = Math.round(38 + vitality * 40);

    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, `rgb(${topR}, ${topG}, ${topB})`);
    grad.addColorStop(0.65, `rgb(${Math.round((topR + botR) / 2)}, ${Math.round((topG + botG) / 2)}, ${Math.round((topB + botB) / 2)})`);
    grad.addColorStop(1, `rgb(${botR}, ${botG}, ${botB})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Light caustics shafts
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const rx = 140 + i * 270 + Math.sin(time * 0.45 + i) * 35;
      const rg = ctx.createLinearGradient(rx, 0, rx + 70, H * 0.78);
      rg.addColorStop(0, `rgba(110, 245, 255, ${0.06 + vitality * 0.08})`);
      rg.addColorStop(1, "rgba(110, 245, 255, 0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(rx - 45, 0);
      ctx.lineTo(rx + 65, 0);
      ctx.lineTo(rx + 155, H * 0.85);
      ctx.lineTo(rx - 20, H * 0.85);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Background bubbles
    for (const b of bgBubbles) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(190, 250, 255, 0.12)";
      ctx.fill();
      ctx.strokeStyle = "rgba(210, 255, 255, 0.25)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function drawReefAndKelp(time) {
    const vitality = reefHealth / 100;
    const sat = Math.round(10 + vitality * 78);
    const light = Math.round(46 + vitality * 14);

    // Kelp behind sand
    for (const k of kelp) {
      ctx.save();
      ctx.strokeStyle = `hsla(${145 + vitality * 18}, ${18 + vitality * 56}%, ${28 + vitality * 14}%, 0.75)`;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      let cx = k.x;
      let cy = H - 30;
      ctx.moveTo(cx, cy);
      for (let s = 1; s <= k.segments; s++) {
        cx += Math.sin(time * 1.5 + k.phase + s * 0.55) * 9;
        cy -= k.segLen;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Corals shifting from bleached gray to vibrant hues
    for (const c of corals) {
      ctx.save();
      ctx.translate(c.x, H - 32);
      const sway = Math.sin(time * 1.2 + c.swayOffset) * 3;
      ctx.strokeStyle = `hsl(${c.hue}, ${sat}%, ${light}%)`;
      ctx.fillStyle = `hsl(${c.hue}, ${sat}%, ${light}%)`;

      if (c.type === 0) {
        // Branching coral
        ctx.lineWidth = 8;
        ctx.lineCap = "round";
        for (let b = 0; b < c.branches; b++) {
          const spread = (b - (c.branches - 1) / 2) * 18;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(spread * 0.4, -c.h * 0.5, spread + sway, -c.h * (0.7 + (b % 2) * 0.25));
          ctx.stroke();
        }
      } else if (c.type === 1) {
        // Rounded brain/dome coral
        ctx.beginPath();
        ctx.ellipse(0, -10, 26 + c.branches * 4, 24 + vitality * 8, 0, Math.PI, 0);
        ctx.fill();
      } else {
        // Sea fan
        ctx.lineWidth = 6;
        ctx.lineCap = "round";
        for (let b = -2; b <= 2; b++) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(b * 11 + sway, -c.h * (0.75 - Math.abs(b) * 0.1));
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Seabed sand ridge
    const sandGrad = ctx.createLinearGradient(0, H - 48, 0, H);
    sandGrad.addColorStop(0, `hsl(195, ${24 + vitality * 16}%, ${16 + vitality * 10}%)`);
    sandGrad.addColorStop(1, "#071a26");
    ctx.fillStyle = sandGrad;
    ctx.beginPath();
    ctx.moveTo(0, H - 30);
    for (let x = 0; x <= W; x += 70) {
      ctx.lineTo(x, H - 32 + Math.sin(x * 0.015) * 6);
    }
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
  }

  function drawPlankton(p, time) {
    ctx.save();
    ctx.translate(p.x, p.y);
    const glow = 0.75 + Math.sin(time * 6 + p.phase) * 0.25;
    ctx.beginPath();
    ctx.arc(0, 0, p.r * 1.9, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(94, 242, 168, ${0.18 * glow})`;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, p.r, 0, Math.PI * 2);
    ctx.fillStyle = "#5ef2a8";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(-p.r * 0.28, -p.r * 0.28, p.r * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = "#e6fff3";
    ctx.fill();
    ctx.restore();
  }

  function drawPearl(p) {
    const pulse = 1 + Math.sin(p.pulse) * 0.14;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(pulse, pulse);

    ctx.beginPath();
    ctx.arc(0, 0, p.r * 2.1, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 209, 102, 0.24)";
    ctx.fill();

    const g = ctx.createRadialGradient(-4, -4, 2, 0, 0, p.r);
    g.addColorStop(0, "#fff9df");
    g.addColorStop(0.6, "#ffd166");
    g.addColorStop(1, "#ff9f1c");
    ctx.beginPath();
    ctx.arc(0, 0, p.r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }

  function drawPlastic(pl) {
    ctx.save();
    ctx.translate(pl.x, pl.y);
    ctx.rotate(pl.rot);

    // Subtle warning ring
    ctx.beginPath();
    ctx.arc(0, 0, pl.r + 5, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255, 130, 130, 0.3)";
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "rgba(182, 200, 214, 0.85)";
    ctx.strokeStyle = "#6c8194";
    ctx.lineWidth = 2;

    if (pl.kind === 0) {
      // Bottle silhouette
      ctx.beginPath();
      ctx.roundRect(-10, -16, 20, 32, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#5b7083";
      ctx.fillRect(-5, -21, 10, 6);
    } else if (pl.kind === 1) {
      // Plastic bag blob
      ctx.beginPath();
      ctx.moveTo(-12, -14);
      ctx.lineTo(12, -12);
      ctx.lineTo(16, 12);
      ctx.lineTo(0, 16);
      ctx.lineTo(-15, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Crushed ring/can
      ctx.beginPath();
      ctx.arc(0, 0, pl.r * 0.72, 0, Math.PI * 2);
      ctx.strokeStyle = "#c8d6e5";
      ctx.lineWidth = 6;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPredator(pr) {
    ctx.save();
    ctx.translate(pr.x, pr.y);
    const dir = pr.vx >= 0 ? 1 : -1;

    if (pr.kind === "jelly") {
      // Bioluminescent warning jellyfish
      ctx.fillStyle = "rgba(255, 107, 138, 0.22)";
      ctx.beginPath();
      ctx.arc(0, 0, pr.r + 12, 0, Math.PI * 2);
      ctx.fill();

      // Tentacles
      ctx.strokeStyle = "rgba(255, 130, 160, 0.8)";
      ctx.lineWidth = 3;
      for (let t = -2; t <= 2; t++) {
        ctx.beginPath();
        ctx.moveTo(t * 7, 4);
        ctx.quadraticCurveTo(t * 7 + Math.sin(pr.phase + t) * 9, 20, t * 8, 34);
        ctx.stroke();
      }

      // Dome
      ctx.fillStyle = "#ff6b8a";
      ctx.beginPath();
      ctx.arc(0, 2, pr.r * 0.85, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      // Sleek patrolling shark
      ctx.scale(dir, 1);
      // Tail
      const wag = Math.sin(pr.phase * 2.2) * 8;
      ctx.fillStyle = "#48596e";
      ctx.beginPath();
      ctx.moveTo(-30, 0);
      ctx.lineTo(-50, -16 + wag);
      ctx.lineTo(-42, 0);
      ctx.lineTo(-50, 16 + wag);
      ctx.closePath();
      ctx.fill();

      // Dorsal fin
      ctx.beginPath();
      ctx.moveTo(-6, -15);
      ctx.lineTo(6, -34);
      ctx.lineTo(14, -14);
      ctx.closePath();
      ctx.fill();

      // Body
      ctx.fillStyle = "#5c7088";
      ctx.beginPath();
      ctx.ellipse(0, 0, 38, 17, 0, 0, Math.PI * 2);
      ctx.fill();

      // Belly
      ctx.fillStyle = "#b8cad9";
      ctx.beginPath();
      ctx.ellipse(2, 6, 30, 9, 0, 0, Math.PI);
      ctx.fill();

      // Fierce eye
      ctx.fillStyle = "#ff5f5f";
      ctx.beginPath();
      ctx.arc(20, -4, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#08141e";
      ctx.beginPath();
      ctx.arc(21, -4, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPlayer() {
    const stage = STAGES[stageIndex];
    const r = stage.radius;

    // Invulnerability blink
    if (player.invulnTimer > 0 && Math.floor(player.invulnTimer * 12) % 2 === 0) {
      return;
    }

    ctx.save();
    ctx.translate(player.x, player.y);

    // Bubble dash shield ring
    if (player.dashTimer > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, r + 15, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(56, 249, 215, 0.22)";
      ctx.fill();
      ctx.strokeStyle = "#38f9d7";
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    ctx.scale(player.facing, 1);
    ctx.rotate(player.angle);

    const wag = Math.sin(player.tailPhase) * (r * 0.28);

    // Tail fin
    ctx.fillStyle = stage.fin;
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, 0);
    ctx.lineTo(-r * 1.6, -r * 0.68 + wag);
    ctx.lineTo(-r * 1.38, 0);
    ctx.lineTo(-r * 1.6, r * 0.68 + wag);
    ctx.closePath();
    ctx.fill();

    // Top fin
    ctx.fillStyle = stage.fin;
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, -r * 0.6);
    ctx.quadraticCurveTo(0, -r * 1.28, r * 0.45, -r * 0.55);
    ctx.closePath();
    ctx.fill();

    // Body
    ctx.fillStyle = stage.body;
    ctx.beginPath();
    if (stageIndex === 3) {
      // Manta guardian wings
      ctx.moveTo(r * 1.05, 0);
      ctx.quadraticCurveTo(0, -r * 1.15, -r * 1.05, 0);
      ctx.quadraticCurveTo(0, r * 1.15, r * 1.05, 0);
    } else {
      ctx.ellipse(0, 0, r * 1.08, r * 0.72, 0, 0, Math.PI * 2);
    }
    ctx.fill();

    // Signature stripe
    ctx.save();
    ctx.clip();
    ctx.fillStyle = stage.stripe;
    ctx.fillRect(-r * 0.16, -r, r * 0.28, r * 2);
    ctx.restore();

    // Friendly glowing eye
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(r * 0.48, -r * 0.18, r * 0.22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#082032";
    ctx.beginPath();
    ctx.arc(r * 0.54, -r * 0.18, r * 0.11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(r * 0.58, -r * 0.23, r * 0.04, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function render(timeSec) {
    ctx.save();
    if (screenShake > 0) {
      ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
    }

    drawBackground(timeSec);
    drawReefAndKelp(timeSec);

    for (const p of planktonList) drawPlankton(p, timeSec);
    for (const pearl of pearlList) drawPearl(pearl);
    for (const pl of plasticList) drawPlastic(pl);
    for (const pr of predatorList) drawPredator(pr);

    drawPlayer();

    // Particles
    for (const pt of particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating score popups
    ctx.textAlign = "center";
    ctx.font = "700 18px 'Segoe UI', system-ui, sans-serif";
    for (const ft of floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  // Main loop
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    render(now / 1000);
    requestAnimationFrame(loop);
  }

  // Coordinate mapping for mouse/touch
  function mapPointer(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * W;
    pointer.y = ((clientY - rect.top) / rect.height) * H;
    pointer.active = true;
  }

  canvas.addEventListener("pointermove", (e) => {
    if (mode === "playing") mapPointer(e.clientX, e.clientY);
  });

  canvas.addEventListener("pointerdown", (e) => {
    sfx.unlock();
    if (mode === "playing") {
      mapPointer(e.clientX, e.clientY);
      triggerDash();
    }
  });

  window.addEventListener("keydown", (e) => {
    const controlKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"];
    if (controlKeys.includes(e.code) && mode === "playing") {
      e.preventDefault();
    }
    if (e.code === "Space" && mode === "playing") {
      triggerDash();
    }
    if (e.code === "KeyP" && (mode === "playing" || mode === "paused")) {
      togglePause();
    }
    keys.add(e.code);
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  startBtn.addEventListener("click", startGame);
  resumeBtn.addEventListener("click", togglePause);
  pauseBtn.addEventListener("click", togglePause);
  restartBtn.addEventListener("click", startGame);

  soundToggle.addEventListener("click", () => {
    sfx.unlock();
    sfx.enabled = !sfx.enabled;
    soundToggle.textContent = sfx.enabled ? "🔊" : "🔇";
  });

  initEnvironment();
  resetGame();
  requestAnimationFrame(loop);
})();
