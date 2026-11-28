(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('gl');
  const gl = canvas.getContext('webgl2', { antialias: false });

  if (!gl) {
    $('glerror').hidden = false;
    $('btnStart').disabled = true;
    return;
  }

  const IS_TOUCH = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  if (IS_TOUCH) document.body.classList.add('touch');

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rand = (a, b) => a + Math.random() * (b - a);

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
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.bindAttribLocation(p, 1, 'aNormal');
    gl.bindAttribLocation(p, 1, 'aUV');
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
uniform float uSky;
out vec4 o;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec3 dir = normalize(vWorld - uCamPos);
  if (uSky > 0.5) {
    float t = clamp(dir.y * 1.4 + 0.2, 0.0, 1.0);
    vec3 sky = mix(vec3(0.85, 0.45, 0.2), vec3(0.06, 0.08, 0.2), pow(t, 0.5));
    vec3 sun = normalize(vec3(0.5, 0.35, 0.2));
    float s = max(dot(dir, sun), 0.0);
    sky += vec3(1.0, 0.6, 0.3) * pow(s, 220.0) * 3.0;
    sky += vec3(0.95, 0.5, 0.25) * pow(s, 5.0) * 0.5;
    if (dir.y > 0.12) {
      float st = step(0.9985, hash(floor(dir.xz * 320.0)));
      sky += vec3(st) * 0.5 * smoothstep(0.12, 0.45, dir.y);
    }
    o = vec4(sky, 1.0);
    return;
  }
  vec3 N = normalize(vNormal);
  vec3 L = normalize(vec3(0.5, 0.5, 0.25));
  float diff = max(dot(N, L), 0.0);
  vec3 col = uColor * (0.6 + 0.4 * diff);
  if (uGrid > 0.5) {
    vec2 chk = floor(vWorld.xz * 0.5);
    float checker = mod(chk.x + chk.y, 2.0);
    col *= 0.88 + checker * 0.24;
    float n = hash(floor(vWorld.xz * 4.0));
    col *= 0.94 + n * 0.12;
    vec2 gp = vWorld.xz * 0.5;
    vec2 g = abs(fract(gp) - 0.5) / max(fwidth(gp), vec2(1e-4));
    float line = 1.0 - min(min(g.x, g.y), 1.0);
    col = mix(col, vec3(0.35, 0.5, 0.42), line * 0.35);
  } else {
    float n = hash(floor(vWorld.xz * 6.0) + floor(vWorld.y * 6.0));
    col *= 0.93 + n * 0.14;
  }
  col += uFlash * vec3(0.10, 0.08, 0.03);
  float d = distance(vWorld, uCamPos);
  float fog = clamp(d / 95.0, 0.0, 1.0);
  fog *= fog;
  o = vec4(mix(col, vec3(0.2, 0.14, 0.15), fog), 1.0);
}`;

  const fxVS = `#version 300 es
in vec3 aPos;
in vec2 aUV;
uniform mat4 uProj, uView;
out vec2 vUV;
void main() {
  vUV = aUV;
  gl_Position = uProj * uView * vec4(aPos, 1.0);
}`;

  const fxFS = `#version 300 es
precision highp float;
in vec2 vUV;
uniform vec4 uColor;
uniform float uSoft;
out vec4 o;
void main() {
  float a = uColor.a;
  if (uSoft > 0.5) a *= smoothstep(0.5, 0.18, length(vUV - 0.5));
  o = vec4(uColor.rgb, a);
}`;

  const postVS = `#version 300 es
out vec2 vUV;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUV = p * 0.5 + 0.5;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

  const postFS = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uTex;
uniform float uTime;
uniform float uHurt;
out vec4 o;
void main() {
  vec2 uv = vUV;
  vec2 d = uv - 0.5;
  float r2 = dot(d, d);
  float ab = 0.003 * r2 * 4.0;
  vec3 col;
  col.r = texture(uTex, uv + d * ab).r;
  col.g = texture(uTex, uv).g;
  col.b = texture(uTex, uv - d * ab).b;
  col = (col - 0.5) * 1.04 + 0.5;
  float vig = smoothstep(0.85, 0.2, length(d) * 1.35);
  col *= mix(0.8, 1.0, vig);
  float g = fract(sin(dot(uv + fract(uTime * 0.13), vec2(12.9898, 78.233))) * 43758.5453);
  col += (g - 0.5) * 0.04;
  float edge = smoothstep(0.45, 0.95, length(d) * 1.4);
  col = mix(col, vec3(col.r * 1.3 + 0.05, col.g * 0.55, col.b * 0.55), clamp(uHurt, 0.0, 1.0) * edge);
  o = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

  const scene = program(sceneVS, sceneFS);
  const fx = program(fxVS, fxFS);
  const post = program(postVS, postFS);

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
  function mat4RotX(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1]);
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

  const fxVao = gl.createVertexArray();
  gl.bindVertexArray(fxVao);
  const fxVbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, fxVbo);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
  gl.bindVertexArray(null);

  const postVao = gl.createVertexArray();

  let fbo = null, fboTex = null, fboDepth = null, fboW = 0, fboH = 0, postOk = true;
  function ensureFbo(w, h) {
    if (fbo && fboW === w && fboH === h) return;
    if (fboTex) { gl.deleteTexture(fboTex); gl.deleteRenderbuffer(fboDepth); gl.deleteFramebuffer(fbo); }
    fboTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, fboTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    fboDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, fboDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
    fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, fboDepth);
    postOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    fboW = w; fboH = h;
  }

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
    { x: -8,  z: -6,  s: 1.6, h: 4.2 },
    { x: 12,  z: 16,  s: 1.6, h: 4.2 },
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

  const SPEC = {
    grunt:  { hp: 100, spd: 2.2, score: 100, dmg: 6,  shoot: true,  melee: false, hitR: 0.55, headR: 0.3,  color: [0.85, 0.2, 0.18], head: [0.95, 0.3, 0.26], burst: 2 },
    rusher: { hp: 60,  spd: 4.4, score: 150, dmg: 12, shoot: false, melee: true,  hitR: 0.45, headR: 0.26, color: [0.95, 0.55, 0.1], head: [1.0, 0.65, 0.2], burst: 0 },
    heavy:  { hp: 280, spd: 1.5, score: 250, dmg: 11, shoot: true,  melee: false, hitR: 0.7,  headR: 0.34, color: [0.45, 0.3, 0.9],  head: [0.6, 0.45, 1.0], burst: 3 },
    boss:   { hp: 950, spd: 1.35, score: 1500, dmg: 16, shoot: true, melee: false, hitR: 1.05, headR: 0.55, color: [0.75, 0.12, 0.12], head: [0.9, 0.2, 0.15], burst: 5, scale: 1.9, boss: true },
  };

  const WPN = {
    rifle:   { name: 'TÜFEK',   dmg: 34, head: 90, mag: 30, res: 90,  rate: 0.11,  reload: 1.4, spread: 0.016, pellets: 1, kick: 0.005,  kickAds: 0.0025, snd: 'rifle' },
    shotgun: { name: 'POMPALI', dmg: 13, head: 26, mag: 6,  res: 30,  rate: 0.85,  reload: 2.2, spread: 0.05,  pellets: 8, kick: 0.014,  kickAds: 0.007,  snd: 'shotgun' },
    smg:     { name: 'HAFİ',    dmg: 18, head: 48, mag: 40, res: 160, rate: 0.065, reload: 1.7, spread: 0.026, pellets: 1, kick: 0.0035, kickAds: 0.0018, snd: 'smg' },
  };
  let arsenal = null;
  function newArsenal() {
    return {
      rifle:   { ammo: WPN.rifle.mag,   res: WPN.rifle.res },
      shotgun: { ammo: WPN.shotgun.mag, res: WPN.shotgun.res },
      smg:     { ammo: WPN.smg.mag,     res: WPN.smg.res },
    };
  }
  const wpn = () => WPN[player.weapon];

  const player = {
    x: 0, z: 10, vx: 0, vz: 0,
    yaw: Math.PI, pitch: 0,
    hp: 100, weapon: 'rifle', grenades: 2,
    reloading: 0, lastDamage: -99, bobPhase: 0,
  };
  let enemies = [];
  let corpses = [];
  let tracers = [];
  let particles = [];
  let pickups = [];
  let wave = 0, score = 0, kills = 0;
  let shotsFired = 0, shotsHit = 0, headshotHits = 0;
  let spawnQueue = [], spawnTimer = 0, resting = false, waveRest = 0;
  let firing = false, ads = false, sprint = false;
  let fireCooldown = 0, flash = 0, recoil = 0, recoilAccum = 0, shake = 0;
  let fovCur = 75;
  let combo = 0, comboTimer = 0;
  let grenadesArr = [], explosions = [];
  let paused = false;
  let multikill = 0, lastKillTime = -99, streak = 0;
  let sensMul = 1;
  let bestScore = 0;
  try { bestScore = +(localStorage.getItem('codfps_best') || 0); sensMul = clamp(+(localStorage.getItem('codfps_sens') || 1), 0.4, 2.2) || 1; } catch (e) {}
  let elapsed = 0, playing = false, dead = false;
  const keys = {};
  const joy = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
  let lookId = null, lookLX = 0, lookLY = 0;
  let muted = false;

  const ui = {
    healthbar: $('healthbar'), score: $('score'), kills: $('kills'), wave: $('wave'),
    ecount: $('ecount'), ammo: $('ammo'), banner: $('banner'),
    vignette: $('vignette'), hitmarker: $('hitmarker'), overlay: $('overlay'),
    death: $('death'), joyBase: $('joyBase'), joyKnob: $('joyKnob'),
    btnFire: $('btnFire'), dmgdir: $('dmgdir'), popups: $('popups'), combo: $('combo'),
    crosshair: $('crosshair'),
    statAcc: $('statAcc'), statHead: $('statHead'), statScore: $('statScore'), statKills: $('statKills'), statWave: $('statWave'),
    wname: $('wname'), nadeCt: $('nadeCt'), bossbar: $('bossbar'), bossfill: $('bossfill'), announce: $('announce'),
    minimap: $('minimap'), pause: $('pause'), menuBest: $('menuBest'), bestScore: $('bestScore'), newRec: $('newRec'),
  };
  let lastScore = -1, lastKills = -1, lastAmmoTxt = '', lastHp = -1, lastEcount = -1;
  let hmTimer = 0, chTimer = 0;

  function banner(text) {
    ui.banner.textContent = text;
    ui.banner.classList.remove('show');
    void ui.banner.offsetWidth;
    ui.banner.classList.add('show');
  }
  function announce(text) {
    ui.announce.textContent = text;
    ui.announce.classList.remove('show');
    void ui.announce.offsetWidth;
    ui.announce.classList.add('show');
  }
  function hitmark(head) {
    ui.hitmarker.classList.toggle('head', !!head);
    ui.hitmarker.classList.add('on');
    clearTimeout(hmTimer);
    hmTimer = setTimeout(() => ui.hitmarker.classList.remove('on'), 120);
  }
  function crosshairKick() {
    ui.crosshair.classList.add('fire');
    clearTimeout(chTimer);
    chTimer = setTimeout(() => ui.crosshair.classList.remove('fire'), 90);
  }

  function project(p, view, proj) {
    const vx = view[0]*p[0]+view[4]*p[1]+view[8]*p[2]+view[12];
    const vy = view[1]*p[0]+view[5]*p[1]+view[9]*p[2]+view[13];
    const vz = view[2]*p[0]+view[6]*p[1]+view[10]*p[2]+view[14];
    const vw = view[3]*p[0]+view[7]*p[1]+view[11]*p[2]+view[15];
    if (vw <= 0.01) return null;
    const cx = proj[0]*vx, cy = proj[5]*vy;
    const cz = proj[10]*vz + proj[14]*vw;
    const cw = -vz;
    if (cw <= 0.01 || cz / cw > 1) return null;
    return [
      (cx / cw * 0.5 + 0.5) * innerWidth,
      (-cy / cw * 0.5 + 0.5) * innerHeight,
    ];
  }

  function popup(worldPos, text, head) {
    const { f, r, u } = camBasis();
    const eye = [player.x, 1.7, player.z];
    const proj = mat4Persp(fovCur * Math.PI / 180, innerWidth / Math.max(1, innerHeight), 0.05, 200);
    const view = viewMatrix(eye, r, u, f);
    const s = project(worldPos, view, proj);
    if (!s) return;
    const el = document.createElement('div');
    el.className = 'popup' + (head ? ' head' : '');
    el.textContent = text;
    el.style.left = s[0] + 'px';
    el.style.top = s[1] + 'px';
    ui.popups.appendChild(el);
    setTimeout(() => el.remove(), 800);
  }

  let AC = null, master = null, noiseBuf = null, musicGain = null, droneNodes = [];
  function initAudio() {
    if (AC) return;
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      master = AC.createGain();
      master.gain.value = muted ? 0 : 0.35;
      master.connect(AC.destination);
      noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      musicGain = AC.createGain();
      musicGain.gain.value = 0.16;
      musicGain.connect(master);
      const f = AC.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 260;
      f.connect(musicGain);
      for (const freq of [55, 55.4, 82.5]) {
        const o = AC.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = freq;
        const g = AC.createGain();
        g.gain.value = 0.3;
        o.connect(g); g.connect(f);
        o.start();
        droneNodes.push(o);
      }
    } catch (e) { AC = null; }
  }
  function playNoise(vol, dur, freq, delay) {
    if (!AC) return;
    const src = AC.createBufferSource();
    src.buffer = noiseBuf;
    const f = AC.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = AC.createGain();
    const t = AC.currentTime + (delay || 0);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t);
    src.stop(t + dur + 0.05);
  }
  function playTone(freq, dur, vol, type, delay, slide) {
    if (!AC) return;
    const o = AC.createOscillator();
    o.type = type || 'square';
    const t = AC.currentTime + (delay || 0);
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    const g = AC.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  const sndShoot = w => {
    if (w === 'shotgun') {
      playNoise(0.55, 0.18, 1300);
      playNoise(0.3, 0.3, 320);
      playTone(85, 0.13, 0.3, 'sawtooth', 0, 38);
    } else if (w === 'smg') {
      playNoise(0.26, 0.05, 3400);
      playNoise(0.14, 0.09, 600);
      playTone(190, 0.04, 0.14, 'sawtooth', 0, 100);
    } else {
      playNoise(0.4, 0.08, 2600);
      playNoise(0.22, 0.16, 500);
      playTone(140, 0.07, 0.2, 'sawtooth', 0, 60);
    }
  };
  const sndBoom = () => {
    playNoise(0.75, 0.55, 200);
    playNoise(0.4, 0.2, 900);
    playTone(55, 0.55, 0.5, 'sine', 0, 28);
  };
  const sndThrow = () => playNoise(0.14, 0.1, 1400);
  const sndSwap = () => playTone(420, 0.04, 0.14, 'square');
  const sndEnemy = d => playNoise(clamp(0.26 * (1 - d / 30), 0.03, 0.26), 0.1, 700);
  const sndHit = head => {
    playTone(head ? 1400 : 1100, 0.05, 0.22, 'square');
    if (head) playTone(1900, 0.06, 0.18, 'square', 0.05);
  };
  const sndKill = () => playTone(300, 0.25, 0.2, 'sawtooth', 0, 70);
  const sndHurt = () => playTone(90, 0.2, 0.4, 'sine');
  const sndMelee = () => playNoise(0.3, 0.12, 350);
  const sndPickup = () => { playTone(600, 0.07, 0.2, 'sine'); playTone(1200, 0.1, 0.2, 'sine', 0.07); };
  const sndReload = () => {
    const k = player.weapon === 'shotgun' ? 0.6 : player.weapon === 'smg' ? 1.2 : 1;
    playTone(700 * k, 0.04, 0.18, 'square');
    playTone(500 * k, 0.04, 0.18, 'square', 0.5);
    playTone(900 * k, 0.05, 0.2, 'square', 1.1);
  };
  const sndDry = () => playTone(500, 0.03, 0.15, 'square');

  let musicTimer = null, musicTick = 0;
  function startMusic() {
    if (!AC || musicTimer) return;
    musicTimer = setInterval(() => {
      if (!playing || paused) return;
      musicTick++;
      if (musicTick % 8 === 0) playTone(110, 0.3, 0.5, 'sine', 0, 38);
      if (musicTick % 8 === 4) playTone(90, 0.25, 0.35, 'sine', 0, 36);
      if (musicTick % 2 === 1) playNoise(0.04, 0.04, 7000);
    }, 250);
  }
  function stopMusic() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  }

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
    const a = arsenal[player.weapon];
    if (player.reloading > 0 || a.ammo === wpn().mag || a.res <= 0) return;
    player.reloading = wpn().reload;
    sndReload();
  }

  function switchWeapon(w) {
    if (!WPN[w] || w === player.weapon || player.reloading > 0) return;
    player.weapon = w;
    sndSwap();
    updateWeaponBar();
    lastAmmoTxt = '';
  }

  function updateWeaponBar() {
    ui.wname.textContent = wpn().name;
    $('btnW1').classList.toggle('active', player.weapon === 'rifle');
    $('btnW2').classList.toggle('active', player.weapon === 'shotgun');
    $('btnW3').classList.toggle('active', player.weapon === 'smg');
  }

  function throwNade() {
    if (player.grenades <= 0 || !playing || paused || dead) return;
    player.grenades--;
    ui.nadeCt.textContent = player.grenades;
    const { f } = camBasis();
    grenadesArr.push({
      x: player.x + f[0] * 0.6, y: 1.55, z: player.z + f[2] * 0.6,
      vx: f[0] * 12, vy: f[1] * 12 + 2.6, vz: f[2] * 12,
      fuse: 2.3, spin: Math.random() * 6,
    });
    sndThrow();
  }

  function explode(x, y, z) {
    explosions.push({ x, z, t: 0 });
    burst([x, 0.9, z], [1, 0.6, 0.2], 26, 8);
    burst([x, 1.3, z], [0.35, 0.35, 0.38], 16, 4.5);
    shake = Math.min(1.2, shake + 0.7);
    sndBoom();
    const R = 7;
    for (const e of enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d < R) {
        const dmg = Math.round(140 * (1 - d / R) + 20);
        e.hp -= dmg;
        e.flash = 1;
        popup([e.x, 1.5, e.z], '-' + dmg, false);
        if (e.hp <= 0) killEnemy(e, [e.x, 1.2, e.z]);
      }
    }
    const pd = Math.hypot(player.x - x, player.z - z);
    if (pd < R * 0.7) damagePlayer(Math.round(28 * (1 - pd / (R * 0.7))) + 2, x, z);
  }

  function raySphere(o, d, c, r) {
    const ox = o[0]-c[0], oy = o[1]-c[1], oz = o[2]-c[2];
    const b = ox*d[0] + oy*d[1] + oz*d[2];
    const disc = b*b - (ox*ox + oy*oy + oz*oz - r*r);
    if (disc < 0) return -1;
    const t = -b - Math.sqrt(disc);
    return t >= 0 ? t : -1;
  }

  function burst(pos, color, n, spd) {
    for (let i = 0; i < n; i++) {
      particles.push({
        p: pos.slice(),
        v: [rand(-1,1)*spd, rand(0.5,1.5)*spd, rand(-1,1)*spd],
        life: 1, size: rand(0.05, 0.12), c: color,
      });
    }
  }

  function fire() {
    if (player.reloading > 0) return;
    const a = arsenal[player.weapon];
    const W = wpn();
    if (a.ammo <= 0) {
      sndDry();
      if (a.res > 0) startReload();
      return;
    }
    a.ammo--;
    shotsFired++;
    fireCooldown = W.rate;
    flash = 1;
    recoil = 1;
    recoilAccum = Math.min(0.08, recoilAccum + (ads ? W.kickAds : W.kick));
    player.pitch = clamp(player.pitch + (ads ? W.kickAds : W.kick), -1.45, 1.45);
    crosshairKick();
    sndShoot(W.snd);
    const { f, r, u } = camBasis();
    const spd2 = Math.hypot(player.vx, player.vz);
    const baseSpread = W.spread * (ads ? 0.28 : 1) + spd2 * 0.0035 + (sprint ? 0.02 : 0);
    const eye = [player.x, 1.7, player.z];
    const inflate = IS_TOUCH && !ads ? 0.13 : 0;
    const muzzle = [
      eye[0] + f[0]*0.55 + r[0]*(ads ? 0.04 : 0.22),
      eye[1] + f[1]*0.55 - (ads ? 0.12 : 0.2),
      eye[2] + f[2]*0.55 + r[2]*(ads ? 0.04 : 0.22),
    ];
    const dmgAcc = new Map();
    let anyHead = false, hitAny = false;
    for (let pel = 0; pel < W.pellets; pel++) {
      const spread = baseSpread;
      let dir = [
        f[0] + r[0]*rand(-1,1)*spread + u[0]*rand(-1,1)*spread,
        f[1] + u[1]*rand(-1,1)*spread,
        f[2] + r[2]*rand(-1,1)*spread + u[2]*rand(-1,1)*spread,
      ];
      const dl = Math.hypot(dir[0], dir[1], dir[2]);
      dir = dir.map(v => v / dl);

      if (IS_TOUCH) {
        let steer = null, bestAng = 0.075;
        for (const e of enemies) {
          const to = [e.x - player.x, -0.6, e.z - player.z];
          const d = Math.hypot(to[0], to[1], to[2]);
          if (d > 40) continue;
          const dot = (to[0]*dir[0] + to[1]*dir[1] + to[2]*dir[2]) / d;
          const ang = Math.acos(clamp(dot, -1, 1));
          if (ang < bestAng) { bestAng = ang; steer = to.map(v => v / d); }
        }
        if (steer && !ads) {
          dir = [
            dir[0] + (steer[0] - dir[0]) * 0.85,
            dir[1] + (steer[1] - dir[1]) * 0.85,
            dir[2] + (steer[2] - dir[2]) * 0.85,
          ];
          const fl2 = Math.hypot(dir[0], dir[1], dir[2]);
          dir = dir.map(v => v / fl2);
        }
      }

      let best = null;
      for (const e of enemies) {
        if (e.dead) continue;
        const s = SPEC[e.type];
        const tHead = raySphere(eye, dir, [e.x, 1.62 * (s.scale || 1), e.z], s.headR + inflate);
        const tBody = raySphere(eye, dir, [e.x, 1.0 * (s.scale || 1), e.z], s.hitR + inflate);
        let t = -1, head = false;
        if (tHead >= 0 && (tBody < 0 || tHead <= tBody + 0.2)) { t = tHead; head = true; }
        else if (tBody >= 0) t = tBody;
        if (t >= 0 && (!best || t < best.t)) best = { e, t, head };
      }
      if (best) {
        hitAny = true;
        if (best.head) anyHead = true;
        const end = [eye[0]+dir[0]*best.t, eye[1]+dir[1]*best.t, eye[2]+dir[2]*best.t];
        const dmg = best.head ? W.head : W.dmg;
        const acc = dmgAcc.get(best.e) || { dmg: 0, end, head: false };
        acc.dmg += dmg;
        acc.head = acc.head || best.head;
        dmgAcc.set(best.e, acc);
        burst(end, best.head ? [1, 0.3, 0.2] : [1, 0.7, 0.3], 4, 2);
        tracers.push({ a: muzzle, b: end, life: 1, c: [1, 0.85, 0.4] });
      } else if (W.pellets <= 2) {
        tracers.push({ a: muzzle, b: [eye[0]+dir[0]*60, eye[1]+dir[1]*60, eye[2]+dir[2]*60], life: 1, c: [1, 0.85, 0.4] });
      }
    }
    if (hitAny) {
      shotsHit++;
      if (anyHead) headshotHits++;
      hitmark(anyHead);
      sndHit(anyHead);
    }
    for (const [e, acc] of dmgAcc) {
      if (e.dead) continue;
      e.hp -= acc.dmg;
      e.flash = 1;
      if (e.hp <= 0) killEnemy(e, acc.end);
      else popup(acc.end, '-' + acc.dmg, acc.head);
    }
  }

  function enemyShoot(e, s, ux, uz, dist) {
    e.muzzle = 1;
    const from = [e.x + ux * 0.4, 1.4 * (s.scale || 1), e.z + uz * 0.4];
    const hitChance = Math.max(0.1, 0.45 - dist * 0.014);
    if (Math.random() < hitChance) {
      tracers.push({ a: from, b: [player.x, 1.3, player.z], life: 1, c: [1, 0.4, 0.25] });
      damagePlayer(s.dmg + Math.floor(wave / 2), e.x, e.z);
    } else {
      const to = [player.x + rand(-1.5,1.5), rand(0.4,2.4), player.z + rand(-1.5,1.5)];
      tracers.push({ a: from, b: to, life: 1, c: [1, 0.4, 0.25] });
    }
    sndEnemy(dist);
  }

  function killEnemy(e, at) {
    const s = SPEC[e.type];
    combo = comboTimer > 0 ? Math.min(5, combo + 1) : 1;
    comboTimer = 3;
    const pts = s.score * combo;
    score += pts;
    kills++;
    streak++;
    e.dead = true;
    corpses.push({ x: e.x, z: e.z, yaw: e.yaw, type: e.type, t: 0 });
    popup(at || [e.x, 1.4 * (s.scale || 1), e.z], '+' + pts + (combo > 1 ? ' x' + combo : ''), false);
    burst([e.x, 1.1 * (s.scale || 1), e.z], s.color, s.boss ? 30 : 12, s.boss ? 5 : 3);
    sndKill();
    if (combo >= 3) banner('x' + combo + ' KOMBO!');
    if (e.type === 'boss') { banner('BOSS DÜŞTÜ! +' + pts); score += 500; }
    if (elapsed - lastKillTime < 2.2) {
      multikill++;
      if (multikill === 2) announce('ÇİFT ÖLDÜRME');
      else if (multikill === 3) announce('ÜÇLÜ ÖLDÜRME!');
      else if (multikill >= 4) announce('ACIMASIZ! x' + multikill);
    } else multikill = 1;
    lastKillTime = elapsed;
    if (streak === 5) announce('SERİ: 5 KILL');
    else if (streak === 10) announce('EFSANE: 10 KILL!');
    else if (streak === 15) announce('ÖLÜMSÜZ: 15 KILL!!');
    if (Math.random() < 0.35) {
      pickups.push({
        x: e.x, z: e.z,
        kind: player.hp < 60 || Math.random() < 0.6 ? 'med' : 'ammo',
        seed: Math.random() * 10,
      });
    }
  }

  function damagePlayer(d, fromX, fromZ) {
    if (dead) return;
    player.hp -= d;
    player.lastDamage = elapsed;
    shake = Math.min(1, shake + 0.5);
    sndHurt();
    if (fromX !== undefined) {
      const rel = Math.atan2(fromX - player.x, -(fromZ - player.z)) - player.yaw;
      ui.dmgdir.style.transform = `rotate(${rel}rad)`;
      ui.dmgdir.dataset.t = elapsed;
    }
    if (player.hp <= 0) {
      player.hp = 0;
      dead = true;
      playing = false;
      stopMusic();
      let newRec = false;
      if (score > bestScore) { bestScore = score; newRec = true; try { localStorage.setItem('codfps_best', bestScore); } catch (e) {} }
      ui.statScore.textContent = score;
      ui.statKills.textContent = kills;
      ui.statWave.textContent = wave;
      ui.statHead.textContent = headshotHits;
      ui.statAcc.textContent = shotsFired > 0 ? Math.round(shotsHit / shotsFired * 100) + '%' : '0%';
      ui.bestScore.textContent = bestScore;
      ui.newRec.hidden = !newRec;
      ui.bossbar.classList.remove('on');
      ui.death.hidden = false;
      if (document.pointerLockElement) document.exitPointerLock();
    }
  }

  function waveComposition(n) {
    const q = [];
    if (n % 5 === 0) {
      q.push('boss');
      for (let i = 0; i < 2 + Math.floor(n / 5); i++) q.push('grunt');
      for (let i = 0; i < Math.floor(n / 5) + 1; i++) q.push('rusher');
      if (n >= 10) q.push('heavy');
    } else {
      for (let i = 0; i < 3 + n; i++) q.push('grunt');
      if (n >= 2) for (let i = 0; i < n - 1; i++) q.push('rusher');
      if (n >= 4) for (let i = 0; i < Math.floor((n - 2) / 2); i++) q.push('heavy');
    }
    for (let i = q.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [q[i], q[j]] = [q[j], q[i]];
    }
    return q;
  }

  function spawnEnemy(type) {
    let x = 0, z = 0;
    for (let tries = 0; tries < 10; tries++) {
      const a = Math.random() * Math.PI * 2;
      const d = 22 + Math.random() * 6;
      x = Math.cos(a) * d;
      z = Math.sin(a) * d;
      const dx = x - player.x, dz = z - player.z;
      if (dx*dx + dz*dz > 144) break;
    }
    const s = SPEC[type];
    const hpMul = s.boss ? 1 + (Math.floor(wave / 5) - 1) * 0.35 : 1 + (wave - 1) * 0.12;
    enemies.push({
      type, x, z,
      hp: s.hp * hpMul,
      maxHp: s.hp * hpMul,
      nextShot: elapsed + rand(1, 2.5),
      nextBurst: 0,
      burst: 0,
      nextMelee: 0,
      muzzle: 0,
      flash: 0, seed: Math.random() * 10, phase: Math.random() * 6,
      yaw: 0, dead: false,
    });
  }

  function startWave() {
    wave++;
    spawnQueue = waveComposition(wave);
    spawnTimer = 0.3;
    if (wave % 5 === 0) banner('⚠ DALGA ' + wave + ' — BOSS!');
    else banner('DALGA ' + wave);
  }

  function resetGame() {
    Object.assign(player, {
      x: 0, z: 10, vx: 0, vz: 0, yaw: Math.PI, pitch: 0,
      hp: 100, weapon: 'rifle', grenades: 2,
      reloading: 0, lastDamage: -99, bobPhase: 0,
    });
    arsenal = newArsenal();
    enemies = [];
    corpses = [];
    tracers = [];
    particles = [];
    pickups = [];
    grenadesArr = [];
    explosions = [];
    wave = 0; score = 0; kills = 0;
    shotsFired = 0; shotsHit = 0; headshotHits = 0;
    spawnQueue = []; spawnTimer = 0; resting = false; waveRest = 0.5;
    firing = false; ads = false; sprint = false;
    fireCooldown = 0; flash = 0; recoil = 0; recoilAccum = 0; shake = 0;
    fovCur = 75;
    combo = 0; comboTimer = 0;
    multikill = 0; lastKillTime = -99; streak = 0;
    elapsed = 0; dead = false;
    paused = false;
    ui.dmgdir.style.opacity = 0;
    ui.nadeCt.textContent = player.grenades;
    ui.newRec.hidden = true;
    updateWeaponBar();
    lastAmmoTxt = '';
    lastHp = -1;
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
    sprint = !ads && (keys.ShiftLeft || keys.ShiftRight || (IS_TOUCH && iy > 0.92 && !firing));
    const moveSpd = ads ? 4 : sprint ? 10 : 7;
    const cy = Math.cos(player.yaw), sy = Math.sin(player.yaw);
    const tvx = (sy * iy + cy * ix) * moveSpd;
    const tvz = (-cy * iy + sy * ix) * moveSpd;
    const k = Math.min(1, dt * 10);
    player.vx += (tvx - player.vx) * k;
    player.vz += (tvz - player.vz) * k;
    let nx = player.x + player.vx * dt;
    let nz = player.z + player.vz * dt;
    [nx, nz] = collideCircle(nx, nz, 0.5);
    player.x = nx; player.z = nz;
    const spd = Math.hypot(player.vx, player.vz);
    player.bobPhase += spd * dt * (sprint ? 2.4 : 1.7);

    const fovTarget = ads ? 52 : sprint && spd > 6 ? 82 : 75;
    fovCur += (fovTarget - fovCur) * Math.min(1, dt * 10);

    fireCooldown -= dt;
    flash = Math.max(0, flash - dt * 9);
    recoil = Math.max(0, recoil - dt * 7);
    shake = Math.max(0, shake - dt * 3);
    if (recoilAccum > 0) {
      const rec = Math.min(recoilAccum, dt * 0.14);
      player.pitch = clamp(player.pitch - rec, -1.45, 1.45);
      recoilAccum -= rec;
    }
    if (firing && fireCooldown <= 0) fire();
    if (player.reloading > 0) {
      player.reloading -= dt;
      if (player.reloading <= 0) {
        player.reloading = 0;
        const a = arsenal[player.weapon];
        const need = wpn().mag - a.ammo;
        const take = Math.min(need, a.res);
        a.ammo += take;
        a.res -= take;
        playTone(900, 0.05, 0.2, 'square');
      }
    }
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) combo = 0;
    }
    ui.combo.style.opacity = comboTimer > 0 && combo > 1 ? 1 : 0;
    if (combo > 1) ui.combo.textContent = 'x' + combo;

    for (const c of corpses) c.t += dt * 1.6;
    corpses = corpses.filter(c => c.t < 1.3);

    for (const e of enemies) {
      if (e.dead) continue;
      e.flash = Math.max(0, e.flash - dt * 6);
      e.muzzle = Math.max(0, e.muzzle - dt * 7);
      const dx = player.x - e.x, dz = player.z - e.z;
      const dist = Math.hypot(dx, dz) || 1;
      const ux = dx / dist, uz = dz / dist;
      e.yaw = Math.atan2(dx, dz);
      const s = SPEC[e.type];
      const spdE = Math.min(5.5, (s.spd + wave * 0.05));
      let mx = 0, mz = 0;
      const keepDist = s.melee ? 0.8 : s.boss ? 11 : 9;
      if (dist > keepDist) { mx = ux * spdE; mz = uz * spdE; }
      else if (!s.melee) {
        const strafe = Math.sin(elapsed * 1.3 + e.seed) * 1.4;
        mx = -uz * strafe; mz = ux * strafe;
      }
      if (s.melee && dist > 3) {
        const zig = Math.sin(elapsed * 3.2 + e.seed) * 0.45;
        mx += -uz * spdE * zig;
        mz += ux * spdE * zig;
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
      e.phase += Math.hypot(mx, mz) * dt * 3;

      if (s.melee && dist < 1.4 && elapsed >= e.nextMelee) {
        e.nextMelee = elapsed + 0.9;
        sndMelee();
        damagePlayer(s.dmg + Math.floor(wave / 3), e.x, e.z);
        player.vx += ux * 5;
        player.vz += uz * 5;
      } else if (s.shoot && dist < 26) {
        if (e.burst > 0) {
          if (elapsed >= e.nextBurst) {
            e.burst--;
            e.nextBurst = elapsed + 0.16;
            enemyShoot(e, s, ux, uz, dist);
          }
        } else if (elapsed >= e.nextShot) {
          e.burst = s.burst;
          e.nextShot = elapsed + rand(1.8, 3.2);
          e.nextBurst = elapsed;
        }
      }
    }
    enemies = enemies.filter(e => !e.dead);

    for (const g of grenadesArr) {
      g.fuse -= dt;
      g.vy -= 22 * dt;
      let gnx = g.x + g.vx * dt, gnz = g.z + g.vz * dt;
      g.y += g.vy * dt;
      if (g.y < 0.12) { g.y = 0.12; g.vy = -g.vy * 0.35; g.vx *= 0.65; g.vz *= 0.65; }
      const glim = ARENA - 0.5;
      if (gnx < -glim || gnx > glim) { g.vx *= -0.5; gnx = clamp(gnx, -glim, glim); }
      if (gnz < -glim || gnz > glim) { g.vz *= -0.5; gnz = clamp(gnz, -glim, glim); }
      [gnx, gnz] = collideCircle(gnx, gnz, 0.15);
      g.x = gnx; g.z = gnz;
      g.spin += dt * 9;
      if (g.fuse <= 0) { g.dead = true; explode(g.x, g.y, g.z); }
    }
    grenadesArr = grenadesArr.filter(g => !g.dead);

    for (const bo of explosions) bo.t += dt;
    explosions = explosions.filter(bo => bo.t < 0.55);

    for (const t of tracers) t.life -= dt * 6;
    tracers = tracers.filter(t => t.life > 0);

    for (const p of particles) {
      p.p[0] += p.v[0] * dt;
      p.p[1] += p.v[1] * dt;
      p.p[2] += p.v[2] * dt;
      p.v[1] -= 9 * dt;
      p.life -= dt * 2.2;
    }
    particles = particles.filter(p => p.life > 0);

    for (const pk of pickups) {
      const dx = player.x - pk.x, dz = player.z - pk.z;
      if (dx*dx + dz*dz < 1.44) {
        if (pk.kind === 'med') {
          player.hp = Math.min(100, player.hp + 40);
          popup([pk.x, 1.2, pk.z], '+40 CAN', false);
        } else {
          const a2 = arsenal[player.weapon];
          a2.res += 45;
          popup([pk.x, 1.2, pk.z], '+45 CEPHANE', false);
        }
        sndPickup();
        pk.dead = true;
      }
    }
    pickups = pickups.filter(p => !p.dead);

    if (elapsed - player.lastDamage > 4 && player.hp < 100) {
      player.hp = Math.min(100, player.hp + 14 * dt);
    }

    if (spawnQueue.length > 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnEnemy(spawnQueue.pop());
        spawnTimer = Math.max(0.4, 1.0 - wave * 0.05);
      }
    } else if (enemies.length === 0) {
      if (!resting) {
        resting = true;
        waveRest = 3;
        if (wave > 0) {
          banner('DALGA TEMİZLENDİ  +' + wave * 100);
          score += wave * 100;
          if (player.grenades < 3) {
            player.grenades++;
            ui.nadeCt.textContent = player.grenades;
          }
        }
      } else {
        waveRest -= dt;
        if (waveRest <= 0) { resting = false; startWave(); }
      }
    }

    const dmgFade = Math.max(0, 1 - (elapsed - player.lastDamage) * 1.6);
    const lowHp = player.hp < 30 && !dead ? 0.25 + 0.15 * Math.sin(elapsed * 6) : 0;
    const hurtLevel = Math.min(1, dmgFade * 0.9 + lowHp * 0.8);
    ui.vignette.style.opacity = hurtLevel;
    if (elapsed - +(ui.dmgdir.dataset.t || -99) < 1) {
      ui.dmgdir.style.opacity = 1 - (elapsed - +ui.dmgdir.dataset.t);
    } else {
      ui.dmgdir.style.opacity = 0;
    }

    const hp = Math.max(0, Math.round(player.hp));
    if (hp !== lastHp) {
      lastHp = hp;
      ui.healthbar.style.width = hp + '%';
      ui.healthbar.style.background = hp > 50 ? '#35d07f' : hp > 25 ? '#ffd24a' : '#ff5252';
    }
    if (score !== lastScore) { lastScore = score; ui.score.textContent = score; }
    if (kills !== lastKills) { lastKills = kills; ui.kills.textContent = kills; }
    const ec = enemies.length + spawnQueue.length;
    if (ec !== lastEcount) { lastEcount = ec; ui.ecount.textContent = ec; }
    const at = player.reloading > 0 ? 'DOLDURULUYOR…' : arsenal[player.weapon].ammo + ' / ' + arsenal[player.weapon].res;
    if (at !== lastAmmoTxt) {
      lastAmmoTxt = at;
      ui.ammo.textContent = at;
      ui.ammo.classList.toggle('low', player.reloading <= 0 && arsenal[player.weapon].ammo <= 6);
      ui.ammo.classList.toggle('reloading', player.reloading > 0);
    }

    const boss = enemies.find(e => e.type === 'boss' && !e.dead);
    if (boss) {
      ui.bossbar.classList.add('on');
      ui.bossfill.style.width = clamp(boss.hp / boss.maxHp * 100, 0, 100) + '%';
    } else {
      ui.bossbar.classList.remove('on');
    }

    drawMinimap();
  }

  function drawMesh(mesh, model, color, grid, fl, sky) {
    gl.uniformMatrix4fv(scene.u.uModel, false, model);
    gl.uniform3fv(scene.u.uColor, color);
    gl.uniform1f(scene.u.uGrid, grid || 0);
    gl.uniform1f(scene.u.uFlash, fl || 0);
    gl.uniform1f(scene.u.uSky, sky || 0);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  }

  function part(base, ox, oy, oz, sx, sy, sz, color) {
    const m = mat4Mul(mat4Mul(base, mat4Trans(ox, oy, oz)), mat4Scale(sx, sy, sz));
    drawMesh(boxMesh, m, color);
  }

  function drawRig(type, x, z, yaw, phase, fl, fall, sink) {
    const s = SPEC[type];
    const body = [s.color[0] + fl, s.color[1] + fl * 0.3, s.color[2] + fl * 0.3];
    let base = mat4Mul(mat4Trans(x, -(sink || 0), z), mat4RotY(yaw));
    if (fall) base = mat4Mul(base, mat4RotX(-fall));
    const k = s.scale || 1;
    if (k !== 1) base = mat4Mul(base, mat4Scale(k, k, k));
    const sw = Math.sin(phase) * 0.14;
    const dark = [0.16, 0.16, 0.19];
    part(base, -0.16, 0.4, sw, 0.2, 0.8, 0.22, dark);
    part(base, 0.16, 0.4, -sw, 0.2, 0.8, 0.22, dark);
    part(base, 0, 1.15, 0, 0.62, 0.7, 0.36, body);
    part(base, 0, 1.15, 0.02, 0.5, 0.28, 0.4, [body[0]*0.6, body[1]*0.6, body[2]*0.6]);
    part(base, 0, 1.62, 0, 0.34, 0.32, 0.34, s.head);
    part(base, 0, 1.64, 0.18, 0.24, 0.1, 0.02, [0.2, 1, 0.9]);
    part(base, -0.42, 1.2, -sw * 0.6, 0.14, 0.55, 0.16, body);
    part(base, 0.42, 1.2, sw * 0.6, 0.14, 0.55, 0.16, body);
    part(base, 0.3, 1.25, 0.35, 0.1, 0.1, 0.6, [0.1, 0.1, 0.12]);
    if (s.boss) {
      part(base, -0.46, 1.52, 0, 0.22, 0.22, 0.34, [0.28, 0.26, 0.34]);
      part(base, 0.46, 1.52, 0, 0.22, 0.22, 0.34, [0.28, 0.26, 0.34]);
      part(base, 0, 1.86, 0, 0.14, 0.1, 0.14, [1, 0.15, 0.1]);
    }
  }

  function drawGun(f, r, u) {
    const bobX = Math.sin(player.bobPhase * Math.PI) * 0.012;
    const bobY = Math.abs(Math.cos(player.bobPhase * Math.PI)) * 0.012;
    const reloadDip = player.reloading > 0
      ? Math.sin(Math.PI * clamp(1 - player.reloading / 1.4, 0, 1)) * 0.25
      : 0;
    const hipR = ads ? 0.045 : 0.26 + bobX;
    const hipY = ads ? -0.155 : -0.24 + bobY;
    const gp = [
      player.x + f[0]*0.5 + r[0]*hipR,
      1.7 + f[1]*0.5 + hipY - recoil*0.04 - reloadDip,
      player.z + f[2]*0.5 + r[2]*hipR,
    ];
    const base = mat4Mul(mat4Trans(gp[0], gp[1], gp[2]), mat4RotY(player.yaw));
    const dark = [0.38, 0.4, 0.46];
    const grip = [0.5, 0.4, 0.3];
    if (player.weapon === 'shotgun') {
      part(base, 0, 0, 0.05, 0.09, 0.11, 0.4, [0.42, 0.32, 0.24]);
      part(base, 0, 0.02, 0.36, 0.05, 0.05, 0.34, [0.3, 0.31, 0.36]);
      part(base, 0, -0.06, 0.3, 0.07, 0.07, 0.18, [0.36, 0.27, 0.19]);
      part(base, 0, -0.11, -0.06, 0.05, 0.15, 0.1, [0.42, 0.32, 0.24]);
    } else if (player.weapon === 'smg') {
      part(base, 0, 0, 0.02, 0.075, 0.11, 0.24, dark);
      part(base, 0, 0.01, 0.2, 0.04, 0.04, 0.16, [0.28, 0.29, 0.34]);
      part(base, 0, -0.13, 0.04, 0.05, 0.18, 0.06, [0.24, 0.25, 0.3]);
      part(base, 0, -0.11, -0.04, 0.05, 0.14, 0.07, grip);
      part(base, 0, 0.08, 0, 0.03, 0.035, 0.08, [0.55, 0.58, 0.65]);
    } else {
      part(base, 0, 0, 0.05, 0.07, 0.1, 0.34, dark);
      part(base, 0, -0.01, 0.3, 0.045, 0.045, 0.3, [0.28, 0.29, 0.34]);
      part(base, 0, -0.11, -0.02, 0.05, 0.15, 0.08, grip);
      part(base, 0, 0.08, 0.02, 0.03, 0.04, 0.1, [0.55, 0.58, 0.65]);
      part(base, 0, 0.015, -0.16, 0.06, 0.07, 0.1, grip);
    }
    if (flash > 0.05) {
      const s = 0.16 * flash;
      part(base, 0, 0, 0.5 + 0.1 * flash, s, s, s * 1.6, [1, 0.8, 0.3]);
    }
  }

  const mmx = ui.minimap.getContext('2d');
  function drawMinimap() {
    const S = ui.minimap.width;
    mmx.clearRect(0, 0, S, S);
    mmx.save();
    mmx.beginPath();
    mmx.arc(S / 2, S / 2, S / 2 - 1, 0, Math.PI * 2);
    mmx.clip();
    mmx.fillStyle = 'rgba(8, 12, 10, 0.68)';
    mmx.fillRect(0, 0, S, S);
    const scale = (S / 2 - 6) / 32;
    mmx.translate(S / 2, S / 2);
    mmx.rotate(-player.yaw);
    mmx.fillStyle = 'rgba(130, 140, 160, 0.5)';
    for (const c of crates) {
      mmx.fillRect((c.x - player.x) * scale - c.s * scale / 2, (c.z - player.z) * scale - c.s * scale / 2, c.s * scale, c.s * scale);
    }
    for (const pk of pickups) {
      mmx.fillStyle = pk.kind === 'med' ? '#35d07f' : '#ffd24a';
      mmx.fillRect((pk.x - player.x) * scale - 2, (pk.z - player.z) * scale - 2, 4, 4);
    }
    for (const g of grenadesArr) {
      mmx.fillStyle = '#7de07a';
      mmx.fillRect((g.x - player.x) * scale - 2, (g.z - player.z) * scale - 2, 4, 4);
    }
    for (const e of enemies) {
      if (e.dead) continue;
      mmx.fillStyle = e.type === 'boss' ? '#ff2020' : SPEC[e.type].melee ? '#ff9a3d' : '#ff5252';
      mmx.beginPath();
      mmx.arc((e.x - player.x) * scale, (e.z - player.z) * scale, e.type === 'boss' ? 5 : 3, 0, Math.PI * 2);
      mmx.fill();
    }
    mmx.restore();
    mmx.save();
    mmx.translate(S / 2, S / 2);
    mmx.fillStyle = '#e8f4ff';
    mmx.beginPath();
    mmx.moveTo(0, -5);
    mmx.lineTo(4, 4);
    mmx.lineTo(-4, 4);
    mmx.closePath();
    mmx.fill();
    mmx.restore();
  }

  function fxQuad(c, rd, ud, w, h, color, soft) {
    const rw = rd[0]*w/2, ru = rd[1]*w/2, rv = rd[2]*w/2;
    const uw = ud[0]*h/2, uu = ud[1]*h/2, uv = ud[2]*h/2;
    const a = [c[0]-rw-uw, c[1]-ru-uu, c[2]-rv-uv];
    const b = [c[0]+rw-uw, c[1]+ru-uu, c[2]+rv-uv];
    const cc = [c[0]+rw+uw, c[1]+ru+uu, c[2]+rv+uv];
    const d = [c[0]-rw+uw, c[1]-ru+uu, c[2]-rv+uv];
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      a[0],a[1],a[2], 0,0,  b[0],b[1],b[2], 1,0,  cc[0],cc[1],cc[2], 1,1,
      a[0],a[1],a[2], 0,0,  cc[0],cc[1],cc[2], 1,1,  d[0],d[1],d[2], 0,1,
    ]), gl.DYNAMIC_DRAW);
    gl.uniform4f(fx.u.uColor, color[0], color[1], color[2], color[3]);
    gl.uniform1f(fx.u.uSoft, soft || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  function render() {
    const { f, r, u } = camBasis();
    let eye = [player.x, 1.7, player.z];
    if (shake > 0) {
      eye = [eye[0] + rand(-1,1)*shake*0.04, eye[1] + rand(-1,1)*shake*0.04, eye[2] + rand(-1,1)*shake*0.04];
    }
    const aspect = canvas.width / Math.max(1, canvas.height);
    const proj = mat4Persp(fovCur * Math.PI / 180, aspect, 0.05, 200);
    const view = viewMatrix(eye, r, u, f);

    if (postOk) {
      ensureFbo(canvas.width, canvas.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.2, 0.14, 0.15, 1);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.useProgram(scene.p);
    gl.uniformMatrix4fv(scene.u.uProj, false, proj);
    gl.uniformMatrix4fv(scene.u.uView, false, view);
    gl.uniform3fv(scene.u.uCamPos, eye);

    gl.depthMask(false);
    drawMesh(boxMesh, mat4Mul(mat4Trans(eye[0], eye[1], eye[2]), mat4Scale(150, 150, 150)), [1,1,1], 0, 0, 1);
    gl.depthMask(true);

    drawMesh(planeMesh, mat4Ident(), [0.24, 0.26, 0.3], 1, 0);

    const wallC = [0.34, 0.37, 0.44];
    drawMesh(boxMesh, mat4Mul(mat4Trans(0, 2, -ARENA), mat4Scale(ARENA*2, 4, 1)), wallC);
    drawMesh(boxMesh, mat4Mul(mat4Trans(0, 2, ARENA), mat4Scale(ARENA*2, 4, 1)), wallC);
    drawMesh(boxMesh, mat4Mul(mat4Trans(-ARENA, 2, 0), mat4Scale(1, 4, ARENA*2)), wallC);
    drawMesh(boxMesh, mat4Mul(mat4Trans(ARENA, 2, 0), mat4Scale(1, 4, ARENA*2)), wallC);

    for (const c of crates) {
      const model = mat4Mul(mat4Trans(c.x, c.h / 2, c.z), mat4Scale(c.s, c.h, c.s));
      drawMesh(boxMesh, model, [0.62, 0.5, 0.38]);
      const top = mat4Mul(mat4Trans(c.x, c.h + 0.05, c.z), mat4Scale(c.s * 0.9, 0.1, c.s * 0.9));
      drawMesh(boxMesh, top, [0.48, 0.38, 0.28]);
    }

    for (const pk of pickups) {
      const bob = 0.4 + Math.sin(elapsed * 2 + pk.seed) * 0.08;
      const base = mat4Mul(mat4Trans(pk.x, bob, pk.z), mat4RotY(elapsed * 2 + pk.seed));
      if (pk.kind === 'med') {
        part(base, 0, 0, 0, 0.5, 0.3, 0.5, [0.15, 0.75, 0.35]);
        part(base, 0, 0.16, 0, 0.34, 0.06, 0.12, [1, 1, 1]);
        part(base, 0, 0.16, 0, 0.12, 0.06, 0.34, [1, 1, 1]);
      } else {
        part(base, 0, 0, 0, 0.42, 0.3, 0.42, [0.9, 0.75, 0.2]);
        part(base, 0, 0.17, 0, 0.3, 0.08, 0.3, [0.55, 0.45, 0.12]);
      }
    }

    for (const e of enemies) {
      drawRig(e.type, e.x, e.z, e.yaw, e.phase, e.flash, 0, 0);
    }
    for (const c of corpses) {
      drawRig(c.type, c.x, c.z, c.yaw, 0, 0, Math.min(1, c.t) * 1.45, Math.min(1, c.t) * 0.4);
    }

    for (const g of grenadesArr) {
      const base = mat4Mul(mat4Trans(g.x, g.y, g.z), mat4RotY(g.spin));
      const blink = g.fuse < 0.8 && Math.sin(g.fuse * 30) > 0 ? 1 : 0;
      part(base, 0, 0, 0, 0.16, 0.2, 0.16, [0.18, 0.3, 0.16 + blink * 0.5]);
      part(base, 0, 0.12, 0, 0.05, 0.06, 0.05, [0.8, 0.8, 0.85]);
    }

    gl.clear(gl.DEPTH_BUFFER_BIT);
    drawGun(f, r, u);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(fx.p);
    gl.uniformMatrix4fv(fx.u.uProj, false, proj);
    gl.uniformMatrix4fv(fx.u.uView, false, view);
    gl.bindVertexArray(fxVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, fxVbo);

    const black = [0, 0, 0];
    for (const e of enemies) {
      if (e.dead) continue;
      fxQuad([e.x, 0.03, e.z], [1, 0, 0], [0, 0, 1], 1.5, 1.5, [...black, 0.45], 1);
    }

    for (const t of tracers) {
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        t.a[0], t.a[1], t.a[2], 0,0,
        t.b[0], t.b[1], t.b[2], 1,0,
      ]), gl.DYNAMIC_DRAW);
      gl.uniform4f(fx.u.uColor, t.c[0], t.c[1], t.c[2], Math.min(1, t.life));
      gl.uniform1f(fx.u.uSoft, 0);
      gl.drawArrays(gl.LINES, 0, 2);
    }

    for (const e of enemies) {
      if (e.dead || e.hp >= e.maxHp) continue;
      const frac = clamp(e.hp / e.maxHp, 0, 1);
      const c = [e.x, 2.1, e.z];
      fxQuad(c, r, u, 0.9, 0.1, [0, 0, 0, 0.55], 0);
      const off = (1 - frac) * 0.225;
      fxQuad([c[0] - off*r[0], c[1], c[2] - off*r[2]], r, u, 0.9 * frac, 0.07, [1, 0.25, 0.2, 0.9], 0);
    }

    for (const p of particles) {
      fxQuad(p.p, r, u, p.size, p.size, [p.c[0], p.c[1], p.c[2], Math.min(1, p.life)], 1);
    }

    for (const bo of explosions) {
      const k = bo.t / 0.55;
      const sz = 2 + k * 14;
      fxQuad([bo.x, 0.08, bo.z], [1, 0, 0], [0, 0, 1], sz, sz, [1, 0.55, 0.15, (1 - k) * 0.85], 1);
      if (k < 0.35) {
        fxQuad([bo.x, 1.2, bo.z], r, u, 5 - k * 8, 5 - k * 8, [1, 0.7, 0.3, (0.35 - k) * 2], 1);
      }
    }

    for (const e of enemies) {
      if (e.dead || e.muzzle <= 0.05) continue;
      const k2 = SPEC[e.type].scale || 1;
      fxQuad([e.x + Math.sin(e.yaw) * 0.55 * k2, 1.25 * k2, e.z + Math.cos(e.yaw) * 0.55 * k2], r, u, 0.5 * k2, 0.5 * k2, [1, 0.8, 0.35, e.muzzle * 0.9], 1);
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);

    if (postOk) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.disable(gl.DEPTH_TEST);
      const dmgFade = Math.max(0, 1 - (elapsed - player.lastDamage) * 1.6);
      const lowHp = player.hp < 30 ? 0.3 + 0.15 * Math.sin(elapsed * 6) : 0;
      gl.useProgram(post.p);
      gl.bindVertexArray(postVao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, fboTex);
      gl.uniform1i(post.u.uTex, 0);
      gl.uniform1f(post.u.uTime, elapsed);
      gl.uniform1f(post.u.uHurt, Math.min(1, dmgFade * 0.9 + lowHp));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
      gl.bindVertexArray(null);
    }
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, IS_TOUCH ? 1.75 : 2);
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
    const sens = 0.005 * sensMul * (fovCur / 75);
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
  $('btnAds').addEventListener('pointerdown', e => {
    e.preventDefault();
    ads = !ads;
    $('btnAds').classList.toggle('held', ads);
  });

  $('btnNade').addEventListener('pointerdown', e => { e.preventDefault(); throwNade(); });
  $('btnW1').addEventListener('click', () => switchWeapon('rifle'));
  $('btnW2').addEventListener('click', () => switchWeapon('shotgun'));
  $('btnW3').addEventListener('click', () => switchWeapon('smg'));

  function setPause(v) {
    if (!playing || dead) return;
    paused = v;
    ui.pause.hidden = !v;
    if (v && document.pointerLockElement) document.exitPointerLock();
  }
  function toMenu() {
    paused = false;
    playing = false;
    stopMusic();
    ui.pause.hidden = true;
    ui.death.hidden = true;
    if (bestScore > 0) {
      ui.menuBest.hidden = false;
      ui.menuBest.textContent = 'REKOR: ' + bestScore;
    }
    ui.overlay.hidden = false;
    if (document.pointerLockElement) document.exitPointerLock();
  }
  $('btnPause').addEventListener('click', () => setPause(true));
  $('btnResume').addEventListener('click', () => setPause(false));
  $('btnQuit').addEventListener('click', toMenu);
  const sensSlider = $('sensSlider');
  sensSlider.value = Math.round(sensMul * 100);
  sensSlider.addEventListener('input', () => {
    sensMul = sensSlider.value / 100;
    try { localStorage.setItem('codfps_sens', sensMul); } catch (e) {}
  });

  $('btnMute').addEventListener('click', () => {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.35;
    $('btnMute').textContent = muted ? '🔇' : '🔊';
  });

  if (!IS_TOUCH) {
    canvas.addEventListener('click', () => {
      if (playing && !document.pointerLockElement) canvas.requestPointerLock();
    });
    document.addEventListener('mousemove', e => {
      if (document.pointerLockElement !== canvas) return;
      const sens = 0.0022 * sensMul * (fovCur / 75);
      player.yaw += e.movementX * sens;
      player.pitch = clamp(player.pitch - e.movementY * sens, -1.45, 1.45);
    });
    document.addEventListener('mousedown', e => {
      if (document.pointerLockElement !== canvas) return;
      if (e.button === 0) firing = true;
      if (e.button === 2) ads = true;
    });
    document.addEventListener('mouseup', e => {
      if (e.button === 0) firing = false;
      if (e.button === 2) ads = false;
    });
    canvas.addEventListener('wheel', e => {
      if (!playing || paused) return;
      e.preventDefault();
      const order = ['rifle', 'shotgun', 'smg'];
      const i = order.indexOf(player.weapon);
      switchWeapon(order[(i + (e.deltaY > 0 ? 1 : order.length - 1)) % order.length]);
    }, { passive: false });
  }
  document.addEventListener('keydown', e => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    keys[e.code] = true;
    if (e.code === 'KeyR') startReload();
    if (e.code === 'Space' && playing) firing = true;
    if (e.code === 'Digit1') switchWeapon('rifle');
    if (e.code === 'Digit2') switchWeapon('shotgun');
    if (e.code === 'Digit3') switchWeapon('smg');
    if (e.code === 'KeyG') throwNade();
    if (e.code === 'Escape') setPause(!paused);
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
    ui.pause.hidden = true;
    playing = true;
    paused = false;
    startMusic();
    if (IS_TOUCH && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }
  $('btnStart').addEventListener('click', begin);
  $('btnRetry').addEventListener('click', begin);
  if (bestScore > 0) {
    ui.menuBest.hidden = false;
    ui.menuBest.textContent = 'REKOR: ' + bestScore;
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (playing && !paused) update(dt);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
