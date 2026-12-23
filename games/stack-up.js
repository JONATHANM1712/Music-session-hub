/* Stack Up v2.1 — native WebGL orthographic 3D engine.

   Scoring:
   Normal placement: +1
   Perfect x1–7: +2
   Perfect x8+: +4 and size restoration.

   Speed and movement direction depend on actual
   blocks placed, not accumulated points.

   Existing skins and original OGG sounds retained.
   No external CDN required.
*/

(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const canvas = $('#game');

  if (!canvas) return;

  const W = 360;
  const H = 600;
  const STEP = 1 / 120;
  const SIZE = 122;
  const HEIGHT = 23;
  const PERFECT = 3.4;
  const MAX_TRAVEL = 172;

  const CFG = Object.freeze({
    speedStart: 200,
    speedMax: 580,
    speedGain: 2.5,

    perfectGrowthAt: 8,
    growth: 5,

    normalPoints: 1,
    perfectPoints: 2,
    growthPoints: 4,

    gravity: 860
  });

  const clamp = (x, a, b) =>
    Math.max(a, Math.min(b, x));

  const key = 'msh.stackUp.';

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

  const skin = $('#skin');
  const sound = $('#sound');
  const volume = $('#volume');

  skin.value = get('skin', '0');
  if (!skin.value) skin.value = '0';

  sound.checked = get('sound', 'true') === 'true';
  volume.value = get('volume', '65');

  // ORIGINAL STACK AUDIO ASSETS
  // Recovered from the original Unity FSB5 banks.
  const originalNames = [
    'Sound1_1',
    'Sound2_1',
    'Sound3_1',
    'Sound4_1',
    'Sound5_1',
    'Sound6_1',
    'Sound7_1',
    'brick_short_1',
    'brickScrape',
    'dropBoxSound',
    'win',
    'jelly_cut4',
    'jelly_resize',
    'clcck'
  ];

  const audio = {};

  for (const n of originalNames) {
    const a = new Audio(
      'assets/stack-up/audio/' + n + '.ogg'
    );

    a.preload = 'auto';
    audio[n] = a;
  }

  // Compatibility sound fallback.
  let ac;

  function tone(
    freq,
    d = 0.25,
    delay = 0,
    kind = 'sine'
  ) {
    if (
      !sound.checked ||
      +volume.value === 0
    ) return;

    try {
      ac ??= new (
        window.AudioContext ||
        window.webkitAudioContext
      )();

      if (ac.state === 'suspended') {
        ac.resume().catch(() => {});
      }

      const t = ac.currentTime + delay;
      const o = ac.createOscillator();
      const g = ac.createGain();

      o.type = kind;
      o.frequency.value = freq;

      g.gain.setValueAtTime(0.0001, t);

      g.gain.exponentialRampToValueAtTime(
        0.13 * +volume.value / 100 + 0.0001,
        t + 0.008
      );

      g.gain.exponentialRampToValueAtTime(
        0.0001,
        t + d
      );

      o.connect(g);
      g.connect(ac.destination);

      o.start(t);
      o.stop(t + d + 0.01);

    } catch {}
  }

  function sample(n, rate = 1) {
    const a = audio[n];

    if (
      !sound.checked ||
      !a ||
      a.error
    ) {
      return false;
    }

    const b = a.cloneNode();

    b.volume = +volume.value / 100;
    b.preservesPitch = false;
    b.playbackRate = rate;

    b.play().catch(() => {});

    return true;
  }

  function play(n) {
    if (!sound.checked) return;

    if (n === 'perfect' || n === 'restore') {
      const step = (streak - 1) % 7;

      const octave = Math.min(
        1,
        Math.floor((streak - 1) / 7)
      );

      const rate = 2 ** octave;

      if (!sample(
        'Sound' + (step + 1) + '_1',
        rate
      )) {
        tone(
          [
            523.25,
            587.33,
            659.25,
            698.46,
            783.99,
            880,
            987.77
          ][step] * rate,
          0.32
        );
      }

      if (
        n === 'restore' &&
        +skin.value === 5
      ) {
        sample('jelly_resize');
      }

    } else if (n === 'trim') {
      if (!sample(
        +skin.value === 5
          ? 'jelly_cut4'
          : 'brick_short_1'
      )) {
        tone(190, 0.10, 0, 'triangle');
      }

    } else if (n === 'dead') {
      if (!sample('dropBoxSound')) {
        tone(180, 0.22);
        tone(120, 0.28, 0.10);
      }

    } else if (n === 'best') {
      if (!sample('win')) {
        tone(523.25, 0.18);
        tone(659.25, 0.22, 0.12);
        tone(783.99, 0.3, 0.24);
      }

    } else if (!sample('clcck')) {
      tone(330, 0.12);
    }
  }

  // GAME STATE
  let state = 'ready';

  // Accumulated score, including perfect bonuses.
  let score = 0;

  // VERSION 2.1:
  // Actual number of blocks successfully placed.
  let placed = 0;

  let streak = 0;
  let blocks = [];
  let moving = null;
  let fall = [];
  let rings = [];

  let cameraY = 0;
  let cameraX = 0;
  let cameraZ = 0;

  let zoom = 1;
  let overTime = 0;
  let hue = 0;

  // PROGRESSIVE SPEED
  // Bonus points do not affect speed.
  const speed = () => Math.min(
    CFG.speedMax,
    CFG.speedStart +
    placed * CFG.speedGain
  );

  const cloud = window.MSHCloud, scoreKey = 'stack-up';
  let scoreRunOwner = cloud.snapshot().user?.uid;
  let scoreRunId = cloud.newRunId();
  const refreshRecent = cloud.mountRecentScores(scoreKey);
  cloud.watchBestScores(() => { $('#best').textContent = Math.max(score, cloud.bestScore(scoreKey)); });

  function ui() {
    $('#score').textContent = score;
    $('#stack-points').textContent = score;

    refreshRecent();

    $('#best').textContent =
      Math.max(score, cloud.bestScore(scoreKey));
  }

  function reset() {
    scoreRunOwner = cloud.snapshot().user?.uid;
    scoreRunId = cloud.newRunId();
    state = 'ready';

    score = 0;
    placed = 0;
    streak = 0;

    fall = [];
    rings = [];

    cameraY = 70;
    cameraX = 0;
    cameraZ = 0;

    zoom = 1;
    overTime = 0;

    hue = 195 + Math.random() * 95;

    blocks = [
      {
        x: -SIZE / 2,
        z: -SIZE / 2,
        w: SIZE,
        d: SIZE,
        y: 0,
        h: HEIGHT,
        i: 0
      }
    ];

    spawn();
    ui();

    $('#overlay').hidden = false;
    $('#status').textContent = 'Stack Up';

    $('#hint').textContent =
      'Tap to place the moving block.';

    $('#start').textContent = 'Play';

    draw();
  }

  // SPAWN NEXT BLOCK
  function spawn() {
    const b = blocks.at(-1);

    // Alternate X and Z according to actual block count.
    const axis = placed % 2 ? 'z' : 'x';
    const sign = placed % 4 < 2 ? 1 : -1;

    moving = {
      x: b.x,
      z: b.z,

      w: b.w,
      d: b.d,

      y: b.y + HEIGHT,
      h: HEIGHT,

      i: placed + 1,

      axis,
      sign
    };

    moving[axis] =
      b[axis] - sign * MAX_TRAVEL;
  }

  function begin() {
    if (
      state === 'running' ||
      state === 'ending'
    ) return;

    if (state === 'over') reset();

    state = 'running';

    $('#overlay').hidden = true;

    play('start');
  }

  function save() {
    set('recent', score);

    if (scoreRunOwner && scoreRunOwner === cloud.snapshot().user?.uid) {
      cloud.recordBestScore(scoreKey, score);
      cloud.recordRecentScore(scoreKey, score, scoreRunOwner, scoreRunId);
      void cloud.flushBestScores();
    }

    ui();
  }

  function finish() {
    const record =
      score > cloud.bestScore(scoreKey);

    state = 'ending';
    overTime = 0;

    save();

    play(record ? 'best' : 'dead');
  }

  // FALLING BLOCK PIECES
  function piece(b, axis, delta) {
    return {
      ...b,

      vx: axis === 'x'
        ? Math.sign(delta) * 54
        : 0,

      vz: axis === 'z'
        ? Math.sign(delta) * 54
        : 0,

      vy: 0,
      rx: 0,
      rz: 0,

      spinX: axis === 'z'
        ? Math.sign(delta) * 2.8
        : 0.5,

      spinZ: axis === 'x'
        ? -Math.sign(delta) * 2.8
        : 0.4
    };
  }

  // MAIN BLOCK PLACEMENT ENGINE
  function place() {
    if (state !== 'running') {
      begin();
      return;
    }

    if (!moving) return;

    const b = blocks.at(-1);
    const m = moving;

    const axis = m.axis;
    const dim = axis === 'x' ? 'w' : 'd';

    const delta = m[axis] - b[axis];

    const lo = Math.max(
      m[axis],
      b[axis]
    );

    const hi = Math.min(
      m[axis] + m[dim],
      b[axis] + b[dim]
    );

    // COMPLETE MISS
    // No overlap = no points.
    if (hi - lo <= 0) {
      fall.push(piece(m, axis, delta));

      moving = null;

      finish();
      return;
    }

    // PERFECT PLACEMENT
    if (Math.abs(delta) <= PERFECT) {
      m[axis] = b[axis];

      streak++;

      let grew = false;

      // Size restoration from eighth perfect onward.
      if (streak >= CFG.perfectGrowthAt) {
        const old = m[dim];

        const next = Math.min(
          SIZE,
          old + CFG.growth
        );

        m[axis] -= (next - old) / 2;
        m[dim] = next;

        grew = next > old + 0.001;
      }

      rings.push({
        x: m.x,
        z: m.z,
        w: m.w,
        d: m.d,
        y: m.y + m.h + 0.35,
        t: 0,
        growth: grew
      });

      play(grew ? 'restore' : 'perfect');

    } else {
      // NORMAL PLACEMENT
      // Cut the overhang and reset the perfect streak.
      streak = 0;

      const cut = piece(m, axis, delta);

      if (delta > 0) {
        cut[axis] = hi;

        cut[dim] =
          m[axis] + m[dim] - hi;

      } else {
        cut[dim] = lo - m[axis];
      }

      if (cut[dim] > 0.001) {
        fall.push(cut);
      }

      m[axis] = lo;
      m[dim] = hi - lo;

      play('trim');
    }

    // VERSION 2.1 SCORING
    //
    // Normal      = +1
    // Perfect 1–7 = +2
    // Perfect 8+  = +4

    blocks.push({ ...m });

    placed++;

    score += streak >= CFG.perfectGrowthAt
      ? CFG.growthPoints
      : streak > 0
        ? CFG.perfectPoints
        : CFG.normalPoints;

    ui();
    spawn();
  }

  // FIXED-STEP MOVEMENT AND PHYSICS
  function tick(dt) {
    if (
      (state === 'ready' || state === 'running') &&
      moving
    ) {
      const b = blocks.at(-1);

      moving[moving.axis] +=
        moving.sign * speed() * dt;

      const delta =
        moving[moving.axis] - b[moving.axis];

      if (Math.abs(delta) > MAX_TRAVEL) {
        moving[moving.axis] =
          b[moving.axis] +
          Math.sign(delta) *
          (2 * MAX_TRAVEL - Math.abs(delta));

        moving.sign *= -1;
      }
    }

    // Game-over animation.
    if (state === 'ending') {
      overTime += dt;

      if (overTime > 0.85) {
        state = 'over';

        $('#status').textContent = 'Game Over';
        $('#hint').textContent = 'Score: ' + score;
        $('#start').textContent = 'Play Again';
        $('#overlay').hidden = false;
      }
    }

    const top = blocks.at(-1);

    const overview =
      state === 'ending' ||
      state === 'over';

    const targetY = overview
      ? (top.y + HEIGHT) / 2
      : Math.max(70, top.y + 63);

    const targetZoom = overview
      ? Math.min(
          1,
          470 / (top.y + HEIGHT + 120)
        )
      : 1;

    const ease =
      1 - Math.exp(-dt * (overview ? 3 : 6));

    cameraY += (targetY - cameraY) * ease;

    cameraX += (
      top.x + top.w / 2 - cameraX
    ) * ease;

    cameraZ += (
      top.z + top.d / 2 - cameraZ
    ) * ease;

    zoom += (targetZoom - zoom) * ease;

    // Falling offcuts.
    for (const f of fall) {
      f.vy += CFG.gravity * dt;

      f.y -= f.vy * dt;

      f.x += f.vx * dt;
      f.z += f.vz * dt;

      f.rx += f.spinX * dt;
      f.rz += f.spinZ * dt;
    }

    fall = fall.filter(
      f => f.y > cameraY - 1100
    );

    // Perfect placement animation.
    for (const r of rings) {
      r.t += dt;
    }

    rings = rings.filter(
      r => r.t < (r.growth ? 0.65 : 0.42)
    );
  }

  // NATIVE WEBGL 3D ENGINE
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: true,
    depth: true,
    premultipliedAlpha: false
  });

  // EXISTING SIX CUSTOM SKINS
  const themes = [
    [0.60, 0.78, 0.94], // Classic
    [0.80, 0.49, 0.35], // Brick
    [0.96, 0.58, 0.77], // Candy
    [0.89, 0.91, 0.93], // Marble
    [0.27, 0.73, 0.79], // Wave
    [0.69, 0.46, 0.87], // Jelly
    ...MSHCosmetics.colors.slice(6,22).map(hex => [1,3,5].map(j => parseInt(hex.slice(j,j+2),16)/255))
  ];

  function hsl(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360;

    const a = s * Math.min(l, 1 - l);

    const f = n => {
      const k = (n + h * 12) % 12;

      return l - a * Math.max(
        -1,
        Math.min(k - 3, 9 - k, 1)
      );
    };

    return [f(0), f(8), f(4)];
  }

  const color = b =>
    (+skin.value || 0) === 0
      ? hsl(hue + b.i * 5.5, 0.59, 0.67)
      : themes[+skin.value] || themes[0];

  function backdrop() {
    // Color progression follows real block count.
    const c = hsl(
      hue + placed * 1.5,
      0.30,
      0.82
    );

    const d = hsl(
      hue + placed * 1.5 + 12,
      0.25,
      0.94
    );

    const rgb = a =>
      `rgb(${a.map(v =>
        Math.round(v * 255)
      ).join(',')})`;

    canvas.parentElement.style.background =
      `linear-gradient(${rgb(c)},${rgb(d)})`;
  }

  // VERTEX SHADER
  const VS = `
    attribute vec3 aPos;
    attribute vec3 aNormal;
    attribute vec2 aUV;

    uniform vec3 uCenter;
    uniform vec3 uSize;
    uniform vec3 uCamera;
    uniform vec2 uRot;
    uniform float uZoom;

    varying vec2 vUV;
    varying float vShade;
    varying vec3 vLocal;

    vec3 rot(vec3 p) {
      float c = cos(uRot.x);
      float s = sin(uRot.x);

      p = vec3(
        p.x,
        p.y*c-p.z*s,
        p.y*s+p.z*c
      );

      c = cos(uRot.y);
      s = sin(uRot.y);

      return vec3(
        p.x*c-p.y*s,
        p.x*s+p.y*c,
        p.z
      );
    }

    void main() {
      vec3 pos =
        rot(aPos*uSize)+uCenter-uCamera;

      vec3 n = rot(aNormal);

      float sx =
        (pos.x-pos.z)*.7071068;

      float sy =
        pos.y*.8164966-
        (pos.x+pos.z)*.4082483;

      float dep =
        (pos.x+pos.z+pos.y)*.5773503;

      gl_Position = vec4(
        sx*uZoom/180.,
        sy*uZoom/300.-.12,
        -dep*uZoom/4000.,
        1.
      );

      vUV = aUV;
      vLocal = aPos*uSize;

      vShade = .70+.30*max(
        0.,
        dot(
          n,
          normalize(vec3(-.30,.95,.55))
        )
      );
    }
  `;

  // FRAGMENT SHADER — PROCEDURAL CUSTOM MATERIALS
  const FS = `
    precision mediump float;

    varying vec2 vUV;
    varying float vShade;
    varying vec3 vLocal;

    uniform vec3 uColor;
    uniform float uSkin;
    uniform float uAlpha;

    void main() {
      vec3 c = uColor;
      vec2 p = vUV;
      float f = 0.;

      // Brick
      if(uSkin>0.5 && uSkin<1.5) {
        float row = floor(p.y*3.);

        float m =
          step(.89,fract(p.y*3.))+
          step(
            .94,
            fract(p.x*7.+mod(row,2.)*.5)
          );

        c = mix(
          c,
          vec3(.94,.78,.67),
          min(m,1.)*.72
        );
      }

      // Candy
      else if(uSkin>1.5 && uSkin<2.5) {
        f = step(
          .55,
          fract((p.x+p.y*.4)*6.)
        );

        c = mix(
          c,
          vec3(1.,.91,.96),
          f*.53
        );
      }

      // Marble
      else if(uSkin>2.5 && uSkin<3.5) {
        f = pow(
          1.-abs(
            sin(
              p.x*16.+
              sin(p.y*11.)*2.4+
              p.y*4.
            )
          ),
          15.
        );

        c = mix(
          c,
          vec3(.45,.53,.59),
          f*.49
        );
      }

      // Wave
      else if(uSkin>3.5 && uSkin<4.5) {
        f = smoothstep(
          .65,
          .95,
          sin(
            p.y*18.+sin(p.x*13.)*1.4
          )
        );

        c = mix(
          c,
          vec3(.78,1.,1.),
          f*.6
        );
      }

      // Jelly
      else if(uSkin>4.5 && uSkin<5.5) {
        f = pow(1.-p.y,5.);

        c = mix(
          c,
          vec3(.97,.91,1.),
          f*.48
        );
      }

      else if(uSkin>5.5) {
        float pattern = mod(uSkin,4.);
        float stripe = step(.75,fract((p.x+p.y)*6.));
        if(pattern<1.) stripe = step(.8,fract(p.y*7.));
        else if(pattern<2.) stripe = step(.82,fract(p.x*7.));
        else if(pattern<3.) stripe = step(.78,fract(p.x*5.))*step(.78,fract(p.y*5.));
        c = mix(c,vec3(1.),stripe*.28);
      }
      gl_FragColor = vec4(
        c*vShade,
        uAlpha
      );
    }
  `;

  let program;
  let loc;
  let mesh;
  let valid = false;

  // INITIALIZE WEBGL
  if (gl) {
    try {
      const shader = (type, source) => {
        const s = gl.createShader(type);

        gl.shaderSource(s, source);
        gl.compileShader(s);

        if (!gl.getShaderParameter(
          s,
          gl.COMPILE_STATUS
        )) {
          throw Error(gl.getShaderInfoLog(s));
        }

        return s;
      };

      program = gl.createProgram();

      gl.attachShader(
        program,
        shader(gl.VERTEX_SHADER, VS)
      );

      gl.attachShader(
        program,
        shader(gl.FRAGMENT_SHADER, FS)
      );

      gl.linkProgram(program);

      if (!gl.getProgramParameter(
        program,
        gl.LINK_STATUS
      )) {
        throw Error(
          gl.getProgramInfoLog(program)
        );
      }

      gl.useProgram(program);

      loc = {};

      for (const n of [
        'aPos',
        'aNormal',
        'aUV'
      ]) {
        loc[n] = gl.getAttribLocation(
          program,
          n
        );
      }

      for (const n of [
        'uCenter',
        'uSize',
        'uCamera',
        'uRot',
        'uZoom',
        'uColor',
        'uSkin',
        'uAlpha'
      ]) {
        loc[n] = gl.getUniformLocation(
          program,
          n
        );
      }

      const v = [];

      function face(a, b, c, d, n) {
        const pts = [
          a, b, c,
          a, c, d
        ];

        const uv = [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
          [1, 1],
          [0, 1]
        ];

        pts.forEach((p, i) =>
          v.push(...p, ...n, ...uv[i])
        );
      }

      // 3D cube geometry.
      const a = [-0.5, -0.5, -0.5];
      const b = [0.5, -0.5, -0.5];
      const c = [0.5, -0.5, 0.5];
      const d = [-0.5, -0.5, 0.5];

      const e = [-0.5, 0.5, -0.5];
      const f = [0.5, 0.5, -0.5];
      const g = [0.5, 0.5, 0.5];
      const h = [-0.5, 0.5, 0.5];

      face(e, f, g, h, [0, 1, 0]);
      face(a, d, c, b, [0, -1, 0]);

      face(b, c, g, f, [1, 0, 0]);
      face(d, a, e, h, [-1, 0, 0]);

      face(c, d, h, g, [0, 0, 1]);
      face(a, b, f, e, [0, 0, -1]);

      mesh = gl.createBuffer();

      gl.bindBuffer(
        gl.ARRAY_BUFFER,
        mesh
      );

      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array(v),
        gl.STATIC_DRAW
      );

      for (const [n, size, offset] of [
        ['aPos', 3, 0],
        ['aNormal', 3, 12],
        ['aUV', 2, 24]
      ]) {
        gl.enableVertexAttribArray(loc[n]);

        gl.vertexAttribPointer(
          loc[n],
          size,
          gl.FLOAT,
          false,
          32,
          offset
        );
      }

      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);

      gl.blendFunc(
        gl.SRC_ALPHA,
        gl.ONE_MINUS_SRC_ALPHA
      );

      gl.clearColor(0, 0, 0, 0);

      valid = true;

    } catch (e) {
      console.warn(
        'Stack Up WebGL init failed',
        e
      );
    }
  }

  // CANVAS COMPATIBILITY RENDERER
  let ctx = null;
  let renderCanvas = canvas;

  if (!valid) {
    if (gl) {
      renderCanvas =
        document.createElement('canvas');

      renderCanvas.width = W;
      renderCanvas.height = H;

      canvas.replaceWith(renderCanvas);

      renderCanvas.id = 'game';
    }

    ctx = renderCanvas.getContext('2d');
  }

  // DRAW WEBGL BLOCK
  function boxGL(
    b,
    col = color(b),
    type = +skin.value || 0,
    alpha = 1
  ) {
    gl.uniform3f(
      loc.uCenter,
      b.x + b.w / 2,
      b.y + b.h / 2,
      b.z + b.d / 2
    );

    gl.uniform3f(
      loc.uSize,
      b.w,
      b.h,
      b.d
    );

    gl.uniform2f(
      loc.uRot,
      b.rx || 0,
      b.rz || 0
    );

    gl.uniform3fv(loc.uColor, col);
    gl.uniform1f(loc.uSkin, type);
    gl.uniform1f(loc.uAlpha, alpha);

    gl.drawArrays(gl.TRIANGLES, 0, 36);
  }

  function projected(x, y, z) {
    const px = x - cameraX;
    const pz = z - cameraZ;
    const py = y - cameraY;

    return [
      W / 2 +
        (px - pz) * 0.7071 * zoom,

      H / 2 + 36 -
        (
          py * 0.8165 -
          (px + pz) * 0.40825
        ) * zoom
    ];
  }

  // DRAW CANVAS BLOCK
  // Preserves existing custom material patterns.
  function box2D(b) {
    if (!ctx) return;

    const { x, y, z, w, d, h } = b;

    const c = color(b);
    const k = +skin.value || 0;

    function project(dx, dy, dz) {
      let px = dx - w / 2;
      let py = dy - h / 2;
      let pz = dz - d / 2;

      let a = b.rx || 0;

      let co = Math.cos(a);
      let si = Math.sin(a);

      const ny = py * co - pz * si;

      pz = py * si + pz * co;
      py = ny;

      a = b.rz || 0;

      co = Math.cos(a);
      si = Math.sin(a);

      const nx = px * co - py * si;

      py = px * si + py * co;
      px = nx;

      return projected(
        x + w / 2 + px,
        y + h / 2 + py,
        z + d / 2 + pz
      );
    }

    const a = project(0, h, 0);
    const bb = project(w, h, 0);
    const cc = project(w, h, d);
    const dd = project(0, h, d);

    const e = project(w, 0, 0);
    const f = project(w, 0, d);
    const g = project(0, 0, d);

    function face(points, s) {
      ctx.fillStyle = `rgb(${c.map(v =>
        Math.round(v * 255 * s)
      ).join(',')})`;

      ctx.beginPath();

      points.forEach(([x, y], i) =>
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)
      );

      ctx.closePath();
      ctx.fill();

      // Classic skin requires no texture.
      if (!k) return;

      ctx.save();
      ctx.clip();

      const xs = points.map(p => p[0]);
      const ys = points.map(p => p[1]);

      const l = Math.min(...xs);
      const r = Math.max(...xs);

      const t = Math.min(...ys);
      const bottom = Math.max(...ys);

      ctx.lineWidth = 1.3;

      // Brick texture
      if (k === 1) {
        ctx.strokeStyle = '#efd0bd';

        for (
          let y = t + 5, j = 0;
          y < bottom;
          y += 8, j++
        ) {
          ctx.beginPath();

          ctx.moveTo(l, y);
          ctx.lineTo(r, y);

          for (
            let x = l + (j % 2) * 8;
            x < r;
            x += 16
          ) {
            ctx.moveTo(x, y);
            ctx.lineTo(x, y + 8);
          }

          ctx.stroke();
        }

      // Candy texture
      } else if (k === 2) {
        ctx.strokeStyle = '#ffe7f5aa';
        ctx.lineWidth = 6;

        for (
          let x = l - (bottom - t);
          x < r;
          x += 16
        ) {
          ctx.beginPath();

          ctx.moveTo(x, t);

          ctx.lineTo(
            x + bottom - t,
            bottom
          );

          ctx.stroke();
        }

      // Marble and Wave textures
      } else if (k === 3 || k === 4) {
        ctx.strokeStyle = k === 3
          ? '#63728066'
          : '#d2ffffaa';

        for (
          let y = t;
          y < bottom + 9;
          y += 9
        ) {
          ctx.beginPath();

          ctx.moveTo(l, y);

          for (let x = l; x <= r; x += 3) {
            ctx.lineTo(
              x,
              y + Math.sin(
                (x - l) / (k === 3 ? 13 : 8)
              ) * 3
            );
          }

          ctx.stroke();
        }

      // Original Jelly texture
      } else if (k === 5) {
        const g = ctx.createLinearGradient(
          l,
          t,
          l,
          bottom || t + 1
        );

        g.addColorStop(0, '#ffffff66');
        g.addColorStop(1, '#ffffff00');

        ctx.fillStyle = g;

        ctx.fillRect(
          l,
          t,
          r - l,
          bottom - t
        );
      }

      if (k >= 6) {
        ctx.strokeStyle = "#ffffff45";
        ctx.fillStyle = "#ffffff45";
        ctx.lineWidth = 2;
        const pattern = k % 4;
        if (pattern === 2) {
          for(let x=l+5;x<r;x+=10)for(let y=t+5;y<bottom;y+=10)ctx.fillRect(x,y,2,2);
        } else {
          for(let j=-40;j<Math.max(r-l,bottom-t)+40;j+=10){
            ctx.beginPath();
            if(pattern===0){ctx.moveTo(l,t+j);ctx.lineTo(r,t+j);}
            else if(pattern===1){ctx.moveTo(l+j,t);ctx.lineTo(l+j,bottom);}
            else {ctx.moveTo(l+j,t);ctx.lineTo(l+j+bottom-t,bottom);}
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    face([dd, cc, f, g], 0.82);
    face([bb, cc, f, e], 0.70);
    face([a, bb, cc, dd], 1);
  }

  // MAIN RENDERING ENGINE
  function draw() {
    backdrop();

    if (valid) {
      const dpr = Math.min(
        2,
        window.devicePixelRatio || 1
      );

      const cw = Math.round(W * dpr);
      const ch = Math.round(H * dpr);

      if (
        canvas.width !== cw ||
        canvas.height !== ch
      ) {
        canvas.width = cw;
        canvas.height = ch;
      }

      gl.viewport(0, 0, cw, ch);

      gl.clear(
        gl.COLOR_BUFFER_BIT |
        gl.DEPTH_BUFFER_BIT
      );

      gl.uniform3f(
        loc.uCamera,
        cameraX,
        cameraY,
        cameraZ
      );

      gl.uniform1f(loc.uZoom, zoom);

      // Render the existing tower.
      for (const b of blocks) {
        if (
          Math.abs(
            (b.y - cameraY) * zoom
          ) < 800
        ) {
          boxGL(b);
        }
      }

      // Render falling offcuts.
      for (const b of fall) {
        boxGL(b);
      }

      // Render current moving block.
      if (moving) {
        boxGL(moving);
      }

      // PERFECT WHITE OUTLINE ANIMATIONS
      gl.depthMask(false);

      for (const r of rings) {
        const e =
          r.t * (r.growth ? 37 : 28);

        const x = r.x - e;
        const z = r.z - e;

        const w = r.w + e * 2;
        const d = r.d + e * 2;

        const alpha = Math.max(
          0,
          1 - r.t / (r.growth ? 0.65 : 0.42)
        );

        const th = 2;

        const edges = [
          { x, z, w, d: th },

          {
            x,
            z: z + d - th,
            w,
            d: th
          },

          {
            x,
            z,
            w: th,
            d
          },

          {
            x: x + w - th,
            z,
            w: th,
            d
          }
        ];

        for (const b of edges) {
          boxGL(
            {
              ...b,
              y: r.y,
              h: 0.7,
              i: 0
            },
            [1, 1, 1],
            0,
            alpha
          );
        }
      }

      gl.depthMask(true);

    } else if (ctx) {
      // Canvas fallback.
      ctx.clearRect(0, 0, W, H);

      for (const b of blocks) {
        box2D(b);
      }

      for (const b of fall) {
        box2D(b);
      }

      if (moving) {
        box2D(moving);
      }
    }
  }

  // SAVE SETTINGS
  skin.addEventListener('change', () => {
    set('skin', skin.value);
    draw();
  });

  sound.addEventListener('change', () => {
    set('sound', sound.checked);
  });

  volume.addEventListener('input', () => {
    set('volume', volume.value);
  });

  // BUTTONS AND CONTROLS
  $('#start').addEventListener('click', begin);

  $('#restart').addEventListener('click', () => {
    if (state === 'running') save();
    reset();
  });

  renderCanvas.addEventListener(
    'pointerdown',
    e => {
      e.preventDefault();
      place();
    }
  );

  document.addEventListener('keydown', e => {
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
      place();
    }
  });

  // FIXED 120 HZ SIMULATION
  let last = 0;
  let acc = 0;

  function loop(t) {
    if (!last) last = t;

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

  // VERSION 2.1 READ-ONLY DEBUG DATA
  window.StackUpDebug = Object.freeze({
    snapshot: () => ({
      state,

      score,
      placed,
      streak,

      speed: speed(),

      renderer: valid
        ? 'WebGL 3D'
        : 'Canvas fallback',

      top: { ...blocks.at(-1) },

      moving: moving
        ? { ...moving }
        : null,

      decodedAudio: Object.entries(audio)
        .filter(([, a]) => a.readyState >= 2)
        .map(([n]) => n)
    })
  });

  reset();
  requestAnimationFrame(loop);

})();