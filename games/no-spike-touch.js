/* No Spike Touch v2.2
   Original-inspired fixed-step 2D engine.

   CLASSIC MODE:
   - Independent random spike generation.
   - No automatic safe passage around the bird.
   - Browser cryptographic randomness.
   - Randomized spike density.
   - Progressive speed and difficulty.

   CAVE MODE:
   - Pure black darkness.
   - Directional upgradable 100–220 px flashlight.
   - No ambient illumination.

   Original sounds, custom skins and records retained.
*/

(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const canvas = $('#game');

  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  const W = 360;
  const H = 600;
  const R = 11;
  const STEP = 1 / 120;

  const CFG = Object.freeze({
    classicStart: 270,
    classicMax: 630,
    classicGain: 4.2,

    caveStart: 282,
    caveMax: 570,
    caveGain: 0.40,

    scrollStart: 142,
    scrollMax: 340,
    scrollGain: 0.42,

    gravity: 1000,
    flap: -335,
    terminal: 560,

    lightRange: 100,
    lightLevel: 1,

    spikeDepth: 24,
    spikeHalf: 17,
    edge: 32,
    wall: 10
  });

  // LOCAL STORAGE

  const key = 'msh.noSpikeTouch.';

  const get = (k, d) => {
    try {
      return localStorage.getItem(key + k) ?? d;
    } catch {
      return d;
    }
  };

  const set = (k, v) => {
    try {
      localStorage.setItem(key + k, String(v));
    } catch {}
  };

  const clamp = (x, a, b) =>
    Math.max(a, Math.min(b, x));

  // Remove obsolete collectible data.
  // Preserve existing scores and settings.

  try {
    localStorage.removeItem(key + 'diamonds');
    localStorage.removeItem(key + 'candy');
    localStorage.removeItem(key + 'candies');
  } catch {}

  const mode = $('#mode');
  const skin = $('#skin');
  const sound = $('#sound');
  const volume = $('#volume');

  mode.value = get('mode', 'classic');

  if (!mode.value) {
    mode.value = 'classic';
  }

  skin.value = get('skin', '0');

  if (!skin.value) {
    skin.value = '0';
  }

  sound.checked =
    get('sound', 'true') === 'true';

  volume.value = get('volume', '65');

  // ORIGINAL GAME AUDIO

  const audio = {};

  for (const n of [
    'jump',
    'point',
    'dead',
    'button'
  ]) {
    const a = new Audio(
      'assets/no-spike-touch/audio/' +
      n +
      '.ogg'
    );

    a.preload = 'auto';
    audio[n] = a;
  }

  function play(n) {
    if (!sound.checked || !audio[n]) return;

    const a = audio[n].cloneNode();

    a.volume = Number(volume.value) / 100;

    a.play().catch(() => {});
  }

  // EXISTING CUSTOM SKINS

  const colors = [
    '#ed718c', // Classic Pink
    '#55a6e9', // Blue Bird
    '#e9bd43', // Yellow Bird
    '#66ba75', // Green Bird
    '#303b4b', // Penguin
    '#a57b59', // Owl
    '#4fbf77', // Parrot
    '#303035', // Black Bird
    ...MSHCosmetics.colors.slice(8,20)
  ];

  const palettes = [
    ['#e8e1d6', '#72675e'],
    ['#d8e6ed', '#52768a'],
    ['#e7d9ec', '#795b86'],
    ['#e4e9cf', '#77824e'],
    ['#f0d8c8', '#965f4c'],
    ['#cfe6e0', '#477e76']
  ];

  // GAME STATE

  let state = 'ready';
  let runMode = mode.value;

  let score = 0;
  let distance = 0;

  let bird;
  let spikes = [];

  let death = 0;
  let elapsed = 0;
  let caveNext = 0;
  let phase = 0;

  const shownMode = () => runMode;

  const isCave = () =>
    shownMode() === 'cave';

  const rec = k =>
    runMode + '.' + k;
  const cloud = window.MSHCloud;
  const scoreKey = () => 'no-spike-touch-' + runMode;
  let scoreRunOwner = cloud.snapshot().user?.uid;
  let scoreRunId = cloud.newRunId();
  const refreshRecent = cloud.mountRecentScores(scoreKey);
  cloud.watchBestScores(() => { $('#best').textContent = Math.max(score, cloud.bestScore(scoreKey())); });

  function ui() {
    $('#score').textContent = score;

    refreshRecent();

    $('#best').textContent =
      Math.max(
        score,
        cloud.bestScore(scoreKey())
      );

    $('#light').hidden = !isCave();
    $('#light').textContent = 'Cave flashlight: Level ' + MSHCosmetics.light() + ' · ' + Math.round(100 + (MSHCosmetics.light()-1)*120/9) + ' px';

    // Prevent changing mode while playing.
    // Also lock the mode during death animation.

    mode.disabled =
      state === 'running' ||
      state === 'dying';
  }

  function save() {
    set(rec('recent'), score);

    if (scoreRunOwner && scoreRunOwner === cloud.snapshot().user?.uid) {
      cloud.recordBestScore(scoreKey(), score);
      cloud.recordRecentScore(scoreKey(), score, scoreRunOwner, scoreRunId);
      void cloud.flushBestScores();
    }
  }

  // POLYGON RENDERER

  function poly(points, color) {
    ctx.fillStyle = color;
    ctx.beginPath();

    points.forEach(([x, y], i) =>
      i
        ? ctx.lineTo(x, y)
        : ctx.moveTo(x, y)
    );

    ctx.closePath();
    ctx.fill();
  }

  // PERMANENT CEILING AND FLOOR SPIKES

  const edgeTriangles = [];

  for (let x = 0; x < W; x += 40) {
    edgeTriangles.push(
      [
        [x, CFG.edge],
        [x + 20, CFG.edge + 21],
        [x + 40, CFG.edge]
      ],
      [
        [x, H - CFG.edge],
        [x + 20, H - CFG.edge - 21],
        [x + 40, H - CFG.edge]
      ]
    );
  }

  function spikeTriangle(s) {
    const x = s.side === 1
      ? W - CFG.wall
      : CFG.wall;

    const d = s.depth * s.amount;

    return [
      [x, s.y - s.half],
      [x - s.side * d, s.y],
      [x, s.y + s.half]
    ];
  }

  // CIRCLE-TO-TRIANGLE COLLISION ENGINE

  function hits(px, py, t) {
    const signs = t.map((a, i) => {
      const b = t[(i + 1) % 3];

      return (
        (b[0] - a[0]) * (py - a[1]) -
        (b[1] - a[1]) * (px - a[0])
      );
    });

    if (
      signs.every(v => v >= 0) ||
      signs.every(v => v <= 0)
    ) {
      return true;
    }

    return t.some((a, i) => {
      const b = t[(i + 1) % 3];

      const dx = b[0] - a[0];
      const dy = b[1] - a[1];

      const f = clamp(
        (
          (px - a[0]) * dx +
          (py - a[1]) * dy
        ) / (dx * dx + dy * dy || 1),
        0,
        1
      );

      return Math.hypot(
        px - a[0] - f * dx,
        py - a[1] - f * dy
      ) <= R;
    });
  }

  // ========================================
  // VERSION 2.2
  // INDEPENDENT RANDOM SPIKE GENERATION
  // ========================================

  const CLASSIC_SLOTS = 13;

  const randomWord = new Uint32Array(1);

  // Cryptographic browser randomness.
  // Rejection sampling prevents modulo bias.

  function randomInt(n) {
    if (n <= 1) return 0;

    if (
      globalThis.crypto &&
      typeof globalThis.crypto.getRandomValues
        === 'function'
    ) {
      const limit =
        Math.floor(4294967296 / n) * n;

      do {
        globalThis.crypto.getRandomValues(
          randomWord
        );
      } while (randomWord[0] >= limit);

      return randomWord[0] % n;
    }

    // Compatibility fallback.

    return Math.floor(Math.random() * n);
  }

  // PRECOMPUTE RANDOM SPIKE PATTERNS
  //
  // 13 slots = 8192 possible binary layouts.
  //
  // Each valid pattern must contain at least
  // two consecutive empty slots somewhere
  // on the incoming wall.
  //
  // IMPORTANT:
  // The safe opening is NOT based on bird.y.
  //
  // Patterns are grouped by spike count,
  // allowing unbiased sampling within
  // each selected density.

  const classicMasks = Array.from(
    { length: CLASSIC_SLOTS + 1 },
    () => []
  );

  for (
    let mask = 0;
    mask < (1 << CLASSIC_SLOTS);
    mask++
  ) {
    let count = 0;
    let openPair = false;

    for (let i = 0; i < CLASSIC_SLOTS; i++) {
      if (mask & (1 << i)) {
        count++;
      } else if (
        i + 1 < CLASSIC_SLOTS &&
        !(mask & (1 << (i + 1)))
      ) {
        openPair = true;
      }
    }

    if (openPair) {
      classicMasks[count].push(mask);
    }
  }

  // CLASSIC SPIKE GENERATOR
  //
  // No bird-height assistance.
  // No predetermined safe middle section.
  // No fixed spike count at each score.
  //
  // Any eligible slot can contain a spike.

  function classicSpikes(side) {

    // Retract existing spikes.

    for (const s of spikes) {
      s.target = 0;
    }

    // First wall always has two. Each five-point band increases density.
    const min = Math.min(6, 2 + Math.floor(score / 5));
    const max = Math.min(7, min + 1);
    const n = score === 0 ? 2 : min + randomInt(max - min + 1);

    // Select an eligible pattern uniformly.

    const pool = classicMasks[n];

    const mask =
      pool[randomInt(pool.length)];

    // Spawn spikes on the incoming wall.

    for (let i = 0; i < CLASSIC_SLOTS; i++) {

      if (!(mask & (1 << i))) {
        continue;
      }

      spikes.push({
        side,

        y: 72 + i * 38,

        depth: CFG.spikeDepth,
        half: CFG.spikeHalf,

        amount: 0,
        target: 1
      });
    }
  }

  // CAVE MODE SPIKE GENERATOR
  // Unchanged from v2.1.

  function caveRow(y) {
    const side =
      Math.random() < 0.5 ? -1 : 1;

    const deep = clamp(
      23 + distance * 0.014,
      23,
      44
    );

    spikes.push({
      side,
      y,
      depth: deep,
      half: 18 + Math.random() * 5,
      amount: 1,
      target: 1
    });

    if (
      distance > 160 &&
      Math.random() <
        Math.min(0.50, distance / 1500)
    ) {
      spikes.push({
        side: -side,
        y: y + 28,
        depth: deep * 0.8,
        half: 17,
        amount: 1,
        target: 1
      });
    }
  }

  // RESET GAME

  function reset() {
    scoreRunOwner = cloud.snapshot().user?.uid;
    scoreRunId = cloud.newRunId();
    state = 'ready';
    runMode = mode.value;

    score = 0;
    distance = 0;

    death = 0;
    elapsed = 0;
    phase = 0;

    bird = {
      x: W / 2,
      y: H * 0.48,

      dir: 1,
      vy: 0,
      angle: 0,
      wing: 0
    };

    spikes = [];
    caveNext = 0;

    if (isCave()) {
      for (const y of [
        100,
        185,
        405,
        510,
        600,
        690
      ]) {
        caveRow(y);
      }

      caveNext = 790;

    } else {

      // New independent random pattern
      // at the beginning of every game.

      classicSpikes(1);
    }

    ui();

    $('#overlay').hidden = false;

    $('#status').textContent =
      'No Spike Touch';

    $('#hint').textContent = isCave()
      ? 'Descend through the cave. Tap to flap.'
      : 'Tap to flap and avoid the spikes.';

    $('#start').textContent = 'Play';

    draw();
  }

  // FLAP

  function flap() {
    bird.vy = CFG.flap;
    bird.wing = 1;

    play('jump');
  }

  // START GAME

  function begin() {
    if (
      state === 'dying' ||
      state === 'running'
    ) {
      return;
    }

    if (state === 'over') {
      reset();
    }

    state = 'running';
    runMode = mode.value;

    ui();

    $('#overlay').hidden = true;

    flap();
  }

  // DEATH

  function die() {
    if (state !== 'running') return;

    state = 'dying';
    death = 0;

    save();
    ui();

    play('dead');
  }

  // GAME OVER

  function finish() {
    state = 'over';

    ui();

    $('#status').textContent = 'Game Over';

    $('#hint').textContent = isCave()
      ? `Distance: ${score} m`
      : `Score: ${score}`;

    $('#start').textContent =
      'Play Again';

    $('#overlay').hidden = false;
  }

  function action() {
    if (state === 'running') {
      flap();
    } else if (state !== 'dying') {
      begin();
    }
  }

  // PROGRESSIVE SPEED

  function speed() {
    return isCave()
      ? Math.min(
          CFG.caveMax,
          CFG.caveStart +
          score * CFG.caveGain
        )
      : Math.min(
          CFG.classicMax,
          CFG.classicStart +
          score * CFG.classicGain
        );
  }

  // ========================================
  // FIXED-STEP PHYSICS ENGINE
  // ========================================

  function tick(dt) {

    // READY STATE

    if (state === 'ready') {
      for (const s of spikes) {
        s.amount = Math.min(
          1,
          s.amount + dt * 7
        );
      }

      return;
    }

    // DEATH ANIMATION

    if (state === 'dying') {
      death += dt;

      bird.angle += dt * 7;

      bird.y = Math.min(
        H - 12,
        bird.y + dt * 85
      );

      if (death >= 0.48) {
        finish();
      }

      return;
    }

    if (state !== 'running') return;

    elapsed += dt;

    bird.wing = Math.max(
      0,
      bird.wing - dt * 4
    );

    let scroll = 0;

    // CAVE SCROLLING

    if (isCave()) {
      scroll = Math.min(
        CFG.scrollMax,
        CFG.scrollStart +
        score * CFG.scrollGain
      );

      distance += scroll * dt / 10;

      const old = score;

      score = Math.floor(distance);

      if (old !== score) {
        ui();
      }

      for (const s of spikes) {
        s.y -= scroll * dt;
      }

      caveNext -= scroll * dt;

      spikes = spikes.filter(
        s => s.y > -55
      );

      while (caveNext < H + 160) {
        caveRow(caveNext);

        caveNext +=
          Math.max(
            48,
            102 - score * 0.08
          ) +
          Math.random() * 25;
      }
    }

    // ANIMATED SPIKE APPEARANCE

    for (const s of spikes) {
      s.amount = clamp(
        s.amount +
        Math.sign(s.target - s.amount) *
        Math.min(
          Math.abs(s.target - s.amount),
          dt * 7
        ),
        0,
        1
      );
    }

    // Remove fully retracted spikes.

    spikes = spikes.filter(
      s => s.target || s.amount > 0
    );

    // VERTICAL GRAVITY

    bird.vy = Math.min(
      CFG.terminal,
      bird.vy + CFG.gravity * dt
    );

    bird.y += (
      bird.vy -
      (isCave() ? scroll * 0.65 : 0)
    ) * dt;

    // HORIZONTAL MOVEMENT

    bird.x +=
      bird.dir * speed() * dt;

    // BIRD ROTATION

    bird.angle += (
      clamp(
        bird.vy / 600,
        -0.42,
        0.65
      ) -
      bird.angle
    ) * Math.min(1, dt * 12);

    // CEILING AND FLOOR COLLISIONS

    if (
      bird.y - R <= CFG.edge ||
      bird.y + R >= H - CFG.edge
    ) {
      die();
      return;
    }

    for (const t of edgeTriangles) {
      if (hits(bird.x, bird.y, t)) {
        die();
        return;
      }
    }

    // SIDE SPIKE COLLISIONS
    //
    // Cave spikes retain collisions even
    // when hidden outside the flashlight.

    for (const s of spikes) {
      if (
        s.amount > 0.04 &&
        hits(
          bird.x,
          bird.y,
          spikeTriangle(s)
        )
      ) {
        die();
        return;
      }
    }

    // SAFE WALL BOUNCE

    const left = CFG.wall + R;

    const right =
      W - CFG.wall - R;

    if (
      bird.x <= left ||
      bird.x >= right
    ) {
      bird.x = clamp(
        bird.x,
        left,
        right
      );

      // Reverse direction immediately.

      bird.dir *= -1;

      play('point');

      if (!isCave()) {

        score++;

        // VERSION 2.2
        //
        // Randomize the incoming wall.
        // No protection based on the bird's
        // current vertical position.

        classicSpikes(bird.dir);

        ui();
      }
    }

    // SMOOTH COLOR TRANSITIONS

    phase += (
      score / 18 - phase
    ) * Math.min(1, dt * 2);
  }

  // ========================================
  // CUSTOM BIRD RENDERER
  // ========================================

  function drawBird() {
    ctx.save();

    ctx.translate(
      bird.x,
      bird.y
    );

    ctx.scale(
      bird.dir,
      1
    );

    ctx.rotate(
      bird.angle
    );

    const k = +skin.value || 0;

    // BODY

    ctx.fillStyle =
      colors[k] || colors[0];

    ctx.beginPath();

    ctx.ellipse(
      0,
      0,
      14,
      11,
      0,
      0,
      Math.PI * 2
    );

    ctx.fill();

    if (k >= 8) {
      ctx.fillStyle = "rgba(255,255,255,.42)";
      ctx.beginPath();
      ctx.ellipse(-2, -4, 6, 2, -.4, 0, Math.PI*2);
      ctx.fill();
    }

    // ANIMATED WING

    ctx.fillStyle = 'rgba(0,0,0,.18)';

    ctx.beginPath();

    ctx.ellipse(
      -6,
      4,
      7,
      4,
      Math.sin(elapsed * 19) * 0.55 -
        bird.wing * 0.8,
      0,
      Math.PI * 2
    );

    ctx.fill();

    // PENGUIN AND OWL CHEST

    if (k === 4 || k === 5) {
      ctx.fillStyle = '#f9f2e3';

      ctx.beginPath();

      ctx.ellipse(
        1,
        6,
        7,
        5,
        0,
        0,
        Math.PI * 2
      );

      ctx.fill();
    }

    // EYE

    ctx.fillStyle = '#fff';

    ctx.beginPath();

    ctx.arc(
      6,
      -4,
      5,
      0,
      Math.PI * 2
    );

    ctx.fill();

    ctx.fillStyle = '#222';

    ctx.beginPath();

    ctx.arc(
      8,
      -4,
      2,
      0,
      Math.PI * 2
    );

    ctx.fill();

    // BEAK

    poly(
      [
        [12, -2],
        [21, 3],
        [12, 6]
      ],
      '#f1ba45'
    );

    // CAVE MINER HELMET

    if (isCave()) {
      ctx.fillStyle = '#efaa19';

      ctx.beginPath();

      ctx.ellipse(
        0,
        -9,
        13,
        8,
        0,
        Math.PI,
        Math.PI * 2
      );

      ctx.fill();

      ctx.fillRect(
        -13,
        -10,
        27,
        4
      );

      ctx.fillStyle = '#ffe28a';

      ctx.fillRect(
        9,
        -13,
        5,
        5
      );
    }

    ctx.restore();
  }

  // ========================================
  // CAVE GEOMETRY
  // ========================================

  function caveGeometry() {

    // This function is called exclusively
    // inside the flashlight clipping region.

    const c = '#91602a';

    ctx.fillStyle = c;

    ctx.fillRect(
      0,
      0,
      W,
      CFG.edge
    );

    ctx.fillRect(
      0,
      H - CFG.edge,
      W,
      CFG.edge
    );

    ctx.fillRect(
      0,
      0,
      CFG.wall,
      H
    );

    ctx.fillRect(
      W - CFG.wall,
      0,
      CFG.wall,
      H
    );

    for (const t of edgeTriangles) {
      poly(t, c);
    }

    for (const s of spikes) {
      if (s.amount > 0.01) {
        poly(
          spikeTriangle(s),
          c
        );
      }
    }
  }

  // DIRECTIONAL FLASHLIGHT
  //
  // Fixed horizontal range: 110 px.
  // No ambient glow.
  // No circular lighting.
  // No visible geometry outside the beam.

  function beam() {
    const originX =
      bird.x + bird.dir * 11;

    const originY =
      bird.y - 10;

    const endX =
      originX +
      bird.dir * Math.round(CFG.lightRange + (MSHCosmetics.light()-1)*120/9);

    const cone = [
      [originX, originY],
      [endX, originY - 78],
      [endX, originY + 8]
    ];

    ctx.save();

    // Clip all illumination and cave art.

    ctx.beginPath();

    cone.forEach(([x, y], i) =>
      i
        ? ctx.lineTo(x, y)
        : ctx.moveTo(x, y)
    );

    ctx.closePath();
    ctx.clip();

    const g = ctx.createLinearGradient(
      originX,
      originY,
      endX,
      originY
    );

    g.addColorStop(0, '#ffc119');

    g.addColorStop(
      0.45,
      '#bd820c'
    );

    g.addColorStop(1, '#523707');

    ctx.fillStyle = g;

    ctx.fillRect(
      0,
      0,
      W,
      H
    );

    caveGeometry();

    ctx.restore();
  }

  // ========================================
  // MAIN RENDERER
  // ========================================

  function draw() {

    if (isCave()) {

      // PURE BLACK CAVE BACKGROUND

      ctx.fillStyle = '#000000';

      ctx.fillRect(
        0,
        0,
        W,
        H
      );

      // Reveal geometry exclusively
      // inside the flashlight cone.

      beam();

    } else {

      // CLASSIC BACKGROUND COLOR

      const idx =
        Math.floor(phase) %
        palettes.length;

      const p =
        palettes[idx];

      const next =
        palettes[
          (idx + 1) %
          palettes.length
        ];

      const t =
        phase - Math.floor(phase);

      const blend = (a, b) => {
        const c = [1, 3, 5].map(i =>
          Math.round(
            parseInt(
              a.slice(i, i + 2),
              16
            ) * (1 - t) +
            parseInt(
              b.slice(i, i + 2),
              16
            ) * t
          )
        );

        return `rgb(${c.join(',')})`;
      };

      const bg = blend(
        p[0],
        next[0]
      );

      const fg = blend(
        p[1],
        next[1]
      );

      // BACKGROUND

      ctx.fillStyle = bg;

      ctx.fillRect(
        0,
        0,
        W,
        H
      );

      // WALLS

      ctx.fillStyle = fg;

      ctx.fillRect(
        0,
        0,
        W,
        CFG.edge
      );

      ctx.fillRect(
        0,
        H - CFG.edge,
        W,
        CFG.edge
      );

      ctx.fillRect(
        0,
        0,
        CFG.wall,
        H
      );

      ctx.fillRect(
        W - CFG.wall,
        0,
        CFG.wall,
        H
      );

      // CEILING AND FLOOR SPIKES

      for (const tri of edgeTriangles) {
        poly(
          tri,
          fg
        );
      }

      // RANDOMIZED SIDE SPIKES

      for (const s of spikes) {
        if (s.amount > 0.01) {
          poly(
            spikeTriangle(s),
            fg
          );
        }
      }
    }

    // DRAW BIRD

    drawBird();

    // TOP-CENTER SCORE

    ctx.font =
      '700 36px Rubik,Arial,sans-serif';

    ctx.textAlign = 'center';
    ctx.lineWidth = 3;

    ctx.strokeStyle = isCave()
      ? '#000000'
      : '#0003';

    const label = isCave()
      ? score + ' m'
      : String(score);

    ctx.strokeText(
      label,
      W / 2,
      28
    );

    ctx.fillStyle = '#fff';

    ctx.fillText(
      label,
      W / 2,
      28
    );
  }

  // ========================================
  // SETTINGS AND MODE PROTECTION
  // ========================================

  mode.addEventListener('change', () => {

    if (
      state === 'running' ||
      state === 'dying'
    ) {
      mode.value = runMode;
      return;
    }

    set(
      'mode',
      mode.value
    );

    play('button');

    reset();
  });

  skin.addEventListener('change', () => {
    set(
      'skin',
      skin.value
    );

    draw();
  });

  sound.addEventListener('change', () => {
    set(
      'sound',
      sound.checked
    );
  });

  volume.addEventListener('input', () => {
    set(
      'volume',
      volume.value
    );
  });

  // START BUTTON

  $('#start').addEventListener(
    'click',
    begin
  );

  // RESTART BUTTON

  $('#restart').addEventListener(
    'click',
    () => {
      if (state === 'running') {
        save();
      }

      play('button');

      reset();
    }
  );

  // MOUSE AND TOUCH CONTROLS

  canvas.addEventListener(
    'pointerdown',
    e => {
      e.preventDefault();

      action();
    }
  );

  // KEYBOARD CONTROLS

  document.addEventListener(
    'keydown',
    e => {
      if (document.activeElement?.closest('.msh-skins')) return;
      if (
        e.code === 'Space' &&
        !e.repeat &&
        !$('#game-content').hidden &&
        !/INPUT|SELECT|BUTTON|TEXTAREA/.test(
          e.target.tagName
        )
      ) {
        e.preventDefault();

        action();
      }
    }
  );

  // ========================================
  // 120 HZ FIXED-STEP GAME LOOP
  // ========================================

  let last = 0;
  let acc = 0;

  function loop(t) {
    if (!last) {
      last = t;
    }

    acc += Math.min(
      (t - last) / 1000,
      0.06
    );

    last = t;

    if (
      document.hidden ||
      $('#game-content').hidden
    ) {
      acc = 0;
    }

    while (acc >= STEP) {
      tick(STEP);

      acc -= STEP;
    }

    draw();

    requestAnimationFrame(loop);
  }

  // READ-ONLY DEBUG INFORMATION

  window.NoSpikeTouchDebug = Object.freeze({
    snapshot: () => ({
      state,

      mode: runMode,

      score,

      speed: speed(),

      bird: {
        ...bird
      },

      spikes: spikes.length,

      range: Math.round(CFG.lightRange + (MSHCosmetics.light()-1)*120/9),

      locked: mode.disabled
    })
  });

  // INITIALIZE

  reset();

  requestAnimationFrame(loop);

})();