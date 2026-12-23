(async () => {
  "use strict";

  // ==================================================
  // MUSIC SESSION HUB - FLAPPY DUNK
  // MATTER PHYSICS v5.0
  // Unity-inspired rigid-body physics.
  // Based on Rim Lock v4.0.
  // ==================================================

  const $ = selector => document.querySelector(selector);
  const canvas = $("#game");

  if (!canvas) return;

  // ==================================================
  // AUTOMATIC PHYSICS ENGINE LOADER
  // ==================================================

  async function loadMatter() {
    if (window.Matter) return window.Matter;

    const sources = [
      "https://cdn.jsdelivr.net/npm/matter-js@0.20.0/build/matter.min.js",
      "https://unpkg.com/matter-js@0.20.0/build/matter.min.js"
    ];

    for (const src of sources) {
      try {
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");

          script.src = src;
          script.async = true;

          script.onload = resolve;

          script.onerror = () => {
            script.remove();
            reject(new Error("Matter.js loading failed"));
          };

          document.head.appendChild(script);
        });

        if (window.Matter) return window.Matter;

      } catch (error) {
        console.warn("[Flappy Dunk]", error);
      }
    }

    throw new Error("Unable to load Matter.js");
  }

  let Matter;

  try {
    Matter = await loadMatter();
  } catch (error) {
    $("#status").textContent = "Physics Engine Error";

    $("#hint").textContent =
      "Unable to load the physics engine. Please reload.";

    $("#start").textContent = "Reload";

    $("#start").addEventListener("click", () => {
      location.reload();
    });

    $("#overlay").hidden = false;

    console.error(error);

    return;
  }

  const {
    Engine,
    Bodies,
    Body,
    Composite,
    Events
  } = Matter;

  console.info("[Flappy Dunk] Matter Physics v5.0");

  const ctx = canvas.getContext("2d");

  const W = 360;
  const H = 600;
  const R = 16;
  const TAU = Math.PI * 2;
  const STEP = 1000 / 60;
  const ROOT = "assets/flappy-dunk/";

  // ==================================================
  // ORIGINAL v4.0 CONFIGURATION
  // ==================================================

  const CFG = {
    scrollStart: 1.65,
    scrollMax: 2.65,
    scrollIncrease: 0.005,

    gravity: 0.23,
    flap: -5.3,
    maxFall: 7.5,

    hoopStart: 45,
    hoopMin: 25,
    hoopShrink: 0.20,

    rimRadius: 7.5,
    rimScale: 1.06,
    rimY: 1.5,

    undersideNormal: 0.45,

    recoveryFlapVX: 2.35,
    recoveryDrag: 0.99,

    resumeRate: 0.10,

    restitution: 0.42,
    friction: 0.10,

    horizontalDrag: 0.93,
    centerReturn: 0.012,

    substeps: 8,
    contactCooldown: 7,

    positionIterations: 12,
    velocityIterations: 10,

    collisionSlop: 0.01
  };

  const clamp = (v, a, b) =>
    Math.max(a, Math.min(b, v));

  const random = (a, b) =>
    a + Math.random() * (b - a);

  // ==================================================
  // LOCAL STORAGE
  // ==================================================

  function get(key, fallback) {
    try {
      return localStorage.getItem(
        "msh.dunk." + key
      ) ?? fallback;
    } catch (_) {
      return fallback;
    }
  }

  function set(key, value) {
    try {
      localStorage.setItem(
        "msh.dunk." + key,
        String(value)
      );
    } catch (_) {}
  }

  // ==================================================
  // AUDIO ASSETS
  // ==================================================

  const clips = {};

  for (const name of [
    "flap",
    "pass",
    "bounce",
    "crash",
    "x2",
    "x3",
    "x4",
    "BuildUp_Explosion_07",
    "newBestScore"
  ]) {
    clips[name] = new Audio(
      ROOT + "audio/" + name + ".ogg"
    );

    clips[name].preload = "auto";
  }

  function sound(name) {
    if (!$("#sound")?.checked || !clips[name]) {
      return;
    }

    try {
      const audio = clips[name].cloneNode(true);

      audio.volume = clamp(
        Number($("#volume").value) / 100,
        0,
        1
      );

      audio.play().catch(() => {});
    } catch (_) {}
  }

  // ==================================================
  // SETTINGS
  // ==================================================

  for (const id of [
    "ball",
    "background",
    "volume"
  ]) {
    const el = $("#" + id);

    if (!el) continue;

    const value = get(id, el.value);

    if (
      id === "volume" ||
      [...el.options].some(o => o.value === value)
    ) {
      el.value = value;
    }

    el.addEventListener(
      id === "volume" ? "input" : "change",
      () => set(id, el.value)
    );
  }

  $("#sound").checked =
    get("sound", "true") === "true";

  $("#sound").addEventListener("change", e => {
    set("sound", e.target.checked);
  });

  // Account-owned cloud best score, with a per-account local backup.
  // The Premium gate loads this script only after cloud initialization.
  const cloud = window.MSHCloud;
  const scoreKey = "flappy-dunk";
  const scoreAccount = cloud.snapshot().user?.uid;
  const accountBestKey = "best.account." + scoreAccount;
  let scoreRunOwner = null;
  let scoreRunId = cloud.newRunId();

  function validBest(value) {
    const n = Number(value);
    return Number.isSafeInteger(n) && n >= 0 ? n : 0;
  }

  function sameScoreAccount() {
    const account = cloud.snapshot();
    return Boolean(scoreAccount &&
      account.user?.uid === scoreAccount && account.ready);
  }

  function localAccountBest() {
    return validBest(get(accountBestKey, "0"));
  }

  function rememberBest(value) {
    if (!sameScoreAccount()) return;
    set(accountBestKey, Math.max(localAccountBest(), validBest(value)));
  }

  let best = Math.max(cloud.bestScore(scoreKey), localAccountBest());

  // The old browser-only score has no account owner. Ask before migrating
  // it, so another person's high score cannot silently enter this account.
  const legacyBest = validBest(get("best", "0"));
  const legacyOwner = get("best.legacyOwner", "");
  if (sameScoreAccount() && legacyBest > best &&
      (!legacyOwner || legacyOwner === scoreAccount)) {
    if (legacyOwner === scoreAccount || window.confirm(
      "Import your previous Flappy Dunk best score of " + legacyBest +
      " into your currently signed-in Music Session Hub account?"
    )) {
      if (sameScoreAccount()) {
        rememberBest(legacyBest);
        set("best.legacyOwner", scoreAccount);
        best = Math.max(best, legacyBest);
      }
    }
  }

  cloud.watchBestScores(scores => {
    if (!sameScoreAccount()) return;
    best = Math.max(best, validBest(scores[scoreKey]), localAccountBest());
    rememberBest(best);
    $("#best").textContent = best;
  });

  function submitBest(value) {
    if (!sameScoreAccount() || scoreRunOwner !== scoreAccount) return;
    best = Math.max(best, validBest(value), localAccountBest(),
      cloud.bestScore(scoreKey));
    rememberBest(best);
    cloud.recordBestScore(scoreKey, best);
    $("#best").textContent = best;
  }

  // Retry a locally saved record on initial load or reconnection.
  // Firestore's existing transaction keeps the maximum across devices.
  let wasConnected = false;
  cloud.subscribe(account => {
    const connected = sameScoreAccount() && account.connected;
    if (connected && !wasConnected) {
      wasConnected = true;
      if (best > cloud.bestScore(scoreKey)) {
        cloud.recordBestScore(scoreKey, best);
        void cloud.flushBestScores();
      }
    } else if (!connected) {
      wasConnected = false;
    }
  });

  const recentSaved = get("recent", "");

  let recent = recentSaved === ""
    ? null
    : Math.max(0, Number(recentSaved) || 0);

  $("#best").textContent = best;

  const scorePanel = $(".score-panel");

  if (scorePanel && !$("#recent")) {
    const card = document.createElement("div");

    card.innerHTML =
      '<span>Recent</span><strong id="recent">—</strong>';

    scorePanel.insertBefore(
      card,
      $("#best").parentElement
    );
  }

  if (scorePanel) {
    scorePanel.style.gridTemplateColumns =
      "repeat(3, minmax(0, 1fr))";

    scorePanel.style.gap = "8px";

    for (const card of scorePanel.children) {
      card.style.minWidth = "0";
      card.style.padding = "12px 9px";
    }
  }

  cloud.mountRecentScores(scoreKey);

  // ==================================================
  // MATTER.JS PHYSICS ENGINE
  // ==================================================

  const physics = Engine.create({
    enableSleeping: false,

    positionIterations:
      CFG.positionIterations,

    velocityIterations:
      CFG.velocityIterations,

    constraintIterations: 4
  });

  // Preserve original gravity tuning.
  // Gravity is applied explicitly in game units.

  physics.gravity.x = 0;
  physics.gravity.y = 0;
  physics.gravity.scale = 0;

  const CATEGORY = {
    BALL: 0x0001,
    RIM: 0x0002,
    BOUNDARY: 0x0004
  };

  let rigidBall = null;

  const rimBodies = new Map();

  let contacts = [];

  // ==================================================
  // GAME STATE
  // ==================================================

  let state = "ready";

  let ball;
  let hoops;
  let score;
  let passed;
  let streak;
  let meters;

  let frame = 0;
  let last = 0;
  let accumulator = 0;
  let lastSaved = 0;

  let flash = 0;
  let flashText = "";
  let particles = [];

  let newBestPlayed = false;

  let recoveryHoop = null;
  let worldClock = 0;
  let worldDistance = 0;
  let scrollFactor = 1;

  let nextId = 0;
  let deathReason = "";
  let lastCollision = null;

  const target = () =>
    hoops.find(h => !h.passed);

  const locked = () =>
    recoveryHoop !== null;

  // ==================================================
  // CREATE RIGID BALL
  // ==================================================

  function createRigidBall() {
    rigidBall = Bodies.circle(
      ball.x,
      ball.y,
      R,
      {
        label: "FlappyDunkBall",

        restitution: CFG.restitution,

        friction: CFG.friction,

        frictionStatic: CFG.friction,

        frictionAir: 0,

        slop: CFG.collisionSlop,

        density: 0.001,

        collisionFilter: {
          category: CATEGORY.BALL,

          mask:
            CATEGORY.RIM |
            CATEGORY.BOUNDARY
        }
      },
      32
    );

    Body.setVelocity(rigidBall, {
      x: ball.vx,
      y: ball.vy
    });

    Body.setAngle(
      rigidBall,
      ball.rotation
    );

    Body.setAngularVelocity(
      rigidBall,
      ball.spin
    );

    Composite.add(
      physics.world,
      rigidBall
    );
  }

  // ==================================================
  // PHYSICAL PLAYFIELD BOUNDARIES
  // ==================================================

  function createBoundaries() {
    const options = reason => ({
      isStatic: true,

      isSensor: true,

      label: reason,

      collisionFilter: {
        category: CATEGORY.BOUNDARY,
        mask: CATEGORY.BALL
      },

      plugin: {
        boundary: reason
      }
    });

    const boundaries = [
      Bodies.rectangle(
        W / 2,
        -25,
        W + 100,
        50,
        options("ceiling contact")
      ),

      Bodies.rectangle(
        W / 2,
        H - 12 + 25,
        W + 100,
        50,
        options("floor contact")
      ),

      Bodies.rectangle(
        -25,
        H / 2,
        50,
        H + 100,
        options("left boundary contact")
      ),

      Bodies.rectangle(
        W + 25,
        H / 2,
        50,
        H + 100,
        options("right boundary contact")
      )
    ];

    Composite.add(
      physics.world,
      boundaries
    );
  }

  // ==================================================
  // RESET PHYSICS WORLD
  // ==================================================

  function resetPhysics() {
    Composite.clear(
      physics.world,
      false,
      true
    );

    Engine.clear(physics);

    rimBodies.clear();

    contacts = [];

    createRigidBall();

    createBoundaries();
  }

  // ==================================================
  // LOCAL AND WORLD COORDINATES
  // ==================================================

  function local(x, y, hoop) {
    const dx = x - hoop.x;
    const dy = y - hoop.y;

    const c = Math.cos(hoop.angle);
    const s = Math.sin(hoop.angle);

    return {
      x: dx * c + dy * s,
      y: -dx * s + dy * c
    };
  }

  function world(x, y, hoop) {
    const c = Math.cos(hoop.angle);
    const s = Math.sin(hoop.angle);

    return {
      x: hoop.x + x * c - y * s,
      y: hoop.y + x * s + y * c
    };
  }

  function rimAt(
    hoop,
    side,
    previous = false
  ) {
    const h = previous
      ? {
          x: hoop.oldX,
          y: hoop.oldY,
          angle: hoop.angle
        }
      : hoop;

    return world(
      side * hoop.width * CFG.rimScale,
      CFG.rimY,
      h
    );
  }

  // ==================================================
  // CREATE PHYSICAL HOOP COLLIDERS
  // ==================================================

  function createRimBodies(hoop) {
    if (rimBodies.has(hoop.id)) {
      return rimBodies.get(hoop.id);
    }

    const bodies = [-1, 1].map(side => {
      const position = rimAt(hoop, side);

      return Bodies.circle(
        position.x,
        position.y,
        CFG.rimRadius,
        {
          isStatic: true,

          label: "PhysicalHoopRim",

          restitution: CFG.restitution,

          friction: CFG.friction,

          frictionStatic: CFG.friction,

          slop: CFG.collisionSlop,

          collisionFilter: {
            category: CATEGORY.RIM,
            mask: CATEGORY.BALL
          },

          plugin: {
            hoopId: hoop.id,
            side
          }
        },
        24
      );
    });

    rimBodies.set(
      hoop.id,
      bodies
    );

    Composite.add(
      physics.world,
      bodies
    );

    return bodies;
  }

  // ==================================================
  // SYNCHRONIZE MOVING HOOP COLLIDERS
  // ==================================================

  function syncRims() {
    const activeIds = new Set();

    for (const hoop of hoops) {
      if (hoop.passed) continue;

      activeIds.add(hoop.id);

      const bodies = createRimBodies(hoop);

      for (let i = 0; i < bodies.length; i++) {
        const side = i === 0 ? -1 : 1;

        const position = rimAt(
          hoop,
          side
        );

        Body.setPosition(
          bodies[i],
          position,
          true
        );
      }
    }

    for (const [id, bodies] of rimBodies) {
      if (activeIds.has(id)) continue;

      for (const body of bodies) {
        Composite.remove(
          physics.world,
          body
        );
      }

      rimBodies.delete(id);
    }
  }

  // ==================================================
  // PHYSICS COLLISION EVENTS
  // ==================================================

  function collectContacts(event) {
    for (const pair of event.pairs) {
      let other = null;

      if (pair.bodyA === rigidBall) {
        other = pair.bodyB;
      } else if (pair.bodyB === rigidBall) {
        other = pair.bodyA;
      }

      if (!other) continue;

      contacts.push({
        body: other,

        boundary:
          other.plugin?.boundary || null,

        hoopId:
          other.plugin?.hoopId,

        side:
          other.plugin?.side,

        x: other.position.x,

        y: other.position.y,

        depth:
          pair.collision.depth
      });
    }
  }

  Events.on(
    physics,
    "collisionStart",
    collectContacts
  );

  Events.on(
    physics,
    "collisionActive",
    collectContacts
  );

  // ==================================================
  // DEBUG ENGINE
  // ==================================================

  window.flappyDunkDebug = () => ({
    version: "Matter Physics v5.0",

    engine: "Matter.js",

    engineVersion: Matter.version,

    state,

    mode: locked()
      ? "RIM_RECOVERY"
      : "NORMAL",

    recovery: locked(),

    scrollSpeed:
      state === "playing" && !locked()
        ? speed() * scrollFactor
        : 0,

    scrollFactor,
    worldDistance,

    ball: { ...ball },

    hoop: target()
      ? { ...target() }
      : null,

    recoveryHoopId:
      recoveryHoop?.id ?? null,

    rigidBody: rigidBall
      ? {
          x: rigidBall.position.x,
          y: rigidBall.position.y,

          vx: rigidBall.velocity.x,
          vy: rigidBall.velocity.y,

          angle: rigidBall.angle
        }
      : null,

    colliderCount:
      Composite.allBodies(
        physics.world
      ).length,

    lastCollision,

    score,
    streak,
    deathReason
  });

  // ==================================================
  // OVERLAY
  // ==================================================

  function show(title, hint, button) {
    $("#status").textContent = title;

    $("#hint").textContent = hint;

    $("#start").textContent = button;

    $("#overlay").hidden = false;
  }

  // ==================================================
  // RESET
  // ==================================================

  function reset() {
    scoreRunOwner = sameScoreAccount() ? scoreAccount : null;
    scoreRunId = cloud.newRunId();
    state = "ready";

    ball = {
      x: 90,
      y: 245,

      vx: 0,
      vy: 0,

      rotation: 0,
      spin: 0.027
    };

    hoops = [];

    score = 0;
    passed = 0;
    streak = 0;
    meters = 0;

    frame = 0;
    accumulator = 0;
    lastSaved = 0;

    flash = 0;
    flashText = "";
    particles = [];

    newBestPlayed = false;

    recoveryHoop = null;

    worldClock = 0;
    worldDistance = 0;
    scrollFactor = 1;

    nextId = 0;
    deathReason = "";
    lastCollision = null;

    $("#score").textContent = "0";

    set("run", "");

    resetPhysics();

    show(
      "Flappy Dunk",
      "Select Play to start the game.",
      "Play"
    );
  }

  // ==================================================
  // PROGRESSIVE DIFFICULTY
  // ==================================================

  function difficulty() {
    return Math.max(
      passed * 0.85,
      meters / 17
    );
  }

  function speed() {
    return Math.min(
      CFG.scrollMax,

      CFG.scrollStart +
        difficulty() * CFG.scrollIncrease
    );
  }

  function hoopWidth(d) {
    return clamp(
      CFG.hoopStart - d * CFG.hoopShrink,
      CFG.hoopMin,
      CFG.hoopStart
    );
  }

  // ==================================================
  // HOOP GENERATION
  // ==================================================

  function makeHoop(x, y, index) {
    const d = Math.max(
      index,
      difficulty()
    );

    let type = "static";

    if (
      index >= 7 &&
      Math.random() <
        clamp(
          0.16 + (d - 7) * 0.009,
          0.16,
          0.5
        )
    ) {
      type = Math.random() < 0.72
        ? "vertical"
        : "lateral";
    }

    const tiltMax =
      d < 14 ? 0 :
      d < 26 ? 0.16 :
      d < 44 ? 0.35 :
      0.48;

    const angle =
      tiltMax &&
      Math.random() <
        clamp(
          (d - 10) / 60,
          0.15,
          0.72
        )
        ? random(-tiltMax, tiltMax)
        : 0;

    const hoop = {
      id: nextId++,

      x,
      y,

      baseX: x,
      baseY: y,

      oldX: x,
      oldY: y,

      type,
      angle,

      width: hoopWidth(d),

      amp:
        type === "static" ? 0 :
        type === "vertical"
          ? random(20, 35)
          : random(17, 28),

      phase: random(0, TAU),

      freq:
        random(0.018, 0.031) +
        Math.min(d / 8000, 0.008),

      passed: false,
      touched: false,

      lastRimHit: -100
    };

    const offset =
      Math.sin(
        worldClock * hoop.freq +
        hoop.phase
      ) * hoop.amp;

    if (type === "vertical") {
      hoop.y += offset;
    }

    if (type === "lateral") {
      hoop.x += offset;
    }

    hoop.oldX = hoop.x;
    hoop.oldY = hoop.y;

    return hoop;
  }

  // ==================================================
  // START GAME
  // ==================================================

  function startFromButton() {
    if (state === "paused") {
      state = "playing";

      $("#overlay").hidden = true;

      return;
    }

    if (state === "over") {
      reset();
    }

    if (state !== "ready") return;

    state = "playing";

    $("#overlay").hidden = true;

    hoops = [
      makeHoop(265, 315, 0),
      makeHoop(510, 275, 1)
    ];

    syncRims();

    bounce();
  }

  // ==================================================
  // FLAP AND RECOVERY MOVEMENT
  // ==================================================

  function bounce() {
    if (state !== "playing") return;

    ball.vy = CFG.flap;

    if (locked()) {
      const delta =
        recoveryHoop.x - ball.x;

      const desired = clamp(
        delta * 0.12,

        -CFG.recoveryFlapVX,
        CFG.recoveryFlapVX
      );

      ball.vx = clamp(
        ball.vx * 0.25 + desired,
        -4.5,
        4.5
      );
    }

    Body.setVelocity(
      rigidBall,
      {
        x: ball.vx,
        y: ball.vy
      }
    );

    sound("flap");
  }

  // ==================================================
  // GAME OVER
  // ==================================================

  function over(reason = "") {
    if (state !== "playing") return;

    state = "over";

    deathReason = reason;

    recoveryHoop = null;

    scrollFactor = 0;

    // Immediately stop physical movement.

    ball.vx = 0;
    ball.vy = 0;
    ball.spin = 0;

    if (rigidBall) {
      Body.setVelocity(
        rigidBall,
        { x: 0, y: 0 }
      );

      Body.setAngularVelocity(
        rigidBall,
        0
      );

      rigidBall.force.x = 0;
      rigidBall.force.y = 0;
      rigidBall.torque = 0;
    }

    // Save and flush the final record, even if no new record was set here.
    submitBest(score);
    if (sameScoreAccount() && scoreRunOwner === scoreAccount) {
      cloud.recordRecentScore(scoreKey, score, scoreRunOwner, scoreRunId);
      void cloud.flushBestScores();
    }

    recent = score;

    set("recent", recent);
    set("run", "");


    console.info(
      "[Flappy Dunk] Game Over:",
      reason
    );

    sound("crash");

    show(
      "Game Over",
      `Score ${score} · Best ${best}`,
      "Try Again"
    );
  }

  // ==================================================
  // PARTICLES
  // ==================================================

  function puff(
    x,
    y,
    count,
    fiery = false
  ) {
    for (let i = 0; i < count; i++) {
      const life = random(16, 33);

      particles.push({
        x,
        y,

        vx: random(-2.8, 2.8),
        vy: random(-3.3, 1.2),

        life,
        max: life,

        size: random(
          2,
          fiery ? 8 : 5
        ),

        color: fiery
          ? [
              "#ff471b",
              "#ffae15",
              "#ffe95f"
            ][i % 3]
          : [
              "#ffffff",
              "#ffe56a",
              "#ffb470"
            ][i % 3]
      });
    }

    if (particles.length > 180) {
      particles.splice(
        0,
        particles.length - 180
      );
    }
  }

  function updateParticles() {
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;

      p.vy += 0.07;

      p.life--;
    }

    particles = particles.filter(
      p => p.life > 0
    );
  }

  // ==================================================
  // SWEPT CIRCLE COLLISION DETECTION
  // Continuous collision safeguard.
  // ==================================================

  function impactTime(
    x,
    y,
    dx,
    dy,
    radius
  ) {
    const c =
      x * x +
      y * y -
      radius * radius;

    if (c <= 0) return 0;

    const a =
      dx * dx +
      dy * dy;

    if (a < 1e-10) return null;

    const b =
      2 * (x * dx + y * dy);

    if (b >= 0) return null;

    const disc =
      b * b - 4 * a * c;

    if (disc < 0) return null;

    const t =
      (-b - Math.sqrt(disc)) /
      (2 * a);

    return t >= 0 && t <= 1
      ? t
      : null;
  }

  // ==================================================
  // RIM LOCK
  // ==================================================

  function engageRimLock(
    hoop,
    side
  ) {
    const wasLocked = locked();

    hoop.touched = true;

    recoveryHoop = hoop;

    scrollFactor = 0;

    streak = 0;

    if (!wasLocked) {
      console.info(
        "[Flappy Dunk] PHYSICAL RIM LOCK:",
        side === -1
          ? "LEFT"
          : "RIGHT"
      );
    }
  }

  function releaseRimLock() {
    if (!locked()) return;

    recoveryHoop = null;

    scrollFactor = 0;

    console.info(
      "[Flappy Dunk] RIM LOCK RELEASED"
    );
  }

  // ==================================================
  // PROCESS PHYSICAL RIM CONTACT
  // ==================================================

  function processRimContact(
    hoop,
    side,
    nx,
    ny,
    rim,
    impactSpeed
  ) {
    const normalY =
      -nx * Math.sin(hoop.angle) +
       ny * Math.cos(hoop.angle);

    lastCollision = {
      side:
        side === -1
          ? "left"
          : "right",

      x: rim.x,
      y: rim.y,

      normalX: nx,
      normalY,

      frame,

      engine: "Matter.js"
    };

    // Underside contact is fatal.

    if (normalY > CFG.undersideNormal) {
      over("underside rim contact");

      return;
    }

    // Upper and side contact:
    // freeze the scrolling world immediately.

    engageRimLock(
      hoop,
      side
    );

    if (
      frame - hoop.lastRimHit >
        CFG.contactCooldown &&
      impactSpeed > 0.35
    ) {
      sound("bounce");

      puff(
        rim.x,
        rim.y,
        5
      );

      hoop.lastRimHit = frame;
    }
  }

  // ==================================================
  // MATTER.JS CONTACT HANDLING
  // ==================================================

  function handleContacts(
    ox,
    oy,
    previousVX,
    previousVY
  ) {
    let hit = false;

    const handled = new Set();

    for (const contact of contacts) {
      if (contact.boundary) {
        over(contact.boundary);

        return true;
      }

      if (contact.hoopId === undefined) {
        continue;
      }

      if (handled.has(contact.body.id)) {
        continue;
      }

      handled.add(contact.body.id);

      const hoop = hoops.find(
        h => h.id === contact.hoopId
      );

      if (!hoop || hoop.passed) continue;

      const rim = rimAt(
        hoop,
        contact.side
      );

      const dx = ball.x - rim.x;
      const dy = ball.y - rim.y;

      const len = Math.hypot(dx, dy);

      const nx =
        len > 1e-8
          ? dx / len
          : 0;

      const ny =
        len > 1e-8
          ? dy / len
          : -1;

      const impactSpeed = Math.max(
        0,

        -(
          previousVX * nx +
          previousVY * ny
        )
      );

      processRimContact(
        hoop,
        contact.side,
        nx,
        ny,
        rim,
        impactSpeed
      );

      hit = true;

      if (state !== "playing") {
        return true;
      }
    }

    return hit;
  }

  // ==================================================
  // CONTINUOUS COLLISION SAFEGUARD
  // Prevents tunnelling through small rim colliders.
  // ==================================================

  function sweptRim(
    hoop,
    ox,
    oy,
    dt
  ) {
    const radius =
      R + CFG.rimRadius;

    const hits = [];

    for (const side of [-1, 1]) {
      const old = rimAt(
        hoop,
        side,
        true
      );

      const rim = rimAt(
        hoop,
        side
      );

      const x = ox - old.x;
      const y = oy - old.y;

      const dx =
        ball.x - rim.x - x;

      const dy =
        ball.y - rim.y - y;

      const t = impactTime(
        x,
        y,
        dx,
        dy,
        radius
      );

      if (t === null) continue;

      const ix = x + dx * t;
      const iy = y + dy * t;

      const len = Math.hypot(
        ix,
        iy
      );

      const nx =
        len > 1e-8
          ? ix / len
          : 0;

      const ny =
        len > 1e-8
          ? iy / len
          : -1;

      const rvx =
        (rim.x - old.x) / dt;

      const rvy =
        (rim.y - old.y) / dt;

      const vn =
        (ball.vx - rvx) * nx +
        (ball.vy - rvy) * ny;

      if (
        t === 0 &&
        vn >= 0 &&
        Math.hypot(
          ball.x - rim.x,
          ball.y - rim.y
        ) >= radius
      ) {
        continue;
      }

      hits.push({
        side,
        rim,
        t,
        nx,
        ny,
        rvx,
        rvy,
        vn
      });
    }

    if (!hits.length) return false;

    hits.sort(
      (a, b) => a.t - b.t
    );

    const {
      side,
      rim,
      nx,
      ny,
      rvx,
      rvy,
      vn
    } = hits[0];

    processRimContact(
      hoop,
      side,
      nx,
      ny,
      rim,
      Math.max(0, -vn)
    );

    if (state !== "playing") {
      return true;
    }

    // Correct exact physical X/Y contact.

    ball.x =
      rim.x + nx * (radius + 0.02);

    ball.y =
      rim.y + ny * (radius + 0.02);

    // Emergency collision response only.
    // Matter.js handles ordinary contacts.

    if (vn < 0) {
      const restitution =
        Math.abs(vn) < 0.6
          ? 0
          : CFG.restitution;

      const impulse =
        -(1 + restitution) * vn;

      const tx = -ny;
      const ty = nx;

      const slip =
        (ball.vx - rvx) * tx +
        (ball.vy - rvy) * ty -
        ball.spin * R;

      const friction = clamp(
        -slip / 3,

        -CFG.friction * impulse,

        CFG.friction * impulse
      );

      ball.vx = clamp(
        ball.vx +
          impulse * nx +
          friction * tx,

        -4.5,
        4.5
      );

      ball.vy = clamp(
        ball.vy +
          impulse * ny +
          friction * ty,

        -7.5,
        CFG.maxFall
      );

      ball.spin = clamp(
        ball.spin -
          2 * friction / R,

        -0.35,
        0.35
      );
    }

    Body.setPosition(
      rigidBall,
      {
        x: ball.x,
        y: ball.y
      }
    );

    Body.setVelocity(
      rigidBall,
      {
        x: ball.vx,
        y: ball.vy
      }
    );

    Body.setAngularVelocity(
      rigidBall,
      ball.spin
    );

    return true;
  }

  // ==================================================
  // HOOP PLANE CROSSING
  // ==================================================

  function crossing(
    hoop,
    ox,
    oy,
    x,
    y
  ) {
    const a = local(
      ox,
      oy,
      {
        x: hoop.oldX,
        y: hoop.oldY,
        angle: hoop.angle
      }
    );

    const b = local(
      x,
      y,
      hoop
    );

    a.y -= CFG.rimY;
    b.y -= CFG.rimY;

    const dy = b.y - a.y;

    if (Math.abs(dy) < 1e-9) {
      return null;
    }

    const t = -a.y / dy;

    if (t < 0 || t > 1) {
      return null;
    }

    return {
      x: a.x + (b.x - a.x) * t,

      dy,
      t
    };
  }

  // ==================================================
  // SCORING
  // ==================================================

  function passedHoop(
    hoop,
    clean
  ) {
    if (hoop.passed) return;

    hoop.passed = true;

    if (recoveryHoop === hoop) {
      releaseRimLock();
    }

    passed++;

    if (clean) {
      streak++;

      const multiplier =
        Math.min(streak + 1, 20);

      score += multiplier;

      flashText =
        `SWISH x${multiplier}!`;

      flash = 65;

      sound(
        multiplier === 2 ? "x2" :
        multiplier === 3 ? "x3" :
        "x4"
      );

      if (multiplier >= 5) {
        if (multiplier === 5) {
          sound("BuildUp_Explosion_07");
        }

        puff(
          hoop.x,
          hoop.y,
          22,
          true
        );

      } else {
        puff(
          hoop.x,
          hoop.y,
          11
        );
      }

    } else {
      streak = 0;

      score++;

      flashText = "+1";

      flash = 30;

      puff(
        hoop.x,
        hoop.y,
        6
      );

      sound("pass");
    }

    $("#score").textContent = score;

    if (score > best && sameScoreAccount() &&
        scoreRunOwner === scoreAccount) {
      submitBest(score);

      if (!newBestPlayed && score > 5) {
        sound("newBestScore");

        newBestPlayed = true;
      }
    }

    syncRims();
  }

  function checkBasket(
    hoop,
    ox,
    oy
  ) {
    if (hoop.passed) return;

    const c = crossing(
      hoop,
      ox,
      oy,
      ball.x,
      ball.y
    );

    if (!c || c.dy <= 0) return;

    const clearance =
      hoop.width * CFG.rimScale -
      R -
      CFG.rimRadius;

    if (Math.abs(c.x) > clearance) {
      return;
    }

    passedHoop(
      hoop,
      !hoop.touched
    );
  }

  // ==================================================
  // WORLD SCROLLING
  // ==================================================

  function moveWorld(dt) {
    const factor = locked()
      ? 0
      : scrollFactor;

    const distance =
      speed() * factor * dt;

    worldDistance += distance;

    meters += distance / 7.5;

    worldClock += factor * dt;

    for (const hoop of hoops) {
      hoop.oldX = hoop.x;
      hoop.oldY = hoop.y;

      // Freeze both X and Y hoop movement
      // during rim recovery.

      if (factor === 0) continue;

      hoop.baseX -= distance;

      const wave =
        Math.sin(
          worldClock * hoop.freq +
          hoop.phase
        ) * hoop.amp;

      hoop.x =
        hoop.baseX +
        (
          hoop.type === "lateral"
            ? wave
            : 0
        );

      hoop.y =
        hoop.baseY +
        (
          hoop.type === "vertical"
            ? wave
            : 0
        );
    }
  }

  // ==================================================
  // EXACT X/Y PLAYFIELD BOUNDARIES
  // ==================================================

  function boundaries() {
    let reason = "";

    if (ball.y <= R) {
      ball.y = R;

      reason = "ceiling contact";

    } else if (
      ball.y >= H - R - 12
    ) {
      ball.y = H - R - 12;

      reason = "floor contact";

    } else if (ball.x <= R) {
      ball.x = R;

      reason = "left boundary contact";

    } else if (ball.x >= W - R) {
      ball.x = W - R;

      reason = "right boundary contact";
    }

    if (!reason) return false;

    Body.setPosition(
      rigidBall,
      {
        x: ball.x,
        y: ball.y
      }
    );

    over(reason);

    return true;
  }

  // ==================================================
  // RIGID-BODY PHYSICS STEP
  // ==================================================

  function physicsStep(dt) {
    // Original v4.0 gravity.

    ball.vy = Math.min(
      CFG.maxFall,

      ball.vy +
        CFG.gravity * dt
    );

    ball.vx *= Math.pow(
      locked()
        ? CFG.recoveryDrag
        : CFG.horizontalDrag,

      dt
    );

    // Preserve original normal-mode centering.
    // Disable centering during rim recovery.

    if (!locked()) {
      ball.vx +=
        (90 - ball.x) *
        CFG.centerReturn *
        dt;
    }

    ball.spin *= Math.pow(
      0.985,
      dt
    );

    if (!locked()) {
      ball.spin +=
        (0.027 - ball.spin) *
        0.025 *
        dt;
    }

    Body.setVelocity(
      rigidBall,
      {
        x: ball.vx,
        y: ball.vy
      }
    );

    Body.setAngularVelocity(
      rigidBall,
      ball.spin
    );

    const previousVX = ball.vx;
    const previousVY = ball.vy;

    contacts = [];

    // Matter.js integrates the rigid body,
    // detects collisions and resolves impulses.

    Engine.update(
      physics,
      STEP * dt
    );

    // Read the actual solved X/Y coordinates.

    ball.x =
      rigidBall.position.x;

    ball.y =
      rigidBall.position.y;

    ball.vx = clamp(
      rigidBall.velocity.x,
      -4.5,
      4.5
    );

    ball.vy = clamp(
      rigidBall.velocity.y,
      -7.5,
      CFG.maxFall
    );

    ball.rotation =
      rigidBall.angle;

    ball.spin = clamp(
      rigidBall.angularVelocity,
      -0.35,
      0.35
    );

    return {
      previousVX,
      previousVY
    };
  }

  // ==================================================
  // MAIN GAME PHYSICS ENGINE
  // ==================================================

  function tick() {
    frame++;

    if (flash > 0) {
      flash--;
    }

    updateParticles();

    const dt =
      1 / CFG.substeps;

    for (
      let i = 0;
      i < CFG.substeps;
      i++
    ) {
      if (state !== "playing") {
        return;
      }

      if (!locked()) {
        scrollFactor = Math.min(
          1,

          scrollFactor +
            CFG.resumeRate * dt
        );
      }

      const ox = ball.x;
      const oy = ball.y;

      // Move the scrolling world.

      moveWorld(dt);

      // Update physical hoop positions.

      syncRims();

      // Run actual Matter.js physics.

      const velocity =
        physicsStep(dt);

      // Exact fatal boundary contact.

      if (boundaries()) return;

      // Process Matter.js physical contacts.

      let hit = handleContacts(
        ox,
        oy,

        velocity.previousVX,
        velocity.previousVY
      );

      if (state !== "playing") {
        return;
      }

      const hoop = target();

      if (!hoop) continue;

      // Continuous collision safeguard.

      if (!hit) {
        hit = sweptRim(
          hoop,
          ox,
          oy,
          dt
        );
      }

      if (
        state !== "playing" ||
        boundaries()
      ) {
        return;
      }

      // Reverse hoop entry is fatal.

      if (!hit) {
        const c = crossing(
          hoop,
          ox,
          oy,
          ball.x,
          ball.y
        );

        if (
          c &&
          c.dy < 0 &&
          Math.abs(c.x) <=
            hoop.width * CFG.rimScale
        ) {
          over("reverse hoop entry");

          return;
        }
      }

      // Prevent collision corrections
      // from awarding false scores.

      if (!hit) {
        checkBasket(
          hoop,
          ox,
          oy
        );
      }

      // Missing a hoop is fatal.

      if (!hoop.passed) {
        const right =
          Math.max(
            rimAt(hoop, -1).x,
            rimAt(hoop, 1).x
          ) +
          CFG.rimRadius;

        const pos = local(
          ball.x,
          ball.y,
          hoop
        );

        if (
          ball.x - R > right + 4 &&
          (
            !locked() ||
            pos.y >= CFG.rimY
          )
        ) {
          over("missed hoop");

          return;
        }
      }
    }

    // Remove completed off-screen hoops.

    hoops = hoops.filter(
      hoop =>
        !hoop.passed ||
        hoop.baseX + hoop.width > -60
    );

    // Flaming ball at Swish x5 and above.

    if (
      streak >= 4 &&
      frame % 3 === 0
    ) {
      puff(
        ball.x - 10,
        ball.y,
        2,
        true
      );
    }

    // Generate additional hoops.

    if (
      !locked() &&
      hoops.length &&
      hoops[hoops.length - 1].baseX <
        W - 135
    ) {
      const previous =
        hoops[hoops.length - 1];

      const gap = clamp(
        252 - difficulty() * 0.35,
        214,
        252
      );

      const y = clamp(
        previous.baseY +
          random(-95, 95),

        205,
        385
      );

      hoops.push(
        makeHoop(
          previous.baseX + gap,
          y,
          nextId
        )
      );
    }

    if (hoops.length === 0) {
      hoops.push(
        makeHoop(
          W + 80,
          300,
          nextId
        )
      );
    }

    syncRims();

    // Preserve automatic run saving.

    if (
      state === "playing" &&
      frame - lastSaved >= 30
    ) {
      lastSaved = frame;

      saveRun();
    }
  }

  // ==================================================
  // DRAW BALL
  // ==================================================

  function drawBall() {
    if (streak >= 4) {
      for (let i = 0; i < 6; i++) {
        const angle =
          frame * 0.11 +
          i * TAU / 6;

        const x =
          ball.x - 8 +
          Math.cos(angle) * 8;

        const y =
          ball.y +
          Math.sin(angle) * 13;

        ctx.fillStyle =
          i % 2
            ? "#ff7a17a8"
            : "#ffe852ac";

        ctx.beginPath();

        ctx.ellipse(
          x - 13,
          y,

          9 + (i % 3) * 3,

          5,

          angle,

          0,
          TAU
        );

        ctx.fill();
      }
    }

    const flap =
      Math.sin(frame * 0.35) * 5;

    ctx.save();

    ctx.translate(
      ball.x,
      ball.y
    );

    // Original cosmetic wing artwork, existing flap timing retained.
    const wing = () => {
      ctx.save();
      ctx.translate(-R+2, -3+flap/2);
      ctx.fillStyle = "#f7fafc";
      ctx.strokeStyle = "#8393a7";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0,0);
      ctx.quadraticCurveTo(-7,-14,-23,-9);
      ctx.quadraticCurveTo(-17,-2,-19,2);
      ctx.quadraticCurveTo(-12,9,0,5);
      ctx.closePath();ctx.fill();ctx.stroke();
      ctx.restore();
    };
    wing();
    ctx.save();ctx.scale(-1,1);wing();ctx.restore();

    // Ball rotation.

    ctx.rotate(
      ball.rotation
    );

    DunkSkins.ball(ctx, DunkSkins.selected("ball"), R);

    ctx.restore();
  }

  // ==================================================
  // DRAW HOOPS
  // ==================================================

  function drawHoop(
    hoop,
    foreground
  ) {
    if (
      hoop.x + hoop.width < -60
    ) {
      return;
    }

    ctx.save();

    ctx.translate(
      hoop.x,
      hoop.y
    );

    ctx.rotate(
      hoop.angle
    );

    ctx.scale(
      hoop.width / 42,
      1
    );

    if (!foreground) {
      // Back rim.

      DunkSkins.hoop(ctx, DunkSkins.selected("hoop"), false, CFG.rimRadius);


    } else {
      // Front rim.

      DunkSkins.hoop(ctx, DunkSkins.selected("hoop"), true, CFG.rimRadius);

    }

    ctx.restore();
  }

  // ==================================================
  // OPTIONAL PHYSICS COLLIDER VISUALIZATION
  // ==================================================

  let showColliders = false;

  window.flappyDunkShowColliders = (
    enabled = true
  ) => {
    showColliders = Boolean(enabled);

    return showColliders;
  };

  function drawColliders() {
    if (!showColliders) return;

    ctx.save();

    ctx.lineWidth = 1.5;

    ctx.strokeStyle = "#00ff00";

    ctx.beginPath();

    ctx.arc(
      ball.x,
      ball.y,
      R,
      0,
      TAU
    );

    ctx.stroke();

    for (const hoop of hoops) {
      if (hoop.passed) continue;

      for (const side of [-1, 1]) {
        const rim = rimAt(
          hoop,
          side
        );

        ctx.strokeStyle = "#ff0000";

        ctx.beginPath();

        ctx.arc(
          rim.x,
          rim.y,
          CFG.rimRadius,
          0,
          TAU
        );

        ctx.stroke();
      }
    }

    ctx.strokeStyle = "#ffff00";

    ctx.strokeRect(
      R,
      R,
      W - R * 2,
      H - 12 - R * 2
    );

    ctx.restore();
  }

  // ==================================================
  // DRAW GAME
  // ==================================================

  function draw() {
    const palettes = {
      sky: [
        "#7cd7f5",
        "#d4f5ff"
      ],

      sunset: [
        "#e98a93",
        "#ffcf8a"
      ],

      night: [
        "#182747",
        "#56618b"
      ],

      mint: [
        "#9ce5bd",
        "#dcffdc"
      ]
    };

    const [top, bottom] =
      palettes[DunkSkins.legacyValue("background")] ||
      palettes.sky;

    const gradient =
      ctx.createLinearGradient(
        0,
        0,
        0,
        H
      );

    gradient.addColorStop(
      0,
      top
    );

    gradient.addColorStop(
      1,
      bottom
    );

    ctx.fillStyle = gradient;

    ctx.fillRect(
      0,
      0,
      W,
      H
    );

    DunkSkins.background(ctx, "background", W, H);

    // Background freezes during rim lock.

    ctx.fillStyle = "#ffffff2b";

    for (let i = 0; i < 7; i++) {
      let x = (
        i * 105 -
        worldDistance *
          (0.18 / CFG.scrollStart)
      ) % 480;

      if (x < -40) {
        x += 480;
      }

      ctx.beginPath();

      ctx.arc(
        x,

        85 + (i * 77) % 430,

        22 + (i % 3) * 8,

        0,
        TAU
      );

      ctx.fill();
    }

    // Moving hoop guides.

    for (const hoop of hoops) {
      if (
        hoop.type === "static" ||
        hoop.passed
      ) {
        continue;
      }

      ctx.save();

      ctx.strokeStyle = "#ffffff70";

      ctx.lineWidth = 2;

      ctx.setLineDash(
        [5, 7]
      );

      ctx.beginPath();

      if (hoop.type === "vertical") {
        ctx.moveTo(
          hoop.baseX,

          hoop.baseY - hoop.amp
        );

        ctx.lineTo(
          hoop.baseX,

          hoop.baseY + hoop.amp
        );

      } else {
        ctx.moveTo(
          hoop.baseX - hoop.amp,

          hoop.baseY
        );

        ctx.lineTo(
          hoop.baseX + hoop.amp,

          hoop.baseY
        );
      }

      ctx.stroke();

      ctx.restore();
    }

    // Back hoops.

    for (const hoop of hoops) {
      drawHoop(
        hoop,
        false
      );
    }

    // Particles.

    for (const p of particles) {
      ctx.globalAlpha = clamp(
        p.life / p.max,
        0,
        1
      );

      ctx.fillStyle = p.color;

      ctx.beginPath();

      ctx.arc(
        p.x,
        p.y,
        p.size,
        0,
        TAU
      );

      ctx.fill();
    }

    ctx.globalAlpha = 1;

    // Ball.

    drawBall();

    // Front hoops.

    for (const hoop of hoops) {
      drawHoop(
        hoop,
        true
      );
    }

    // Score.

    ctx.textAlign = "center";

    ctx.font =
      "bold 40px Rubik, Arial, sans-serif";

    ctx.strokeStyle = "#17273c";

    ctx.lineWidth = 5;

    ctx.strokeText(
      String(score),
      W / 2,
      60
    );

    ctx.fillStyle = "white";

    ctx.fillText(
      String(score),
      W / 2,
      60
    );

    // Swish text.

    if (flash > 0) {
      ctx.globalAlpha =
        Math.min(1, flash / 16);

      ctx.font =
        "bold 25px Rubik, Arial, sans-serif";

      ctx.strokeStyle = "#72300a";

      ctx.lineWidth = 5;

      ctx.strokeText(
        flashText,
        W / 2,
        110
      );

      ctx.fillStyle =
        streak >= 4
          ? "#ff6b18"
          : "#ffe15b";

      ctx.fillText(
        flashText,
        W / 2,
        110
      );

      ctx.globalAlpha = 1;
    }

    // Floor.

    ctx.fillStyle = "#d54b55";

    ctx.fillRect(
      0,
      H - 12,
      W,
      12
    );

    // Optional debugging.

    drawColliders();
  }

  // ==================================================
  // ANIMATION LOOP
  // ==================================================

  function loop(time) {
    if (!last) {
      last = time;
    }

    accumulator += Math.min(
      50,
      time - last
    );

    last = time;

    while (accumulator >= STEP) {
      accumulator -= STEP;

      if (state === "playing") {
        tick();

      } else if (state === "ready") {
        frame++;

        updateParticles();
      }
    }

    draw();

    requestAnimationFrame(loop);
  }

  // ==================================================
  // CONTROLS
  // ==================================================

  $("#start").addEventListener(
    "click",
    e => {
      e.stopPropagation();

      startFromButton();
    }
  );

  canvas.addEventListener(
    "pointerdown",
    e => {
      e.preventDefault();

      if (state === "playing") {
        bounce();
      }
    }
  );

  window.addEventListener(
    "keydown",
    e => {
      if (document.activeElement?.closest(".msh-skins")) return;
      if (
        e.code !== "Space" &&
        e.code !== "ArrowUp"
      ) {
        return;
      }

      const tag =
        document.activeElement?.tagName || "";

      if (
        [
          "INPUT",
          "SELECT",
          "TEXTAREA",
          "A"
        ].includes(tag) ||
        (
          tag === "BUTTON" &&
          document.activeElement !== $("#start")
        )
      ) {
        return;
      }

      if (state !== "playing") {
        if (e.code === "Space") {
          e.preventDefault();
        }

        return;
      }

      if (e.repeat) return;

      e.preventDefault();

      bounce();
    },
    true
  );

  $("#restart").addEventListener(
    "click",
    reset
  );

  // ==================================================
  // SAVE CURRENT RUN
  // ==================================================

  function saveRun() {
    if (
      state !== "playing" &&
      state !== "paused"
    ) {
      return;
    }

    set(
      "run",

      JSON.stringify({
        version: "5.0",
        cloudScoreOwner: scoreRunOwner,
        cloudScoreRunId: scoreRunId,

        ball,
        hoops,

        score,
        passed,
        streak,
        meters,
        frame,

        worldClock,
        worldDistance,
        scrollFactor,
        nextId,

        recoveryId:
          recoveryHoop?.id ?? null
      })
    );
  }

  window.addEventListener(
    "pagehide",
    saveRun
  );

  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) {
        saveRun();
      }
    }
  );

  // ==================================================
  // RESTORE SAVED GAME
  // Compatible with v4.0 saved data.
  // ==================================================

  const previousRun =
    get("run", "null");

  reset();

  try {
    const saved =
      JSON.parse(previousRun);

    if (
      saved &&
      saved.ball &&
      Array.isArray(saved.hoops) &&
      saved.hoops.length
    ) {
      // Older saves can still be resumed locally, but only a run with a
      // verified account owner may contribute to that account's record.
      scoreRunOwner =
        saved.cloudScoreOwner === scoreAccount && sameScoreAccount()
          ? scoreAccount
          : null;
      scoreRunId = /^[0-9a-f]{32}$/.test(saved.cloudScoreRunId || "") ? saved.cloudScoreRunId : cloud.newRunId();

      ball = {
        x: 90,
        y: 245,

        vx: 0,
        vy: 0,

        rotation: 0,
        spin: 0.027,

        ...saved.ball
      };

      hoops = saved.hoops.map(
        (hoop, i) => ({
          ...hoop,

          id: hoop.id ?? i,

          baseX:
            hoop.baseX ?? hoop.x,

          baseY:
            hoop.baseY ?? hoop.y,

          oldX: hoop.x,
          oldY: hoop.y,

          type:
            hoop.type || "static",

          angle:
            hoop.angle || 0,

          width: clamp(
            Number(hoop.width) ||
              CFG.hoopStart,

            CFG.hoopMin,
            CFG.hoopStart
          ),

          amp:
            hoop.amp || 0,

          phase:
            hoop.phase || 0,

          freq:
            hoop.freq || 0.024,

          passed:
            Boolean(hoop.passed),

          touched:
            Boolean(hoop.touched),

          lastRimHit: -100
        })
      );

      score = Math.max(
        0,
        Number(saved.score) || 0
      );

      passed = Math.max(
        0,

        Number(
          saved.passed ??
          saved.hoopsPassed
        ) || 0
      );

      streak = Math.max(
        0,
        Number(saved.streak) || 0
      );

      meters = Math.max(
        0,
        Number(saved.meters) || 0
      );

      frame = Math.max(
        0,
        Number(saved.frame) || 0
      );

      $("#score").textContent = score;

      worldClock =
        Number(
          saved.worldClock ?? frame
        ) || 0;

      worldDistance =
        Number(
          saved.worldDistance ??
          meters * 7.5
        ) || 0;

      nextId = Math.max(
        Number(saved.nextId) || 0,

        ...hoops.map(
          h => h.id + 1
        )
      );

      recoveryHoop =
        hoops.find(
          h =>
            h.id === saved.recoveryId &&
            !h.passed
        ) || null;

      scrollFactor = recoveryHoop
        ? 0
        : clamp(
            Number(
              saved.scrollFactor ?? 1
            ),
            0,
            1
          );

      lastSaved = frame;

      // Rebuild the actual physical bodies
      // using the restored v4.0 coordinates.

      resetPhysics();

      syncRims();

      state = "paused";

      saveRun();

      show(
        "Continue Game",

        `Saved score: ${score}`,

        "Resume"
      );
    }

  } catch (error) {
    console.warn(
      "[Flappy Dunk] Invalid saved game:",
      error
    );

    reset();
  }

  // ==================================================
  // ENGINE INITIALIZATION
  // ==================================================

  console.info(
    "[Flappy Dunk] Matter Physics v5.0 initialized"
  );

  console.info(
    "[Flappy Dunk] Physics Engine:",
    Matter.version
  );

  requestAnimationFrame(loop);

})();