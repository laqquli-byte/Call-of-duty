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
    grunt:  { hp: 100, spd: 2.2, score: 100, dmg: 6,  shoot: true,  melee: false, hitR: 0.55, headR: 0.3,  color: [0.85, 0.2, 0.18], head: [0.95, 0.3, 0.26] },
    rusher: { hp: 60,  spd: 4.4, score: 150, dmg: 12, shoot: false, melee: true,  hitR: 0.45, headR: 0.26, color: [0.95, 0.55, 0.1], head: [1.0, 0.65, 0.2]  },
    heavy:  { hp: 280, spd: 1.5, score: 250, dmg: 11, shoot: true,  melee: false, hitR: 0.7,  headR: 0.34, color: [0.45, 0.3, 0.9],  head: [0.6, 0.45, 1.0]  },
  };

  const player = {
    x: 0, z: 10, vx: 0, vz: 0,
    yaw: Math.PI, pitch: 0,
    hp: 100, ammo: 30, magSize: 30, reserve: 90,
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
  };
  let lastScore = -1, lastKills = -1, lastAmmoTxt = '', lastHp = -1, lastEcount = -1;
  let hmTimer = 0, chTimer = 0;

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
  const sndShoot = () => {
    playNoise(0.4, 0.08, 2600);
    playNoise(0.22, 0.16, 500);
    playTone(140, 0.07, 0.2, 'sawtooth', 0, 60);
  };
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
    playTone(700, 0.04, 0.18, 'square');
    playTone(500, 0.04, 0.18, 'square', 0.5);
    playTone(900, 0.05, 0.2, 'square', 1.1);
  };
  const sndDry = () => playTone(500, 0.03, 0.15, 'square');

  let musicTimer = null, musicTick = 0;
  function startMusic() {
    if (!AC || musicTimer) return;
    musicTimer = setInterval(() => {
      if (!playing) return;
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
    if (player.reloading > 0 || player.ammo === player.magSize || player.reserve <= 0) return;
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
    if (player.ammo <= 0) {
      sndDry();
      if (player.reserve > 0) startReload();
      return;
    }
    player.ammo--;
    shotsFired++;
    fireCooldown = ads ? 0.13 : 0.11;
    flash = 1;
    recoil = 1;
    recoilAccum = Math.min(0.06, recoilAccum + (ads ? 0.002 : 0.004));
    player.pitch = clamp(player.pitch + (ads ? 0.0025 : 0.005), -1.45, 1.45);
    crosshairKick();
    sndShoot();
    const { f, r, u } = camBasis();
    const spd2 = Math.hypot(player.vx, player.vz);
    const spread = ads ? 0.004 : 0.016 + spd2 * 0.0035 + (sprint ? 0.02 : 0);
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

    const eye = [player.x, 1.7, player.z];
    const inflate = IS_TOUCH && !ads ? 0.13 : 0;
    let best = null;
    for (const e of enemies) {
      const s = SPEC[e.type];
      const tHead = raySphere(eye, dir, [e.x, 1.62, e.z], s.headR + inflate);
      const tBody = raySphere(eye, dir, [e.x, 1.0, e.z], s.hitR + inflate);
      let t = -1, head = false;
      if (tHead >= 0 && (tBody < 0 || tHead <= tBody + 0.2)) { t = tHead; head = true; }
      else if (tBody >= 0) t = tBody;
      if (t >= 0 && (!best || t < best.t)) best = { e, t, head };
    }
    const muzzle = [
      eye[0] + dir[0]*0.55 + r[0]*(ads ? 0.04 : 0.22),
      eye[1] + dir[1]*0.55 - (ads ? 0.12 : 0.2),
      eye[2] + dir[2]*0.55 + r[2]*(ads ? 0.04 : 0.22),
    ];
    if (best) {
      const end = [eye[0]+dir[0]*best.t, eye[1]+dir[1]*best.t, eye[2]+dir[2]*best.t];
      const dmg = best.head ? 90 : 34;
      best.e.hp -= dmg;
      best.e.flash = 1;
      shotsHit++;
      if (best.head) headshotHits++;
      hitmark(best.head);
      sndHit(best.head);
      burst(end, best.head ? [1, 0.3, 0.2] : [1, 0.7, 0.3], 4, 2);
      if (best.e.hp <= 0) killEnemy(best.e, end);
      else popup(end, '-' + dmg, best.head);
      tracers.push({ a: muzzle, b: end, life: 1, c: [1, 0.85, 0.4] });
    } else {
      tracers.push({ a: muzzle, b: [eye[0]+dir[0]*60, eye[1]+dir[1]*60, eye[2]+dir[2]*60], life: 1, c: [1, 0.85, 0.4] });
    }
  }

  function killEnemy(e, at) {
    const s = SPEC[e.type];
    combo = comboTimer > 0 ? Math.min(5, combo + 1) : 1;
    comboTimer = 3;
    const pts = s.score * combo;
    score += pts;
    kills++;
    e.dead = true;
    corpses.push({ x: e.x, z: e.z, yaw: e.yaw, type: e.type, t: 0 });
    popup(at || [e.x, 1.4, e.z], '+' + pts + (combo > 1 ? ' x' + combo : ''), false);
    burst([e.x, 1.1, e.z], s.color, 12, 3);
    sndKill();
    if (combo >= 3) banner('x' + combo + ' KOMBO!');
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
      ui.statScore.textContent = score;
      ui.statKills.textContent = kills;
      ui.statWave.textContent = wave;
      ui.statHead.textContent = headshotHits;
      ui.statAcc.textContent = shotsFired > 0 ? Math.round(shotsHit / shotsFired * 100) + '%' : '0%';
      ui.death.hidden = false;
      if (document.pointerLockElement) document.exitPointerLock();
    }
  }

  function waveComposition(n) {
    const q = [];
    for (let i = 0; i < 3 + n; i++) q.push('grunt');
    if (n >= 2) for (let i = 0; i < n - 1; i++) q.push('rusher');
    if (n >= 4) for (let i = 0; i < Math.floor((n - 2) / 2); i++) q.push('heavy');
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
    enemies.push({
      type, x, z,
      hp: s.hp * (1 + (wave - 1) * 0.12),
      maxHp: s.hp * (1 + (wave - 1) * 0.12),
      nextShot: elapsed + rand(1, 2.5),
      nextMelee: 0,
      flash: 0, seed: Math.random() * 10, phase: Math.random() * 6,
      yaw: 0, dead: false,
    });
  }

  function startWave() {
    wave++;
    spawnQueue = waveComposition(wave);
    spawnTimer = 0.3;
    banner('DALGA ' + wave);
  }

  function resetGame() {
    Object.assign(player, {
      x: 0, z: 10, vx: 0, vz: 0, yaw: Math.PI, pitch: 0,
      hp: 100, ammo: 30, reserve: 90, reloading: 0, lastDamage: -99, bobPhase: 0,
    });
    enemies = [];
    corpses = [];
    tracers = [];
    particles = [];
    pickups = [];
    wave = 0; score = 0; kills = 0;
    shotsFired = 0; shotsHit = 0; headshotHits = 0;
    spawnQueue = []; spawnTimer = 0; resting = false; waveRest = 0.5;
    firing = false; ads = false; sprint = false;
    fireCooldown = 0; flash = 0; recoil = 0; recoilAccum = 0; shake = 0;
    fovCur = 75;
    combo = 0; comboTimer = 0;
    elapsed = 0; dead = false;
    ui.dmgdir.style.opacity = 0;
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
        const need = player.magSize - player.ammo;
        const take = Math.min(need, player.reserve);
        player.ammo += take;
        player.reserve -= take;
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
      const dx = player.x - e.x, dz = player.z - e.z;
      const dist = Math.hypot(dx, dz) || 1;
      const ux = dx / dist, uz = dz / dist;
      e.yaw = Math.atan2(dx, dz);
      const s = SPEC[e.type];
      const spdE = Math.min(5, (s.spd + wave * 0.05));
      let mx = 0, mz = 0;
      const keepDist = s.melee ? 0.8 : 9;
      if (dist > keepDist) { mx = ux * spdE; mz = uz * spdE; }
      else if (!s.melee) {
        const strafe = Math.sin(elapsed * 1.3 + e.seed) * 1.4;
        mx = -uz * strafe; mz = ux * strafe;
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
      } else if (s.shoot && dist < 26 && elapsed >= e.nextShot) {
        e.nextShot = elapsed + rand(1.4, 3.0);
        const from = [e.x + ux * 0.4, 1.4, e.z + uz * 0.4];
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
    }
    enemies = enemies.filter(e => !e.dead);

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
          player.reserve += 45;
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
    const at = player.reloading > 0 ? 'DOLDURULUYOR…' : player.ammo + ' / ' + player.reserve;
    if (at !== lastAmmoTxt) {
      lastAmmoTxt = at;
      ui.ammo.textContent = at;
      ui.ammo.classList.toggle('low', player.reloading <= 0 && player.ammo <= 6);
      ui.ammo.classList.toggle('reloading', player.reloading > 0);
    }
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
    part(base, 0, 0, 0.05, 0.07, 0.1, 0.34, dark);
    part(base, 0, -0.01, 0.3, 0.045, 0.045, 0.3, [0.28, 0.29, 0.34]);
    part(base, 0, -0.11, -0.02, 0.05, 0.15, 0.08, grip);
    part(base, 0, 0.08, 0.02, 0.03, 0.04, 0.1, [0.55, 0.58, 0.65]);
    part(base, 0, 0.015, -0.16, 0.06, 0.07, 0.1, grip);
    if (flash > 0.05) {
      const s = 0.16 * flash;
      part(base, 0, 0, 0.5 + 0.1 * flash, s, s, s * 1.6, [1, 0.8, 0.3]);
    }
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
    const sens = 0.005 * (fovCur / 75);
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
      const sens = 0.0022 * (fovCur / 75);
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
    startMusic();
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
