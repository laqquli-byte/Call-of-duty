(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('gl');
  const gl = canvas.getContext('webgl2', { antialias: true });

  if (!gl) {
    $('glerror').hidden = false;
    $('btnStart').disabled = true;
    return;
  }

  const IS_TOUCH = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (IS_TOUCH) document.body.classList.add('touch');

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(s));
      throw new Error('shader compile failed');
    }
    return s;
  }

  function program(vsSrc, fsSrc) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(p));
      throw new Error('program link failed');
    }
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      u[info.name] = gl.getUniformLocation(p, info.name);
    }
    return { p, u };
  }

  const sceneVS = `#version 300 es
in vec3 aPos;
in vec3 aNormal;
uniform mat4 uProj, uView, uModel;
out vec3 vNormal;
out vec3 vWorld;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vWorld = w.xyz;
  vNormal = mat3(uModel) * aNormal;
  gl_Position = uProj * uView * w;
}`;

  const sceneFS = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vWorld;
uniform vec3 uColor;
uniform vec3 uCamPos;
uniform float uFlash;
uniform float uGrid;
out vec4 o;
void main() {
  vec3 N = normalize(vNormal);
  vec3 L = normalize(vec3(0.4, 1.0, 0.3));
  float diff = max(dot(N, L), 0.0);
  vec3 col = uColor * (0.45 + 0.55 * diff);
  if (uGrid > 0.5) {
    vec2 gp = vWorld.xz * 0.5;
    vec2 g = abs(fract(gp) - 0.5) / max(fwidth(gp), vec2(1e-4));
    float line = 1.0 - min(min(g.x, g.y), 1.0);
    col = mix(col, vec3(0.15, 0.55, 0.5), line * 0.5);
  }
  col += uFlash * vec3(0.10, 0.08, 0.03);
  float d = distance(vWorld, uCamPos);
  float fog = clamp(d / 90.0, 0.0, 1.0);
  fog *= fog;
  o = vec4(mix(col, vec3(0.07, 0.08, 0.12), fog), 1.0);
}`;

  const lineVS = `#version 300 es
in vec3 aPos;
uniform mat4 uProj, uView;
void main() { gl_Position = uProj * uView * vec4(aPos, 1.0); }`;

  const lineFS = `#version 300 es
precision highp float;
uniform vec4 uColor;
out vec4 o;
void main() { o = uColor; }`;

  const scene = program(sceneVS, sceneFS);
  const line = program(lineVS, lineFS);

  function mat4Ident() { return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]); }
  function mat4Mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        o[c*4+r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3];
      }
    }
    return o;
  }
  function mat4Persp(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([f/aspect,0,0,0, 0,f,0,0, 0,0,(far+near)*nf,-1, 0,0,2*far*near*nf,0]);
  }
  function mat4Trans(x, y, z) { const m = mat4Ident(); m[12]=x; m[13]=y; m[14]=z; return m; }
  function mat4Scale(x, y, z) { const m = mat4Ident(); m[0]=x; m[5]=y; m[10]=z; return m; }
  function mat4RotY(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]);
  }

  function viewMatrix(eye, r, u, f) {
    const m = new Float32Array(16);
    m[0]=r[0]; m[4]=r[1]; m[8]=r[2];
    m[1]=u[0]; m[5]=u[1]; m[9]=u[2];
    m[2]=-f[0]; m[6]=-f[1]; m[10]=-f[2];
    m[12]=-(r[0]*eye[0]+r[1]*eye[1]+r[2]*eye[2]);
    m[13]=-(u[0]*eye[0]+u[1]*eye[1]+u[2]*eye[2]);
    m[14]=f[0]*eye[0]+f[1]*eye[1]+f[2]*eye[2];
    m[15]=1;
    return m;
  }

  function makeMesh(positions, normals, indices) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const pb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const nb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, nb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(normals), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: indices.length };
  }

  function boxGeometry() {
    const faces = [
      [[ 1,0,0], [0,0,-1], [0,1,0]],
      [[-1,0,0], [0,0, 1], [0,1,0]],
      [[ 0,1,0], [1,0,0],  [0,0,1]],
      [[ 0,-1,0],[1,0,0],  [0,0,-1]],
      [[ 0,0,1], [1,0,0],  [0,1,0]],
      [[ 0,0,-1],[-1,0,0], [0,1,0]],
    ];
    const pos = [], nor = [], idx = [];
    let vi = 0;
    for (const [n, u, v] of faces) {
      const c = [n[0]*0.5, n[1]*0.5, n[2]*0.5];
      const corners = [
        [c[0] - u[0]*0.5 - v[0]*0.5, c[1] - u[1]*0.5 - v[1]*0.5, c[2] - u[2]*0.5 - v[2]*0.5],
        [c[0] + u[0]*0.5 - v[0]*0.5, c[1] + u[1]*0.5 - v[1]*0.5, c[2] + u[2]*0.5 - v[2]*0.5],
        [c[0] + u[0]*0.5 + v[0]*0.5, c[1] + u[1]*0.5 + v[1]*0.5, c[2] + u[2]*0.5 + v[2]*0.5],
        [c[0] - u[0]*0.5 + v[0]*0.5, c[1] - u[1]*0.5 + v[1]*0.5, c[2] - u[2]*0.5 + v[2]*0.5],
      ];
      for (const p of corners) { pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); }
      idx.push(vi, vi+1, vi+2, vi, vi+2, vi+3);
      vi += 4;
    }
    return makeMesh(pos, nor, idx);
  }

  const boxMesh = boxGeometry();
  const planeMesh = makeMesh(
    [-80,0,-80,  80,0,-80,  80,0,80,  -80,0,80],
    [0,1,0, 0,1,0, 0,1,0, 0,1,0],
    [0,1,2, 0,2,3]
  );

  const lineVao = gl.createVertexArray();
  gl.bindVertexArray(lineVao);
  const lineVbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, lineVbo);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  const ARENA = 30;
  const crates = [
    { x: 6,   z: 8,   s: 2.4, h: 2.4 },
    { x: -10, z: 14,  s: 2.0, h: 3.2 },
    { x: 15,  z: -6,  s: 2.4, h: 2.0 },
    { x: -18, z: -12, s: 2.8, h: 2.0 },
    { x: 2,   z: -18, s: 2.0, h: 2.8 },
    { x: 22,  z: 10,  s: 2.2, h: 2.2 },
    { x: -24, z: 4,   s: 2.4, h: 2.6 },
    { x: 10,  z: -2,  s: 1.8, h: 1.8 },
    { x: -4,  z: 22,  s: 2.4, h: 2.4 },
    { x: 18,  z: 20,  s: 2.0, h: 3.0 },
    { x: -14, z: -24, s: 2.4, h: 2.2 },
    { x: 26,  z: -18, s: 2.0, h: 2.4 },
  ];

  function collideCircle(px, pz, r) {
    const lim = ARENA - 0.8;
    px = clamp(px, -lim, lim);
    pz = clamp(pz, -lim, lim);
    for (const c of crates) {
      const hx = c.s / 2 + r, hz = c.s / 2 + r;
      const nx = clamp(px, c.x - hx, c.x + hx);
      const nz = clamp(pz, c.z - hz, c.z + hz);
      const dx = px - nx, dz = pz - nz;
      const d2 = dx*dx + dz*dz;
      if (d2 < r*r && d2 > 1e-9) {
        const d = Math.sqrt(d2);
        px = nx + dx / d * r;
        pz = nz + dz / d * r;
      }
    }
    return [px, pz];
  }

  const player = {
    x: 0, z: 10, vx: 0, vz: 0,
    yaw: Math.PI, pitch: 0,
    hp: 100, ammo: 30, magSize: 30,
    reloading: 0, lastDamage: -99, bobPhase: 0,
  };
  let enemies = [];
  let tracers = [];
  let wave = 0, score = 0, kills = 0;
  let toSpawn = 0, spawnTimer = 0, resting = false, waveRest = 0;
  let firing = false, fireCooldown = 0, flash = 0, recoil = 0;
  let elapsed = 0, playing = false, dead = false;
  const keys = {};
  const joy = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
  let lookId = null, lookLX = 0, lookLY = 0;

  const ui = {
    healthbar: $('healthbar'), score: $('score'), kills: $('kills'), wave: $('wave'),
    ammo: $('ammo'), banner: $('banner'), vignette: $('vignette'),
    hitmarker: $('hitmarker'), overlay: $('overlay'), death: $('death'),
    joyBase: $('joyBase'), joyKnob: $('joyKnob'), btnFire: $('btnFire'),
  };
  let lastScore = -1, lastKills = -1, lastAmmoTxt = '', lastHp = -1;
  let hmTimer = 0;

  function banner(text) {
    ui.banner.textContent = text;
    ui.banner.classList.remove('show');
    void ui.banner.offsetWidth;
    ui.banner.classList.add('show');
  }
  function hitmark(head) {
    ui.hitmarker.classList.toggle('head', !!head);
    ui.hitmarker.classList.add('on');
    clearTimeout(hmTimer);
    hmTimer = setTimeout(() => ui.hitmarker.classList.remove('on'), 120);
  }

  let AC = null, master = null, noiseBuf = null;
  function initAudio() {
    if (AC) return;
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      master = AC.createGain();
      master.gain.value = 0.4;
      master.connect(AC.destination);
      noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { AC = null; }
  }
  function playNoise(vol, dur, freq) {
    if (!AC) return;
    const src = AC.createBufferSource();
    src.buffer = noiseBuf;
    const f = AC.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = AC.createGain();
    const t = AC.currentTime;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t);
    src.stop(t + dur + 0.05);
  }
  function playTone(freq, dur, vol, type, delay) {
    if (!AC) return;
    const o = AC.createOscillator();
    o.type = type || 'square';
    o.frequency.value = freq;
    const g = AC.createGain();
    const t = AC.currentTime + (delay || 0);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  const sndShoot = () => { playNoise(0.5, 0.12, 1400); playTone(150, 0.08, 0.25, 'sawtooth'); };
  const sndEnemy = d => playNoise(clamp(0.28 * (1 - d / 30), 0.03, 0.28), 0.1, 700);
  const sndHit = head => playTone(head ? 1500 : 1100, 0.05, 0.25, 'square');
  const sndHurt = () => playTone(90, 0.2, 0.4, 'sine');
  const sndReload = () => { playTone(700, 0.04, 0.2, 'square'); playTone(500, 0.05, 0.2, 'square', 0.9); };
  const sndDry = () => playTone(500, 0.03, 0.15, 'square');

  function camBasis() {
    const cy = Math.cos(player.yaw), sy = Math.sin(player.yaw);
    const cp = Math.cos(player.pitch), sp = Math.sin(player.pitch);
    return {
      f: [sy * cp, sp, -cy * cp],
      r: [cy, 0, sy],
      u: [-sy * sp, cp, cy * sp],
    };
  }

  function startReload() {
    if (player.reloading > 0 || player.ammo === player.magSize) return;
    player.reloading = 1.4;
    sndReload();
  }

  function raySphere(o, d, c, r) {
    const ox = o[0]-c[0], oy = o[1]-c[1], oz = o[2]-c[2];
    const b = ox*d[0] + oy*d[1] + oz*d[2];
    const disc = b*b - (ox*ox + oy*oy + oz*oz - r*r);
    if (disc < 0) return -1;
    const t = -b - Math.sqrt(disc);
    return t >= 0 ? t : -1;
  }

  function fire() {
    if (player.reloading > 0) return;
    if (player.ammo <= 0) { sndDry(); startReload(); return; }
    player.ammo--;
    fireCooldown = 0.11;
    flash = 1;
    recoil = 1;
    sndShoot();
    const { f } = camBasis();
    const eye = [player.x, 1.7, player.z];
    let best = null;
    for (const e of enemies) {
      const tHead = raySphere(eye, f, [e.x, 1.72, e.z], 0.34);
      const tBody = raySphere(eye, f, [e.x, 1.05, e.z], 0.72);
      let t = -1, head = false;
      if (tHead >= 0 && (tBody < 0 || tHead <= tBody + 0.2)) { t = tHead; head = true; }
      else if (tBody >= 0) t = tBody;
      if (t >= 0 && (!best || t < best.t)) best = { e, t, head };
    }
    const { r, u } = camBasis();
    const muzzle = [
      eye[0] + f[0]*0.5 + r[0]*0.26,
      eye[1] + f[1]*0.5 - 0.24,
      eye[2] + f[2]*0.5 + r[2]*0.26,
    ];
    let end;
    if (best) {
      end = [eye[0]+f[0]*best.t, eye[1]+f[1]*best.t, eye[2]+f[2]*best.t];
      best.e.hp -= best.head ? 90 : 34;
      best.e.flash = 1;
      hitmark(best.head);
      sndHit(best.head);
      if (best.e.hp <= 0) {
        score += best.head ? 150 : 100;
        kills++;
        best.e.dead = true;
      }
    } else {
      end = [eye[0]+f[0]*50, eye[1]+f[1]*50, eye[2]+f[2]*50];
    }
    tracers.push({ a: muzzle, b: end, life: 1, c: [1, 0.85, 0.4] });
  }

  function damagePlayer(d) {
    player.hp -= d;
    player.lastDamage = elapsed;
    sndHurt();
    if (player.hp <= 0 && !dead) {
      dead = true;
      playing = false;
      $('finalScore').textContent = score;
      $('finalKills').textContent = kills;
      $('finalWave').textContent = wave;
      ui.death.hidden = false;
      if (document.pointerLockElement) document.exitPointerLock();
    }
  }

  function spawnEnemy() {
    let x = 0, z = 0;
    for (let tries = 0; tries < 10; tries++) {
      const a = Math.random() * Math.PI * 2;
      const d = 22 + Math.random() * 6;
      x = Math.cos(a) * d;
      z = Math.sin(a) * d;
      const dx = x - player.x, dz = z - player.z;
      if (dx*dx + dz*dz > 144) break;
    }
    enemies.push({
      x, z, hp: 100 + (wave - 1) * 10,
      nextShot: elapsed + 1 + Math.random() * 1.5,
      flash: 0, seed: Math.random() * 10, dead: false,
    });
  }

  function startWave() {
    wave++;
    toSpawn = 3 + wave * 2;
    spawnTimer = 0.3;
    banner('DALGA ' + wave);
  }

  function resetGame() {
    Object.assign(player, {
      x: 0, z: 10, vx: 0, vz: 0, yaw: Math.PI, pitch: 0,
      hp: 100, ammo: 30, reloading: 0, lastDamage: -99, bobPhase: 0,
    });
    enemies = [];
    tracers = [];
    wave = 0; score = 0; kills = 0;
    toSpawn = 0; spawnTimer = 0; resting = false; waveRest = 0.5;
    firing = false; fireCooldown = 0; flash = 0; recoil = 0;
    elapsed = 0; dead = false;
  }

  function update(dt) {
    elapsed += dt;

    if (keys.ArrowLeft) player.yaw -= 2.4 * dt;
    if (keys.ArrowRight) player.yaw += 2.4 * dt;
    if (keys.ArrowUp) player.pitch = clamp(player.pitch + 1.8 * dt, -1.45, 1.45);
    if (keys.ArrowDown) player.pitch = clamp(player.pitch - 1.8 * dt, -1.45, 1.45);

    let ix = joy.x + (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    let iy = -joy.y + (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    const il = Math.hypot(ix, iy);
    if (il > 1) { ix /= il; iy /= il; }
    const cy = Math.cos(player.yaw), sy = Math.sin(player.yaw);
    const tvx = (sy * iy + cy * ix) * 7;
    const tvz = (-cy * iy + sy * ix) * 7;
    const k = Math.min(1, dt * 10);
    player.vx += (tvx - player.vx) * k;
    player.vz += (tvz - player.vz) * k;
    let nx = player.x + player.vx * dt;
    let nz = player.z + player.vz * dt;
    [nx, nz] = collideCircle(nx, nz, 0.5);
    player.x = nx; player.z = nz;
    const spd = Math.hypot(player.vx, player.vz);
    player.bobPhase += spd * dt * 1.7;

    fireCooldown -= dt;
    flash = Math.max(0, flash - dt * 9);
    recoil = Math.max(0, recoil - dt * 7);
    if (firing && fireCooldown <= 0) fire();
    if (player.reloading > 0) {
      player.reloading -= dt;
      if (player.reloading <= 0) {
        player.reloading = 0;
        player.ammo = player.magSize;
        playTone(900, 0.05, 0.2, 'square');
      }
    }

    for (const e of enemies) {
      if (e.dead) continue;
      e.flash = Math.max(0, e.flash - dt * 6);
      const dx = player.x - e.x, dz = player.z - e.z;
      const dist = Math.hypot(dx, dz) || 1;
      const ux = dx / dist, uz = dz / dist;
      let mx = 0, mz = 0;
      if (dist > 9) {
        const spdE = Math.min(4, 2.2 + wave * 0.15);
        mx = ux * spdE; mz = uz * spdE;
      } else {
        const s = Math.sin(elapsed * 1.3 + e.seed) * 1.4;
        mx = -uz * s; mz = ux * s;
      }
      for (const o of enemies) {
        if (o === e || o.dead) continue;
        const ox = e.x - o.x, oz = e.z - o.z;
        const od = Math.hypot(ox, oz);
        if (od > 0.01 && od < 1.3) { mx += ox / od * 1.5; mz += oz / od * 1.5; }
      }
      let ex = e.x + mx * dt, ez = e.z + mz * dt;
      [ex, ez] = collideCircle(ex, ez, 0.6);
      e.x = ex; e.z = ez;
      if (dist < 24 && elapsed >= e.nextShot) {
        e.nextShot = elapsed + 1.4 + Math.random() * 1.6;
        const from = [e.x, 1.5, e.z];
        const hitChance = Math.max(0.12, 0.5 - dist * 0.016);
        if (Math.random() < hitChance) {
          tracers.push({ a: from, b: [player.x, 1.3, player.z], life: 1, c: [1, 0.4, 0.25] });
          damagePlayer(5 + wave);
        } else {
          const to = [player.x + (Math.random()-0.5)*3, 1.3 + (Math.random()-0.5)*2, player.z + (Math.random()-0.5)*3];
          tracers.push({ a: from, b: to, life: 1, c: [1, 0.4, 0.25] });
        }
        sndEnemy(dist);
      }
    }
    enemies = enemies.filter(e => !e.dead);

    for (const t of tracers) t.life -= dt * 6;
    tracers = tracers.filter(t => t.life > 0);

    if (elapsed - player.lastDamage > 4 && player.hp < 100) {
      player.hp = Math.min(100, player.hp + 14 * dt);
    }

    if (toSpawn > 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) { spawnEnemy(); toSpawn--; spawnTimer = 0.7; }
    } else if (enemies.length === 0) {
      if (!resting) {
        resting = true;
        waveRest = 3;
        if (wave > 0) {
          banner('DALGA TEMİZLENDİ  +' + wave * 100);
          score += wave * 100;
        }
      } else {
        waveRest -= dt;
        if (waveRest <= 0) { resting = false; startWave(); }
      }
    }

    ui.vignette.style.opacity = Math.max(0, 1 - (elapsed - player.lastDamage) * 1.6);
    const hp = Math.max(0, Math.round(player.hp));
    if (hp !== lastHp) {
      lastHp = hp;
      ui.healthbar.style.width = hp + '%';
      ui.healthbar.style.background = hp > 50 ? '#35d07f' : hp > 25 ? '#ffd24a' : '#ff5252';
    }
    if (score !== lastScore) { lastScore = score; ui.score.textContent = score; }
    if (kills !== lastKills) { lastKills = kills; ui.kills.textContent = kills; }
    const at = player.reloading > 0 ? 'DOLDURULUYOR…' : player.ammo + ' / ∞';
    if (at !== lastAmmoTxt) {
      lastAmmoTxt = at;
      ui.ammo.textContent = at;
      ui.ammo.classList.toggle('low', player.reloading <= 0 && player.ammo <= 6);
      ui.ammo.classList.toggle('reloading', player.reloading > 0);
    }
  }

  function drawMesh(mesh, model, color, grid, fl) {
    gl.uniformMatrix4fv(scene.u.uModel, false, model);
    gl.uniform3fv(scene.u.uColor, color);
    gl.uniform1f(scene.u.uGrid, grid || 0);
    gl.uniform1f(scene.u.uFlash, fl || 0);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  }

  function render() {
    const { f, r, u } = camBasis();
    const eye = [player.x, 1.7, player.z];
    const proj = mat4Persp(75 * Math.PI / 180, canvas.width / Math.max(1, canvas.height), 0.05, 200);
    const view = viewMatrix(eye, r, u, f);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.05, 0.06, 0.09, 1);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.useProgram(scene.p);
    gl.uniformMatrix4fv(scene.u.uProj, false, proj);
    gl.uniformMatrix4fv(scene.u.uView, false, view);
    gl.uniform3fv(scene.u.uCamPos, eye);

    drawMesh(planeMesh, mat4Ident(), [0.17, 0.19, 0.22], 1, 0);

    const wallC = [0.28, 0.31, 0.38];
    drawMesh(boxMesh, mat4Mul(mat4Trans(0, 2, -ARENA), mat4Scale(ARENA*2, 4, 1)), wallC);
    drawMesh(boxMesh, mat4Mul(mat4Trans(0, 2, ARENA), mat4Scale(ARENA*2, 4, 1)), wallC);
    drawMesh(boxMesh, mat4Mul(mat4Trans(-ARENA, 2, 0), mat4Scale(1, 4, ARENA*2)), wallC);
    drawMesh(boxMesh, mat4Mul(mat4Trans(ARENA, 2, 0), mat4Scale(1, 4, ARENA*2)), wallC);

    for (const c of crates) {
      const model = mat4Mul(mat4Trans(c.x, c.h / 2, c.z), mat4Scale(c.s, c.h, c.s));
      drawMesh(boxMesh, model, [0.52, 0.42, 0.32]);
    }

    for (const e of enemies) {
      const fl = e.flash;
      const body = mat4Mul(mat4Trans(e.x, 0.95, e.z), mat4Scale(0.8, 1.3, 0.55));
      drawMesh(boxMesh, body, [0.85 + fl*0.15, 0.2, 0.18]);
      const legs = mat4Mul(mat4Trans(e.x, 0.2, e.z), mat4Scale(0.62, 0.4, 0.45));
      drawMesh(boxMesh, legs, [0.25, 0.25, 0.28]);
      const head = mat4Mul(mat4Trans(e.x, 1.72, e.z), mat4Scale(0.45, 0.45, 0.45));
      drawMesh(boxMesh, head, [0.95 + fl*0.05, 0.3, 0.26]);
      const gun = mat4Mul(
        mat4Trans(e.x + Math.cos(player.yaw)*0.5, 1.35, e.z + Math.sin(player.yaw)*0.5),
        mat4Scale(0.14, 0.14, 0.7)
      );
      drawMesh(boxMesh, gun, [0.12, 0.12, 0.14]);
    }

    gl.clear(gl.DEPTH_BUFFER_BIT);
    const bobY = Math.sin(player.bobPhase * Math.PI * 2) * 0.015;
    const gp = [
      eye[0] + f[0]*0.5 + r[0]*0.26,
      eye[1] + f[1]*0.5 - 0.24 + bobY - recoil*0.03,
      eye[2] + f[2]*0.5 + r[2]*0.26,
    ];
    drawMesh(
      boxMesh,
      mat4Mul(mat4Mul(mat4Trans(gp[0], gp[1], gp[2]), mat4RotY(player.yaw)), mat4Scale(0.09, 0.11, 0.55)),
      [0.18, 0.2, 0.24]
    );
    if (flash > 0.05) {
      const mp = [gp[0] + f[0]*0.35, gp[1] + f[1]*0.35, gp[2] + f[2]*0.35];
      const s = 0.14 * flash;
      drawMesh(boxMesh, mat4Mul(mat4Trans(mp[0], mp[1], mp[2]), mat4Scale(s, s, s)), [1, 0.8, 0.3], 0, flash);
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(line.p);
    gl.uniformMatrix4fv(line.u.uProj, false, proj);
    gl.uniformMatrix4fv(line.u.uView, false, view);
    gl.bindVertexArray(lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, lineVbo);
    for (const t of tracers) {
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        t.a[0], t.a[1], t.a[2], t.b[0], t.b[1], t.b[2],
      ]), gl.DYNAMIC_DRAW);
      gl.uniform4f(line.u.uColor, t.c[0], t.c[1], t.c[2], Math.min(1, t.life));
      gl.drawArrays(gl.LINES, 0, 2);
    }
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 100));
  resize();

  const zoneL = $('zoneL'), zoneR = $('zoneR');
  const JOY_R = 55;

  zoneL.addEventListener('pointerdown', e => {
    if (joy.id !== null) return;
    joy.id = e.pointerId;
    joy.ox = e.clientX; joy.oy = e.clientY;
    joy.x = 0; joy.y = 0;
    zoneL.setPointerCapture(e.pointerId);
    ui.joyBase.style.left = e.clientX + 'px';
    ui.joyBase.style.top = e.clientY + 'px';
    ui.joyBase.classList.add('live');
    ui.joyKnob.style.transform = 'translate(-50%,-50%)';
  });
  zoneL.addEventListener('pointermove', e => {
    if (e.pointerId !== joy.id) return;
    let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
    const d = Math.hypot(dx, dy);
    if (d > JOY_R) { dx = dx / d * JOY_R; dy = dy / d * JOY_R; }
    joy.x = dx / JOY_R; joy.y = dy / JOY_R;
    ui.joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  });
  const joyEnd = e => {
    if (e.pointerId !== joy.id) return;
    joy.id = null; joy.x = 0; joy.y = 0;
    ui.joyBase.classList.remove('live');
  };
  zoneL.addEventListener('pointerup', joyEnd);
  zoneL.addEventListener('pointercancel', joyEnd);

  zoneR.addEventListener('pointerdown', e => {
    if (lookId !== null) return;
    lookId = e.pointerId;
    lookLX = e.clientX; lookLY = e.clientY;
    zoneR.setPointerCapture(e.pointerId);
  });
  zoneR.addEventListener('pointermove', e => {
    if (e.pointerId !== lookId) return;
    const sens = 0.005;
    player.yaw += (e.clientX - lookLX) * sens;
    player.pitch = clamp(player.pitch - (e.clientY - lookLY) * sens, -1.45, 1.45);
    lookLX = e.clientX; lookLY = e.clientY;
  });
  const lookEnd = e => { if (e.pointerId === lookId) lookId = null; };
  zoneR.addEventListener('pointerup', lookEnd);
  zoneR.addEventListener('pointercancel', lookEnd);

  ui.btnFire.addEventListener('pointerdown', e => {
    e.preventDefault();
    firing = true;
    ui.btnFire.classList.add('held');
  });
  const fireEnd = () => { firing = false; ui.btnFire.classList.remove('held'); };
  ui.btnFire.addEventListener('pointerup', fireEnd);
  ui.btnFire.addEventListener('pointercancel', fireEnd);
  $('btnReload').addEventListener('pointerdown', e => { e.preventDefault(); startReload(); });

  if (!IS_TOUCH) {
    canvas.addEventListener('click', () => {
      if (playing && !document.pointerLockElement) canvas.requestPointerLock();
    });
    document.addEventListener('mousemove', e => {
      if (document.pointerLockElement !== canvas) return;
      player.yaw += e.movementX * 0.0022;
      player.pitch = clamp(player.pitch - e.movementY * 0.0022, -1.45, 1.45);
    });
    document.addEventListener('mousedown', e => {
      if (document.pointerLockElement === canvas && e.button === 0) firing = true;
    });
    document.addEventListener('mouseup', e => { if (e.button === 0) firing = false; });
  }
  document.addEventListener('keydown', e => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    keys[e.code] = true;
    if (e.code === 'KeyR') startReload();
    if (e.code === 'Space' && playing) firing = true;
  });
  document.addEventListener('keyup', e => {
    keys[e.code] = false;
    if (e.code === 'Space') firing = false;
  });
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
  document.addEventListener('dblclick', e => e.preventDefault());

  function begin() {
    initAudio();
    if (AC && AC.state === 'suspended') AC.resume();
    resetGame();
    ui.overlay.hidden = true;
    ui.death.hidden = true;
    playing = true;
    if (IS_TOUCH && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }
  $('btnStart').addEventListener('click', begin);
  $('btnRetry').addEventListener('click', begin);

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (playing) update(dt);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
