import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildTacticalArena, type ArenaWorld } from './arena';
import { soundEngine } from './audio';
import {
  applyWeaponAttachmentsToRig,
  applyWeaponCamoToRig,
  createEnemySoldier,
  createMissionObjectiveProp,
  createPickupMesh,
  createViewmodelWeapon,
  type EnemyRig,
  type MissionObjectiveProp,
  type ViewmodelRig,
} from './models';
import {
  addAmmoPickup,
  applyArmorPlate,
  applyPlayerDamage,
  applyReload,
  CHALLENGE_SPECS,
  clampChapterSelection,
  computeCompassHeadingDeg,
  computeExplosionDamage,
  computeRankFromXp,
  computeShotDamage,
  computeTargetPixelRatio,
  createDefaultCareerStats,
  createDefaultEquippedAttachments,
  createDefaultEquippedCamos,
  createInitialWeaponStates,
  DIFFICULTY_SPECS,
  ENEMY_RADIUS,
  ENEMY_SPECS,
  getComboLabel,
  getEffectiveWeaponSpec,
  getLoadoutPair,
  getNewlyUnlockedCamos,
  getWaveBriefing,
  getWaveConfig,
  type GraphicsQuality,
  isCamoUnlocked,
  KILLSTREAK_THRESHOLD,
  MAX_STORY_WAVES,
  PERK_SPECS,
  pickArchetypeForWave,
  PLAYER_RADIUS,
  resolveAllCollisions,
  sanitizeEquippedAttachments,
  sanitizeEquippedCamos,
  UAV_THRESHOLD,
  WEAPON_CAMOS,
  WEAPON_LIST,
  WEAPON_SPECS,
} from './rules';
import { createProceduralTextures, type MaterialTextures } from './textures';
import type {
  AttachmentId,
  CareerStats,
  DifficultyId,
  EnemyArchetype,
  GamePhase,
  HudSnapshot,
  KillFeedItem,
  MissionObjectiveKind,
  PerkId,
  ProjectedEnemyMarker,
  WeaponCamoId,
  WeaponId,
  WeaponState,
} from './types';

interface ActiveEnemy {
  id: number;
  archetype: EnemyArchetype;
  rig: EnemyRig;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  state: 'moving' | 'telegraph' | 'dying';
  telegraphTimer: number;
  fireCooldown: number;
  hitFlashTimer: number;
  stunTimer: number;
  dyingTimer: number;
  strafeDir: number;
  strafeTimer: number;
  gaitPhase: number;
}

interface ActivePickup {
  id: number;
  kind: 'medkit' | 'ammo';
  mesh: THREE.Group;
  x: number;
  z: number;
  age: number;
}

interface ActiveGrenade {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuse: number;
  kind: 'frag' | 'flash';
}

interface ParticleSlot {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  size: number;
  color: THREE.Color;
  gravity: number;
}

interface TracerSlot {
  mesh: THREE.Mesh;
  timer: number;
}

// Module-level pre-allocated scratch math objects (zero GC inside render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _vForward = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _ndcCenter = new THREE.Vector2(0, 0);

const PARTICLE_POOL_SIZE = 96;
const TRACER_POOL_SIZE = 10;
const BEST_SCORE_KEY = 'iron_breach_best_score_v1';
const CAREER_STATS_KEY = 'iron_breach_career_v1';
const EQUIPPED_CAMOS_KEY = 'iron_breach_camos_v1';
const EQUIPPED_ATTACHMENTS_KEY = 'iron_breach_attachments_v1';
const SELECTED_PERK_KEY = 'iron_breach_perk_v1';
const SELECTED_DIFFICULTY_KEY = 'iron_breach_diff_v1';
const UNLOCKED_CHAPTER_KEY = 'iron_breach_chapter_v1';

export class FpsEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: MaterialTextures;
  private arena: ArenaWorld;
  private envMap: THREE.Texture;

  private raycaster = new THREE.Raycaster();
  private viewmodels: Record<WeaponId, ViewmodelRig>;
  private weaponMount = new THREE.Group();
  private muzzlePointLight: THREE.PointLight;
  private graphicsQuality: GraphicsQuality = '720p';

  // Pooled particles & tracers
  private particleMesh: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;
  private tracers: TracerSlot[] = [];
  private tracerCursor = 0;

  // Game loop timing
  private frameId = 0;
  private lastTime = 0;
  private disposed = false;
  private hudEmitAccum = 0;

  // Game state
  private phase: GamePhase = 'title';
  private outcome: 'victory' | 'defeat' | null = null;
  private endlessMode = false;
  private hitstopTimer = 0;
  private trauma = 0;
  private elapsedTime = 0;

  // Player state
  private playerX = 0;
  private playerY = 1.7;
  private playerZ = 22;
  private playerVelY = 0;
  private isGrounded = true;
  private yaw = 0;
  private pitch = 0;
  private recoilPitch = 0;
  private recoilYaw = 0;
  private walkDistance = 0;
  private footstepAccum = 0;

  private hp = 100;
  private maxHp = 100;
  private armor = 50;
  private maxArmor = 50;
  private grenades = 3;
  private flashbangs = 2;
  private activeWeapon: WeaponId = 'm4a1';
  private loadoutWeapons: [WeaponId, WeaponId] = ['m4a1', 'mp5'];
  private weaponStates: Record<WeaponId, WeaponState> = createInitialWeaponStates();
  private fireTimer = 0;
  private muzzleFlashTimer = 0;
  private reloadTimer = 0;
  private reloading = false;
  private adsBlend = 0; // 0..1
  private adsDesired = false;
  private autoFire = true;

  // Modern Tactical Movement, NVG & 2-Tier Killstreak state
  private isSprinting = false;
  private sprintBlend = 0;
  private isNvgActive = false;
  private slideTimer = 0;
  private slideCooldown = 0;
  private slideDirX = 0;
  private slideDirZ = -1;
  private killstreakProgress = 0;
  private uavReady = false;
  private uavActiveTimer = 0;
  private pendingStrikes: { x: number; z: number; timer: number }[] = [];

  // Feedback state
  private hitmarkerKind: 'none' | 'hit' | 'kill' = 'none';
  private hitmarkerTimer = 0;
  private damageFlash = 0;
  private damageDirectionAngle: number | null = null;
  private killFeed: KillFeedItem[] = [];
  private killFeedSeq = 1;
  private comboCount = 0;
  private comboWindowTimer = 0;
  private comboBanner: string | null = null;
  private comboBannerTimer = 0;

  // Progression, Campaign Story & Stats
  private wave = 1;
  private unlockedChapter = 1;
  private waveToSpawn = 0;
  private waveSpawnTimer = 0;
  private waveBanner: string | null = null;
  private waveBannerTimer = 0;
  private betweenWaveTimer = 0;
  private armorPlates = 2;
  private maxArmorPlates = 2;
  private objectiveProp: MissionObjectiveProp | null = null;
  private objectiveKind: MissionObjectiveKind | null = null;
  private objectiveLabel = '';
  private objectiveX = 0;
  private objectiveZ = 0;
  private objectiveHp = 0;
  private objectiveMaxHp = 160;
  private objectiveHoldProgress = 0;
  private objectiveCompleted = false;
  private bossSpawnedInWave = false;
  private midWaveRadioSent = false;
  private radioMessage: HudSnapshot['radioMessage'] = null;
  private radioTimer = 0;
  private score = 0;
  private bestScore = 0;
  private kills = 0;
  private headshots = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private careerStats: CareerStats = createDefaultCareerStats(0);
  private equippedCamos: Record<WeaponId, WeaponCamoId> = createDefaultEquippedCamos();
  private equippedAttachments: Record<WeaponId, AttachmentId[]> =
    createDefaultEquippedAttachments();
  private selectedPerk: PerkId = 'fast_reload';
  private selectedDifficulty: DifficultyId = 'regular';

  // Dynamic entities
  private enemies: ActiveEnemy[] = [];
  private titlePatrollers: ActiveEnemy[] = [];
  private enemyIdSeq = 1;
  private pickups: ActivePickup[] = [];
  private pickupIdSeq = 1;
  private activeGrenades: ActiveGrenade[] = [];
  private grenadeGeo = new THREE.SphereGeometry(0.11, 10, 10);
  private grenadeMat = new THREE.MeshStandardMaterial({
    color: 0x365314,
    roughness: 0.4,
    metalness: 0.5,
  });

  // Unified input state
  private keys = new Set<string>();
  private touchMoveX = 0;
  private touchMoveY = 0;
  private mouseFireHeld = false;
  private touchFireHeld = false;
  private keyFireHeld = false;
  private pointerLocked = false;
  private isMouseDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private jumpBufferTimer = 0;
  private coyoteTimer = 0;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    let loadedBest = 0;
    try {
      const saved = localStorage.getItem(BEST_SCORE_KEY);
      if (saved) loadedBest = Math.max(0, parseInt(saved, 10) || 0);
    } catch {
      loadedBest = 0;
    }
    this.bestScore = loadedBest;

    try {
      const rawCareer = localStorage.getItem(CAREER_STATS_KEY);
      if (rawCareer) {
        const parsed = JSON.parse(rawCareer) as Partial<CareerStats>;
        this.careerStats = {
          totalKills: Math.max(0, Math.floor(Number(parsed.totalKills) || 0)),
          totalHeadshots: Math.max(0, Math.floor(Number(parsed.totalHeadshots) || 0)),
          bestScore: Math.max(this.bestScore, Math.floor(Number(parsed.bestScore) || 0)),
          totalExplosiveKills: Math.max(0, Math.floor(Number(parsed.totalExplosiveKills) || 0)),
          xp: Math.max(0, Math.floor(Number(parsed.xp) || 0)),
          completedChallengeIds: Array.isArray(parsed.completedChallengeIds)
            ? parsed.completedChallengeIds.filter((id): id is string => typeof id === 'string')
            : [],
        };
      } else {
        this.careerStats = createDefaultCareerStats(this.bestScore);
      }
    } catch {
      this.careerStats = createDefaultCareerStats(this.bestScore);
    }
    this.bestScore = Math.max(this.bestScore, this.careerStats.bestScore);

    try {
      const rawCamos = localStorage.getItem(EQUIPPED_CAMOS_KEY);
      if (rawCamos) {
        const parsed = JSON.parse(rawCamos) as Partial<Record<WeaponId, WeaponCamoId>>;
        this.equippedCamos = sanitizeEquippedCamos(parsed, this.careerStats);
      } else {
        this.equippedCamos = createDefaultEquippedCamos();
      }
    } catch {
      this.equippedCamos = createDefaultEquippedCamos();
    }

    try {
      const rawAtt = localStorage.getItem(EQUIPPED_ATTACHMENTS_KEY);
      if (rawAtt) {
        const parsed = JSON.parse(rawAtt) as Partial<Record<WeaponId, AttachmentId[]>>;
        this.equippedAttachments = sanitizeEquippedAttachments(parsed);
      }
    } catch {
      this.equippedAttachments = createDefaultEquippedAttachments();
    }

    try {
      const savedPerk = localStorage.getItem(SELECTED_PERK_KEY) as PerkId | null;
      if (savedPerk && savedPerk in PERK_SPECS) {
        this.selectedPerk = savedPerk;
      }
      const savedDiff = localStorage.getItem(SELECTED_DIFFICULTY_KEY) as DifficultyId | null;
      if (savedDiff && savedDiff in DIFFICULTY_SPECS) {
        this.selectedDifficulty = savedDiff;
      }
    } catch {
      // ignore storage failures
    }

    try {
      const savedCh = localStorage.getItem(UNLOCKED_CHAPTER_KEY);
      const parsedCh = savedCh ? parseInt(savedCh, 10) : 1;
      if (Number.isFinite(parsedCh)) {
        this.unlockedChapter = Math.max(1, Math.min(MAX_STORY_WAVES, parsedCh));
      }
    } catch {
      this.unlockedChapter = 1;
    }

    this.isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setPixelRatio(
      computeTargetPixelRatio(
        width,
        height,
        window.devicePixelRatio || 1,
        this.isSoftwareGl,
        this.graphicsQuality,
      ),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'fps-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(74, width / height, 0.08, 220);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // Procedural Studio PMREM Environment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMap;
    pmrem.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.arena = buildTacticalArena(this.scene, this.textures, this.isSoftwareGl);

    // First-person weapon mount attached to camera + dynamic muzzle flash light
    this.camera.add(this.weaponMount);
    this.muzzlePointLight = new THREE.PointLight(0xffb24a, 0, 11, 2);
    this.muzzlePointLight.position.set(0, 0.04, -0.78);
    this.weaponMount.add(this.muzzlePointLight);

    this.viewmodels = {
      m4a1: createViewmodelWeapon('m4a1'),
      mp5: createViewmodelWeapon('mp5'),
      scarh: createViewmodelWeapon('scarh'),
      spas12: createViewmodelWeapon('spas12'),
      msr: createViewmodelWeapon('msr'),
    };
    WEAPON_LIST.forEach((w) => {
      applyWeaponCamoToRig(this.viewmodels[w], w, this.equippedCamos[w], this.textures);
      applyWeaponAttachmentsToRig(this.viewmodels[w], this.equippedAttachments[w]);
      this.weaponMount.add(this.viewmodels[w].root);
      this.viewmodels[w].root.visible = w === this.activeWeapon;
    });
    this.weaponMount.visible = false; // Hidden during title screen flyover

    // Pooled InstancedMesh particles
    const pGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_POOL_SIZE);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 0.4,
        size: 1,
        color: new THREE.Color(0xffffff),
        gravity: 9.8,
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, this.particles[i].color);
    }

    // Pooled bullet tracers
    const tracerGeo = new THREE.CylinderGeometry(0.015, 0.015, 1, 6);
    tracerGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < TRACER_POOL_SIZE; i++) {
      const tMat = new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const tMesh = new THREE.Mesh(tracerGeo, tMat);
      tMesh.visible = false;
      this.scene.add(tMesh);
      this.tracers.push({ mesh: tMesh, timer: 0 });
    }

    // Spawn ambient patrolling soldiers for the Title Screen live-world vista
    this.spawnTitlePatrollers();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTime = performance.now();
    this.emitHud();
    this.scheduleNextFrame();
  }

  private spawnTitlePatrollers(): void {
    const spots: { x: number; z: number; arch: EnemyArchetype }[] = [
      { x: -6, z: 2, arch: 'rifleman' },
      { x: 7, z: -4, arch: 'heavy' },
      { x: -9, z: -12, arch: 'rusher' },
      { x: 4, z: 9, arch: 'rifleman' },
    ];
    spots.forEach((s, idx) => {
      const rig = createEnemySoldier(s.arch, this.textures, this.isSoftwareGl);
      rig.root.position.set(s.x, 0, s.z);
      this.scene.add(rig.root);
      this.titlePatrollers.push({
        id: -1 - idx,
        archetype: s.arch,
        rig,
        x: s.x,
        z: s.z,
        yaw: idx * 1.4,
        hp: 100,
        maxHp: 100,
        speed: 2.2,
        damage: 0,
        state: 'moving',
        telegraphTimer: 0,
        fireCooldown: 1,
        hitFlashTimer: 0,
        stunTimer: 0,
        dyingTimer: 0,
        strafeDir: 1,
        strafeTimer: 2,
        gaitPhase: idx,
      });
    });
  }

  private clearTitlePatrollers(): void {
    for (const p of this.titlePatrollers) {
      this.scene.remove(p.rig.root);
    }
    this.titlePatrollers = [];
  }

  private getActiveWeaponSpec(weaponId: WeaponId) {
    return getEffectiveWeaponSpec(
      weaponId,
      this.equippedAttachments[weaponId],
      this.selectedPerk,
    );
  }

  public startGame(initialWeapon?: WeaponId, skipBriefing = false, startChapter = 1): void {
    soundEngine.unlock();
    this.clearTitlePatrollers();
    this.clearDynamicEntities();

    const primary = initialWeapon ?? this.activeWeapon;
    this.loadoutWeapons = getLoadoutPair(primary);
    this.activeWeapon = this.loadoutWeapons[0];
    WEAPON_LIST.forEach((w) => {
      applyWeaponCamoToRig(this.viewmodels[w], w, this.equippedCamos[w], this.textures);
      applyWeaponAttachmentsToRig(this.viewmodels[w], this.equippedAttachments[w]);
      this.viewmodels[w].root.visible = w === this.activeWeapon;
    });

    this.outcome = null;
    this.endlessMode = false;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.elapsedTime = 0;

    // Reset player on open courtyard lane facing north (-Z) toward Humvee & Watchtower
    this.playerX = 0;
    this.playerY = 1.7;
    this.playerZ = 22;
    this.playerVelY = 0;
    this.isGrounded = true;
    this.yaw = 0;
    this.pitch = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.walkDistance = 0;

    const heavyPerk = this.selectedPerk === 'heavy_armor';
    this.hp = 100;
    this.maxArmor = heavyPerk ? 75 : 50;
    this.armor = this.maxArmor;
    this.maxArmorPlates = heavyPerk ? 3 : 2;
    this.armorPlates = this.maxArmorPlates;
    this.grenades = 3;
    this.flashbangs = 2;
    this.weaponStates = createInitialWeaponStates(this.equippedAttachments, this.selectedPerk);
    this.fireTimer = 0;
    this.reloadTimer = 0;
    this.reloading = false;
    this.adsDesired = false;
    this.adsBlend = 0;
    this.isSprinting = false;
    this.sprintBlend = 0;
    this.isNvgActive = false;
    this.renderer.toneMappingExposure = 1.16;
    this.slideTimer = 0;
    this.slideCooldown = 0;
    this.killstreakProgress = 0;
    this.uavReady = false;
    this.uavActiveTimer = 0;
    this.pendingStrikes = [];

    this.hitmarkerKind = 'none';
    this.hitmarkerTimer = 0;
    this.damageFlash = 0;
    this.damageDirectionAngle = null;
    this.killFeed = [];
    this.comboCount = 0;
    this.comboWindowTimer = 0;
    this.comboBanner = null;
    this.comboBannerTimer = 0;
    this.radioMessage = null;
    this.radioTimer = 0;

    this.score = 0;
    this.kills = 0;
    this.headshots = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;

    // Restore exploded barrels and destructible supply crates
    for (const b of this.arena.barrels) {
      b.exploded = false;
      b.hp = 45;
      b.mesh.visible = true;
    }
    for (const c of this.arena.destructibleCrates) {
      c.destroyed = false;
      c.hp = 45;
      c.mesh.visible = true;
      if (!this.arena.colliders.includes(c.box)) {
        this.arena.colliders.push(c.box);
      }
    }

    const chapter = skipBriefing
      ? Math.max(1, Math.min(MAX_STORY_WAVES, Math.floor(startChapter || 1)))
      : clampChapterSelection(startChapter, this.unlockedChapter);
    this.clearHeldInputs();
    if (skipBriefing) {
      this.phase = 'playing';
      this.weaponMount.visible = true;
      this.camera.position.set(this.playerX, this.playerY, this.playerZ);
      this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      this.camera.fov = 74;
      this.camera.updateProjectionMatrix();
      this.camera.updateMatrixWorld(true);
      this.beginWave(chapter);
      document.body.dataset.state = 'playing';
      this.emitHud();
    } else {
      this.prepareWaveBriefing(chapter);
    }
  }

  private unlockStoryChapter(waveNum: number): void {
    const capped = Math.max(1, Math.min(MAX_STORY_WAVES, waveNum));
    if (capped > this.unlockedChapter) {
      this.unlockedChapter = capped;
      try {
        localStorage.setItem(UNLOCKED_CHAPTER_KEY, String(this.unlockedChapter));
      } catch {
        // ignore storage failures
      }
    }
  }

  private prepareWaveBriefing(waveNum: number): void {
    this.wave = waveNum;
    if (waveNum <= MAX_STORY_WAVES) {
      this.unlockStoryChapter(waveNum);
    }
    this.arena.setChapterAtmosphere(waveNum);
    this.clearObjectiveProp();
    const cfg = getWaveConfig(waveNum);
    this.waveToSpawn = cfg.totalEnemies;
    this.waveSpawnTimer = 0.6;
    this.betweenWaveTimer = 0;
    this.waveBanner = null;
    this.waveBannerTimer = 0;
    this.radioMessage = null;
    this.radioTimer = 0;
    this.phase = 'briefing';
    this.weaponMount.visible = false;
    this.clearHeldInputs();
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    this.camera.position.set(this.playerX, this.playerY, this.playerZ);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    document.body.dataset.state = 'briefing';
    this.emitHud();
  }

  public deployWave(): void {
    if (this.phase !== 'briefing') return;
    soundEngine.unlock();
    this.phase = 'playing';
    this.weaponMount.visible = true;
    this.clearHeldInputs();
    this.beginWave(this.wave);
    document.body.dataset.state = 'playing';
    this.emitHud();
  }

  public continueEndless(): void {
    if (this.phase !== 'gameover' || this.outcome !== 'victory') return;
    this.endlessMode = true;
    this.outcome = null;
    this.hp = Math.min(this.maxHp, this.hp + 40);
    this.armor = Math.min(this.maxArmor, this.armor + 25);
    this.armorPlates = this.maxArmorPlates;
    this.grenades = Math.min(4, this.grenades + 1);
    this.prepareWaveBriefing(this.wave + 1);
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.clearHeldInputs();
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    document.body.dataset.state = 'paused';
    this.emitHud();
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    soundEngine.unlock();
    this.phase = 'playing';
    this.clearHeldInputs();
    document.body.dataset.state = 'playing';
    this.emitHud();
  }

  public returnToTitle(): void {
    this.clearDynamicEntities();
    this.isNvgActive = false;
    this.renderer.toneMappingExposure = 1.16;
    this.arena.setChapterAtmosphere(1);
    if (this.titlePatrollers.length === 0) {
      this.spawnTitlePatrollers();
    }
    this.phase = 'title';
    this.outcome = null;
    this.radioMessage = null;
    this.radioTimer = 0;
    this.weaponMount.visible = false;
    this.clearHeldInputs();
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    document.body.dataset.state = 'title';
    this.emitHud();
  }

  public switchWeapon(weaponId?: WeaponId): void {
    const next: WeaponId =
      weaponId ??
      (this.activeWeapon === this.loadoutWeapons[0]
        ? this.loadoutWeapons[1]
        : this.loadoutWeapons[0]);
    if (next === this.activeWeapon) return;
    this.activeWeapon = next;
    this.reloading = false;
    this.reloadTimer = 0;
    this.fireTimer = 0.18;
    WEAPON_LIST.forEach((w) => {
      this.viewmodels[w].root.visible = w === next;
      this.viewmodels[w].muzzleFlash.visible = false;
    });
    this.emitHud();
  }

  public setWeaponCamo(weapon: WeaponId, camo: WeaponCamoId): void {
    if (!isCamoUnlocked(camo, this.careerStats)) return;
    this.equippedCamos[weapon] = camo;
    try {
      localStorage.setItem(EQUIPPED_CAMOS_KEY, JSON.stringify(this.equippedCamos));
    } catch {
      // ignore storage failures
    }
    applyWeaponCamoToRig(this.viewmodels[weapon], weapon, camo, this.textures);
    this.emitHud();
  }

  public toggleAttachment(weapon: WeaponId, attachment: AttachmentId): void {
    const current = this.equippedAttachments[weapon] ?? [];
    const next = current.includes(attachment)
      ? current.filter((id) => id !== attachment)
      : [...current, attachment];
    this.equippedAttachments[weapon] = next;
    try {
      localStorage.setItem(EQUIPPED_ATTACHMENTS_KEY, JSON.stringify(this.equippedAttachments));
    } catch {
      // ignore storage failures
    }
    applyWeaponAttachmentsToRig(this.viewmodels[weapon], next);
    this.emitHud();
  }

  public setPerk(perk: PerkId): void {
    if (!(perk in PERK_SPECS)) return;
    this.selectedPerk = perk;
    try {
      localStorage.setItem(SELECTED_PERK_KEY, perk);
    } catch {
      // ignore storage failures
    }
    this.emitHud();
  }

  public setDifficulty(diff: DifficultyId): void {
    if (!(diff in DIFFICULTY_SPECS)) return;
    this.selectedDifficulty = diff;
    try {
      localStorage.setItem(SELECTED_DIFFICULTY_KEY, diff);
    } catch {
      // ignore storage failures
    }
    this.emitHud();
  }

  public toggleNvg(): void {
    if (this.phase !== 'playing') return;
    this.isNvgActive = !this.isNvgActive;
    this.renderer.toneMappingExposure = this.isNvgActive ? 1.68 : 1.16;
    soundEngine.playNvgToggle();
    this.emitHud();
  }

  public setMoveInput(x: number, y: number): void {
    this.touchMoveX = Math.max(-1, Math.min(1, x));
    this.touchMoveY = Math.max(-1, Math.min(1, y));
  }

  public addLookDelta(dx: number, dy: number): void {
    if (this.phase !== 'playing') return;
    const sens = this.adsDesired ? 0.0022 : 0.0038;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - dy * sens,
      -Math.PI * 0.42,
      Math.PI * 0.42,
    );
  }

  public setFireHeld(held: boolean): void {
    soundEngine.unlock();
    this.touchFireHeld = held;
  }

  public setAds(desired: boolean): void {
    this.adsDesired = desired;
    if (this.activeWeapon === 'msr' && this.phase === 'playing') {
      this.weaponMount.visible = !desired;
    }
  }

  public toggleAds(): void {
    this.adsDesired = !this.adsDesired;
    if (this.activeWeapon === 'msr' && this.phase === 'playing') {
      this.weaponMount.visible = !this.adsDesired;
    }
    this.emitHud();
  }

  public toggleAutoFire(): void {
    this.autoFire = !this.autoFire;
    this.emitHud();
  }

  public triggerReload(): void {
    if (this.phase !== 'playing' || this.reloading) return;
    const spec = this.getActiveWeaponSpec(this.activeWeapon);
    const st = this.weaponStates[this.activeWeapon];
    if (st.mag >= spec.magSize || st.reserve <= 0) return;
    this.reloading = true;
    this.reloadTimer = spec.reloadDuration;
    this.adsDesired = false;
    soundEngine.playReload();
    this.emitHud();
  }

  public triggerJump(): void {
    if (this.phase !== 'playing') return;
    this.jumpBufferTimer = 0.12;
  }

  public triggerSlide(): void {
    if (
      this.phase !== 'playing' ||
      this.slideTimer > 0 ||
      this.slideCooldown > 0 ||
      !this.isGrounded
    ) {
      return;
    }
    let moveRight = this.touchMoveX;
    let moveFwd = this.touchMoveY;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveFwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveFwd -= 1;

    _vForward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _vRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    if (Math.hypot(moveRight, moveFwd) > 0.15) {
      this.slideDirX = _vRight.x * moveRight + _vForward.x * moveFwd;
      this.slideDirZ = _vRight.z * moveRight + _vForward.z * moveFwd;
      const len = Math.max(0.01, Math.hypot(this.slideDirX, this.slideDirZ));
      this.slideDirX /= len;
      this.slideDirZ /= len;
    } else {
      this.slideDirX = _vForward.x;
      this.slideDirZ = _vForward.z;
    }

    this.slideTimer = 0.45;
    this.slideCooldown = this.selectedPerk === 'lightweight' ? 0.9 : 1.25;
    this.adsDesired = false;
    soundEngine.playSlide();
    _v1.set(this.playerX, 0.25, this.playerZ);
    this.spawnParticleBurst(_v1, 7, 0xd4b995, 3.6);
    this.emitHud();
  }

  public useArmorPlate(): void {
    if (this.phase !== 'playing') return;
    const res = applyArmorPlate(this.armor, this.maxArmor, this.armorPlates, 35);
    if (!res.applied) return;
    this.armor = res.armor;
    this.armorPlates = res.plates;
    soundEngine.playArmorPlate();
    this.comboBanner = 'ZİREH LÖVHƏSİ TAXILDI +35';
    this.comboBannerTimer = 1.4;
    this.emitHud();
  }

  public triggerUavSweep(): void {
    if (this.phase !== 'playing' || !this.uavReady) return;
    this.uavReady = false;
    this.uavActiveTimer = 15;
    soundEngine.playUavScan();
    this.comboBanner = 'UAV KƏŞFİYYATI AKTİV · 15s';
    this.comboBannerTimer = 2.0;
    this.emitHud();
  }

  public triggerKillstreak(): void {
    if (this.phase !== 'playing' || this.killstreakProgress < KILLSTREAK_THRESHOLD) return;
    this.killstreakProgress = 0;
    soundEngine.playDroneStrike();

    const living = this.enemies.filter((e) => e.state !== 'dying');
    const targets: { x: number; z: number }[] = [];
    for (let i = 0; i < Math.min(4, living.length); i++) {
      targets.push({ x: living[i].x, z: living[i].z });
    }
    if (targets.length === 0) {
      _vForward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      targets.push(
        {
          x: Math.max(-32, Math.min(32, this.playerX + _vForward.x * 16)),
          z: Math.max(-32, Math.min(32, this.playerZ + _vForward.z * 16)),
        },
        {
          x: Math.max(-32, Math.min(32, this.playerX + _vForward.x * 23)),
          z: Math.max(-32, Math.min(32, this.playerZ + _vForward.z * 23)),
        },
      );
    }

    targets.forEach((tgt, idx) => {
      _v1.copy(this.arena.uavDrone.position);
      _v2.set(tgt.x, 0.3, tgt.z);
      this.spawnTracer(_v1, _v2);
      this.pendingStrikes.push({
        x: tgt.x,
        z: tgt.z,
        timer: 0.28 + idx * 0.14,
      });
    });

    this.comboBanner = 'AC-130 DRON ZƏRBƏSİ ENDİRİLDİ!';
    this.comboBannerTimer = 2.0;
    this.emitHud();
  }

  public throwGrenade(): void {
    if (this.phase !== 'playing' || this.grenades <= 0) return;
    this.grenades -= 1;
    soundEngine.playPickup();

    const mesh = new THREE.Mesh(this.grenadeGeo, this.grenadeMat);
    this.camera.getWorldDirection(_vDir);
    const startPos = new THREE.Vector3(this.playerX, this.playerY - 0.1, this.playerZ).addScaledVector(
      _vDir,
      0.7,
    );
    mesh.position.copy(startPos);
    this.scene.add(mesh);

    const vel = _vDir.clone().multiplyScalar(17.5);
    vel.y += 4.5;

    this.activeGrenades.push({
      mesh,
      pos: startPos,
      vel,
      fuse: 1.15,
      kind: 'frag',
    });
    this.emitHud();
  }

  public throwFlashbang(): void {
    if (this.phase !== 'playing' || this.flashbangs <= 0) return;
    this.flashbangs -= 1;
    soundEngine.playPickup();

    const mesh = new THREE.Mesh(this.grenadeGeo, this.grenadeMat);
    this.camera.getWorldDirection(_vDir);
    const startPos = new THREE.Vector3(this.playerX, this.playerY - 0.1, this.playerZ).addScaledVector(
      _vDir,
      0.7,
    );
    mesh.position.copy(startPos);
    this.scene.add(mesh);

    const vel = _vDir.clone().multiplyScalar(19.0);
    vel.y += 3.8;

    this.activeGrenades.push({
      mesh,
      pos: startPos,
      vel,
      fuse: 0.65,
      kind: 'flash',
    });
    this.emitHud();
  }

  public requestPointerLock(): void {
    if (this.phase !== 'playing') return;
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Fallback drag-look already works seamlessly
    }
  }

  private clearHeldInputs(): void {
    this.keys.clear();
    this.mouseFireHeld = false;
    this.touchFireHeld = false;
    this.keyFireHeld = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.isMouseDragging = false;
  }

  private clearObjectiveProp(): void {
    if (this.objectiveProp) {
      this.scene.remove(this.objectiveProp.root);
      this.objectiveProp = null;
    }
    this.objectiveKind = null;
    this.objectiveLabel = '';
    this.objectiveHp = 0;
    this.objectiveHoldProgress = 0;
    this.objectiveCompleted = false;
  }

  private clearDynamicEntities(): void {
    this.clearObjectiveProp();
    for (const e of this.enemies) {
      this.scene.remove(e.rig.root);
    }
    this.enemies = [];
    for (const p of this.pickups) {
      this.scene.remove(p.mesh);
    }
    this.pickups = [];
    for (const g of this.activeGrenades) {
      this.scene.remove(g.mesh);
    }
    this.activeGrenades = [];
  }

  private triggerRadioComms(
    speaker: string,
    callsign: string,
    text: string,
    tone: 'ally' | 'command' | 'enemy',
    duration = 4.4,
  ): void {
    this.radioMessage = { speaker, callsign, text, tone };
    this.radioTimer = duration;
    soundEngine.playRadioComms();
  }

  private setupChapterObjective(waveNum: number): void {
    this.clearObjectiveProp();
    this.arena.setChapterAtmosphere(waveNum);
    const briefing = getWaveBriefing(waveNum);
    this.objectiveKind = briefing.objectiveKind;
    this.objectiveLabel = briefing.objectiveLabel;
    this.bossSpawnedInWave = false;
    this.midWaveRadioSent = false;
    this.objectiveCompleted = false;
    this.objectiveHoldProgress = 0;

    if (waveNum === 1) {
      this.objectiveX = 1.5;
      this.objectiveZ = 2.2;
      this.objectiveProp = createMissionObjectiveProp('uplink');
      this.objectiveProp.root.position.set(this.objectiveX, 0, this.objectiveZ);
      this.scene.add(this.objectiveProp.root);
      this.triggerRadioComms(
        'Kapitan Şahin',
        'QARTAL-COMMS',
        'Qartal-1, giriş xəttini yar və yaşıl Rabitə Terminalını bərpa et!',
        'command',
      );
    } else if (waveNum === 2) {
      this.objectiveX = -9.5;
      this.objectiveZ = 7.5;
      this.objectiveHp = 160;
      this.objectiveMaxHp = 160;
      this.objectiveProp = createMissionObjectiveProp('jammer');
      this.objectiveProp.root.position.set(this.objectiveX, 0, this.objectiveZ);
      this.scene.add(this.objectiveProp.root);
      this.triggerRadioComms(
        'Overwatch',
        'PEYK DƏSTƏYİ',
        'Hücumçular anbarlara sızıb! Qırmızı Alpha qarışdırıcısını atəşlə dağıt!',
        'ally',
      );
    } else if (waveNum === 3) {
      this.objectiveX = 10.5;
      this.objectiveZ = -7.5;
      this.objectiveHp = 160;
      this.objectiveMaxHp = 160;
      this.objectiveProp = createMissionObjectiveProp('jammer');
      this.objectiveProp.root.position.set(this.objectiveX, 0, this.objectiveZ);
      this.scene.add(this.objectiveProp.root);
      this.triggerRadioComms(
        'Kapitan Şahin',
        'QARTAL-COMMS',
        'Ağır zirehlilər yaxınlaşır! Beta qarışdırıcısını dağıt, [E] ilə Dron çağır.',
        'command',
      );
    } else if (waveNum === 4) {
      this.objectiveX = 0;
      this.objectiveZ = 0;
      this.objectiveProp = createMissionObjectiveProp('hold');
      this.objectiveProp.root.position.set(0, 0, 0);
      this.scene.add(this.objectiveProp.root);
      this.triggerRadioComms(
        'Overwatch',
        'PEYK DƏSTƏYİ',
        'Helipad mərkəzindəki qızılı zonaya gir — təxliyə siqnalını aktivləşdiririk!',
        'ally',
      );
    } else if (waveNum === 5) {
      this.objectiveX = 0;
      this.objectiveZ = -22;
      this.triggerRadioComms(
        'Komandir Xəncər',
        'QARA QARTAL',
        'Qala-04 bizə məxsusdur! Mühafizəçilər, onu dayandırın!',
        'enemy',
      );
    } else {
      this.objectiveCompleted = true;
      this.triggerRadioComms(
        'Overwatch',
        'PEYK DƏSTƏYİ',
        `Dalğa ${waveNum} başladı — bütün bölmələr mövqeni qorusun!`,
        'ally',
      );
    }
  }

  private beginWave(waveNum: number): void {
    this.wave = waveNum;
    const cfg = getWaveConfig(waveNum);
    this.waveToSpawn = cfg.totalEnemies;
    this.waveSpawnTimer = 0.6;
    this.betweenWaveTimer = 0;
    const briefing = getWaveBriefing(waveNum);
    this.waveBanner = waveNum <= MAX_STORY_WAVES ? briefing.title.toUpperCase() : `DALĞA ${waveNum}`;
    this.waveBannerTimer = 2.6;

    this.setupChapterObjective(waveNum);

    // Immediate opening contact pair so courtyard never feels empty
    const immediate = Math.min(2, this.waveToSpawn);
    for (let i = 0; i < immediate; i++) {
      this.spawnWaveEnemy();
    }
  }

  private spawnBossEnemy(): void {
    if (this.bossSpawnedInWave) return;
    this.bossSpawnedInWave = true;
    const arch: EnemyArchetype = 'boss';
    const spec = ENEMY_SPECS[arch];
    const diff = DIFFICULTY_SPECS[this.selectedDifficulty];
    const resolved = resolveAllCollisions(0, -26, ENEMY_RADIUS, this.arena.colliders);
    const rig = createEnemySoldier(arch, this.textures, this.isSoftwareGl);
    rig.root.position.set(resolved.x, 0, resolved.z);
    this.scene.add(rig.root);

    const scaledHp = Math.round(spec.hp * diff.enemyHpScale);
    this.enemies.push({
      id: this.enemyIdSeq++,
      archetype: arch,
      rig,
      x: resolved.x,
      z: resolved.z,
      yaw: Math.atan2(this.playerX - resolved.x, this.playerZ - resolved.z),
      hp: scaledHp,
      maxHp: scaledHp,
      speed: spec.speed,
      damage: Math.round(spec.damage * diff.enemyDamageScale),
      state: 'moving',
      telegraphTimer: 0,
      fireCooldown: 0.9,
      hitFlashTimer: 0,
      stunTimer: 0,
      dyingTimer: 0,
      strafeDir: 1,
      strafeTimer: 1.8,
      gaitPhase: 0,
    });

    this.comboBanner = 'HƏDƏF GÖRÜNDÜ: KOMANDİR XƏNCƏR';
    this.comboBannerTimer = 2.6;
    this.triggerRadioComms(
      'Kapitan Şahin',
      'QARTAL-COMMS',
      'Komandir Xəncər şimaldan meydana girdi! Bütün atəşi üzərinə cəmlə!',
      'command',
    );
  }

  private spawnWaveEnemy(): void {
    if (this.waveToSpawn <= 0) return;
    const cfg = getWaveConfig(this.wave);
    const diff = DIFFICULTY_SPECS[this.selectedDifficulty];
    const arch = pickArchetypeForWave(this.wave, Math.random());
    const spec = ENEMY_SPECS[arch];

    let chosen = this.arena.spawnPoints[0];
    let bestDist = -1;
    const startIdx = Math.floor(Math.random() * this.arena.spawnPoints.length);
    for (let k = 0; k < this.arena.spawnPoints.length; k++) {
      const pt =
        this.arena.spawnPoints[(startIdx + k) % this.arena.spawnPoints.length];
      const d = Math.hypot(pt.x - this.playerX, pt.z - this.playerZ);
      if (d > 16) {
        chosen = pt;
        break;
      }
      if (d > bestDist) {
        bestDist = d;
        chosen = pt;
      }
    }

    const jitterX = (Math.random() - 0.5) * 2.4;
    const jitterZ = (Math.random() - 0.5) * 2.4;
    const resolved = resolveAllCollisions(
      chosen.x + jitterX,
      chosen.z + jitterZ,
      ENEMY_RADIUS,
      this.arena.colliders,
    );

    const rig = createEnemySoldier(arch, this.textures, this.isSoftwareGl);
    rig.root.position.set(resolved.x, 0, resolved.z);
    this.scene.add(rig.root);

    const scaledHp = Math.round(spec.hp * diff.enemyHpScale);
    this.enemies.push({
      id: this.enemyIdSeq++,
      archetype: arch,
      rig,
      x: resolved.x,
      z: resolved.z,
      yaw: Math.atan2(this.playerX - resolved.x, this.playerZ - resolved.z),
      hp: scaledHp,
      maxHp: scaledHp,
      speed: spec.speed * cfg.speedScale,
      damage: Math.round(spec.damage * cfg.damageScale * diff.enemyDamageScale),
      state: 'moving',
      telegraphTimer: 0,
      fireCooldown: 0.7 + Math.random() * 0.6,
      hitFlashTimer: 0,
      stunTimer: 0,
      dyingTimer: 0,
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      strafeTimer: 1.5 + Math.random() * 1.5,
      gaitPhase: Math.random() * Math.PI * 2,
    });
    this.waveToSpawn -= 1;
  }

  private bindEvents(): void {
    const canvas = this.renderer.domElement;

    const onResize = () => {
      if (this.disposed) return;
      const w = Math.max(1, this.container.clientWidth || window.innerWidth);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setPixelRatio(
        computeTargetPixelRatio(
          w,
          h,
          window.devicePixelRatio || 1,
          this.isSoftwareGl,
          this.graphicsQuality,
        ),
      );
      this.renderer.setSize(w, h);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      this.keys.add(e.code);
      if (this.phase !== 'playing') return;

      if (e.code === 'Space') {
        this.jumpBufferTimer = 0.12;
      } else if (e.code === 'KeyR') {
        this.triggerReload();
      } else if (e.code === 'KeyG') {
        this.throwGrenade();
      } else if (e.code === 'KeyX') {
        this.throwFlashbang();
      } else if (e.code === 'KeyC') {
        this.triggerSlide();
      } else if (e.code === 'KeyV') {
        this.useArmorPlate();
      } else if (e.code === 'KeyU') {
        this.triggerUavSweep();
      } else if (e.code === 'KeyE') {
        this.triggerKillstreak();
      } else if (e.code === 'KeyN') {
        this.toggleNvg();
      } else if (e.code === 'KeyQ') {
        this.toggleAds();
      } else if (e.code === 'Digit1') {
        this.switchWeapon(this.loadoutWeapons[0]);
      } else if (e.code === 'Digit2') {
        this.switchWeapon(this.loadoutWeapons[1]);
      } else if (e.code === 'Digit3') {
        this.switchWeapon('scarh');
      } else if (e.code === 'Digit4') {
        this.switchWeapon('spas12');
      } else if (e.code === 'Digit5') {
        this.switchWeapon('msr');
      } else if (e.code === 'KeyF') {
        this.keyFireHeld = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyF') {
        this.keyFireHeld = false;
      }
    };

    const onBlur = () => {
      this.clearHeldInputs();
    };

    const onVisibility = () => {
      if (document.hidden) {
        this.clearHeldInputs();
      }
    };

    const onPointerLockChange = () => {
      this.pointerLocked = document.pointerLockElement === canvas;
      this.emitHud();
    };

    const onMouseDown = (e: MouseEvent) => {
      if (this.phase !== 'playing') return;
      soundEngine.unlock();
      if (e.button === 0) {
        if (!this.pointerLocked) {
          this.isMouseDragging = true;
          this.lastPointerX = e.clientX;
          this.lastPointerY = e.clientY;
        }
        this.mouseFireHeld = true;
      } else if (e.button === 2) {
        this.adsDesired = true;
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) {
        this.mouseFireHeld = false;
        this.isMouseDragging = false;
      } else if (e.button === 2) {
        this.adsDesired = false;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (this.phase !== 'playing') return;
      if (this.pointerLocked) {
        this.addLookDelta(e.movementX, e.movementY);
      } else if (this.isMouseDragging) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.addLookDelta(dx, dy);
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onDblClick = () => {
      if (this.phase === 'playing' && !this.pointerLocked) {
        this.requestPointerLock();
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.addEventListener('dblclick', onDblClick);
    canvas.addEventListener('webglcontextlost', onContextLost);

    this.unbindEvents = () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('dblclick', onDblClick);
      canvas.removeEventListener('webglcontextlost', onContextLost);
    };
  }

  private unbindEvents: () => void = () => {};

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.phase === 'title') {
      this.updateTitleFlyover(dt);
    } else if (this.phase === 'briefing') {
      this.updateBriefingView(dt);
    } else if (this.phase === 'playing') {
      this.updatePlaying(dt);
    }

    this.updateParticles(dt);
    this.updateTracers(dt);

    this.renderer.render(this.scene, this.camera);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  }

  private updateTitleFlyover(dt: number): void {
    this.elapsedTime += dt;
    const t = this.elapsedTime * 0.16;
    const radius = 25;
    this.camera.position.set(
      Math.sin(t) * radius,
      9.2 + Math.sin(t * 2) * 1.1,
      Math.cos(t) * radius,
    );
    this.camera.lookAt(0, 1.8, -2);
    if (Math.abs(this.camera.fov - 64) > 0.1) {
      this.camera.fov = 64;
      this.camera.updateProjectionMatrix();
    }

    // Animate world radar dish, circling Recon UAV drone + propeller, and desert dust motes
    this.arena.radarDish.rotation.y += dt * 1.1;
    const uavT = this.elapsedTime * 0.28;
    this.arena.uavDrone.position.set(
      Math.cos(uavT) * 26,
      24 + Math.sin(uavT * 2) * 0.8,
      Math.sin(uavT) * 26,
    );
    this.arena.uavDrone.rotation.y = -uavT;
    this.arena.uavDrone.rotation.z = 0.18;
    const prop = this.arena.uavDrone.userData.propeller as THREE.Object3D | undefined;
    if (prop) prop.rotation.z += dt * 28;
    this.arena.dustPoints.rotation.y += dt * 0.018;

    // Animate patrolling soldiers on the live compound floor
    for (const p of this.titlePatrollers) {
      p.gaitPhase += dt * 4.5;
      const orbitA = this.elapsedTime * 0.35 + p.id * -1.3;
      const nx = p.x + Math.cos(orbitA) * 0.02;
      const nz = p.z + Math.sin(orbitA) * 0.02;
      p.rig.root.position.set(nx, 0, nz);
      p.rig.root.rotation.y = -orbitA;
      p.rig.leftLeg.rotation.x = Math.sin(p.gaitPhase) * 0.45;
      p.rig.rightLeg.rotation.x = -Math.sin(p.gaitPhase) * 0.45;
      p.rig.leftArm.rotation.x = -Math.sin(p.gaitPhase) * 0.25;
    }
  }

  private updateBriefingView(dt: number): void {
    this.elapsedTime += dt;
    this.camera.position.set(this.playerX, this.playerY, this.playerZ);
    this.camera.rotation.set(
      this.pitch + Math.sin(this.elapsedTime * 0.55) * 0.012,
      this.yaw + Math.cos(this.elapsedTime * 0.4) * 0.025,
      0,
      'YXZ',
    );
    if (Math.abs(this.camera.fov - 74) > 0.1) {
      this.camera.fov = 74;
      this.camera.updateProjectionMatrix();
    }
    this.arena.radarDish.rotation.y += dt * 1.1;
    const uavT = this.elapsedTime * 0.28;
    this.arena.uavDrone.position.set(
      Math.cos(uavT) * 26,
      24 + Math.sin(uavT * 2) * 0.8,
      Math.sin(uavT) * 26,
    );
    this.arena.uavDrone.rotation.y = -uavT;
    this.arena.uavDrone.rotation.z = 0.18;
    const prop = this.arena.uavDrone.userData.propeller as THREE.Object3D | undefined;
    if (prop) prop.rotation.z += dt * 28;
    this.arena.dustPoints.rotation.y += dt * 0.018;
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.renderer.setPixelRatio(
      computeTargetPixelRatio(
        w,
        h,
        window.devicePixelRatio || 1,
        this.isSoftwareGl,
        this.graphicsQuality,
      ),
    );
    this.renderer.setSize(w, h);
  }

  private updatePlaying(dt: number): void {
    // Hitstop pauses simulation physics briefly while visual juice continues
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateCameraVisuals(dt, 0);
      return;
    }

    this.elapsedTime += dt;
    this.arena.radarDish.rotation.y += dt * 1.1;
    const uavT = this.elapsedTime * 0.28;
    this.arena.uavDrone.position.set(
      Math.cos(uavT) * 26,
      24 + Math.sin(uavT * 2) * 0.8,
      Math.sin(uavT) * 26,
    );
    this.arena.uavDrone.rotation.y = -uavT;
    this.arena.uavDrone.rotation.z = 0.18;
    const prop = this.arena.uavDrone.userData.propeller as THREE.Object3D | undefined;
    if (prop) prop.rotation.z += dt * 28;
    this.arena.dustPoints.rotation.y += dt * 0.018;

    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer -= dt;
      if (this.waveBannerTimer <= 0) this.waveBanner = null;
    }
    if (this.radioTimer > 0) {
      this.radioTimer -= dt;
      if (this.radioTimer <= 0) this.radioMessage = null;
    }
    if (this.comboWindowTimer > 0) {
      this.comboWindowTimer = Math.max(0, this.comboWindowTimer - dt);
      if (this.comboWindowTimer <= 0) this.comboCount = 0;
    }
    if (this.comboBannerTimer > 0) {
      this.comboBannerTimer -= dt;
      if (this.comboBannerTimer <= 0) this.comboBanner = null;
    }
    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer -= dt;
      if (this.hitmarkerTimer <= 0) this.hitmarkerKind = 'none';
    }
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    }
    if (this.slideCooldown > 0) {
      this.slideCooldown = Math.max(0, this.slideCooldown - dt);
    }
    if (this.uavActiveTimer > 0) {
      this.uavActiveTimer = Math.max(0, this.uavActiveTimer - dt);
    }

    // Pending UAV Drone Strike impacts
    for (let i = this.pendingStrikes.length - 1; i >= 0; i--) {
      const s = this.pendingStrikes[i];
      s.timer -= dt;
      if (s.timer <= 0) {
        _v1.set(s.x, 0.5, s.z);
        this.triggerExplosion(_v1, 7.5, 190);
        this.pendingStrikes.splice(i, 1);
      }
    }

    // 1. Player Movement & Physics (including Tactical Slide, Tac-Sprint & Lightweight Perk)
    let moveRight = this.touchMoveX;
    let moveFwd = this.touchMoveY;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveFwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveFwd -= 1;

    const inputLen = Math.hypot(moveRight, moveFwd);
    if (inputLen > 1) {
      moveRight /= inputLen;
      moveFwd /= inputLen;
    }

    const perkSpeedMult = this.selectedPerk === 'lightweight' ? 1.16 : 1.0;
    let vx = 0;
    let vz = 0;

    if (this.slideTimer > 0) {
      this.slideTimer = Math.max(0, this.slideTimer - dt);
      this.isSprinting = false;
      const slideSpeed = 12.8 * perkSpeedMult * (0.45 + 0.55 * (this.slideTimer / 0.45));
      vx = this.slideDirX * slideSpeed;
      vz = this.slideDirZ * slideSpeed;
    } else {
      const sprinting =
        (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchMoveY > 0.85) &&
        !this.adsDesired &&
        moveFwd > 0.2;
      this.isSprinting = sprinting;
      const baseSpeed = (this.adsDesired ? 4.2 : sprinting ? 9.6 : 6.7) * perkSpeedMult;

      _vForward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      _vRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

      vx = (_vRight.x * moveRight + _vForward.x * moveFwd) * baseSpeed;
      vz = (_vRight.z * moveRight + _vForward.z * moveFwd) * baseSpeed;
    }

    const resolved = resolveAllCollisions(
      this.playerX + vx * dt,
      this.playerZ + vz * dt,
      PLAYER_RADIUS,
      this.arena.colliders,
    );
    const actualMoveDist = Math.hypot(resolved.x - this.playerX, resolved.z - this.playerZ);
    this.playerX = resolved.x;
    this.playerZ = resolved.z;

    if (this.isGrounded && this.slideTimer <= 0 && actualMoveDist > 0.002) {
      this.walkDistance += actualMoveDist;
      this.footstepAccum += actualMoveDist;
      if (this.footstepAccum >= (this.isSprinting ? 1.8 : 2.15)) {
        this.footstepAccum = 0;
        soundEngine.playFootstep();
      }
    }

    // Jump & Gravity
    if (this.isGrounded) {
      this.coyoteTimer = 0.1;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer -= dt;
      if (this.coyoteTimer > 0) {
        this.playerVelY = 6.6;
        this.isGrounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
      }
    }
    if (!this.isGrounded) {
      this.playerVelY -= 18.5 * dt;
      this.playerY += this.playerVelY * dt;
      if (this.playerY <= 1.7) {
        this.playerY = 1.7;
        this.playerVelY = 0;
        this.isGrounded = true;
      }
    }

    // 2. Reload & Weapon Firing
    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloading = false;
        const spec = this.getActiveWeaponSpec(this.activeWeapon);
        this.weaponStates[this.activeWeapon] = applyReload(
          this.weaponStates[this.activeWeapon],
          spec,
        );
      }
    }

    if (this.fireTimer > 0) this.fireTimer -= dt;
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        const activeVm = this.viewmodels[this.activeWeapon];
        activeVm.muzzleFlash.visible = false;
        activeVm.boltMesh.position.z = -0.02;
        this.muzzlePointLight.intensity = 0;
      }
    }

    this.updateCameraVisuals(dt, actualMoveDist / Math.max(dt, 0.001));

    const manualFire = this.mouseFireHeld || this.touchFireHeld || this.keyFireHeld;
    const autoTargetLocked = this.autoFire && !this.reloading && this.checkAutoFireSight();
    if ((manualFire || autoTargetLocked) && !this.reloading && this.fireTimer <= 0) {
      this.firePlayerWeapon();
    }

    // 3. Wave Spawning, Boss Trigger & Chapter Objectives
    this.updateChapterObjective(dt);

    if (this.waveToSpawn > 0) {
      const cfg = getWaveConfig(this.wave);
      const aliveCount = this.enemies.filter((e) => e.state !== 'dying').length;
      if (this.wave === 5 && !this.bossSpawnedInWave && this.waveToSpawn <= cfg.totalEnemies - 2) {
        this.spawnBossEnemy();
      }
      this.waveSpawnTimer -= dt;
      if (this.waveSpawnTimer <= 0 && aliveCount < cfg.maxConcurrent) {
        this.spawnWaveEnemy();
        this.waveSpawnTimer = cfg.spawnInterval;
      }
    } else if (this.wave === 5 && !this.bossSpawnedInWave) {
      this.spawnBossEnemy();
    } else if (this.enemies.length === 0 && this.objectiveCompleted) {
      if (!this.endlessMode && this.wave >= MAX_STORY_WAVES) {
        this.awardXp(220);
        this.finishGame('victory');
        return;
      }
      this.betweenWaveTimer += dt;
      if (this.betweenWaveTimer === dt) {
        this.awardXp(200);
        this.waveBanner = `FƏSİL ${this.wave} TAMAMLANDI`;
        this.waveBannerTimer = 2.0;
        this.hp = Math.min(this.maxHp, this.hp + 20);
        this.armorPlates = Math.min(this.maxArmorPlates, this.armorPlates + 1);
        this.grenades = Math.min(4, this.grenades + 1);
        this.flashbangs = Math.min(3, this.flashbangs + 1);
      }
      if (this.betweenWaveTimer >= 2.0) {
        this.prepareWaveBriefing(this.wave + 1);
      }
    }

    // 4. Enemies AI & Combat
    this.updateEnemies(dt);

    // 5. Grenades & Pickups
    this.updateGrenades(dt);
    this.updatePickups(dt);
  }

  private updateChapterObjective(dt: number): void {
    if (this.objectiveProp) {
      this.objectiveProp.spinnerMesh.rotation.y += dt * 2.6;
      const pulse = 1 + Math.sin(this.elapsedTime * 4) * 0.06;
      this.objectiveProp.ringMesh.scale.set(pulse, pulse, 1);
    }

    const aliveEnemies = this.enemies.filter((e) => e.state !== 'dying').length;
    const combatCleared = this.waveToSpawn === 0 && aliveEnemies === 0;

    if (this.objectiveKind === 'uplink' && !this.objectiveCompleted) {
      if (combatCleared && !this.midWaveRadioSent) {
        this.midWaveRadioSent = true;
        this.triggerRadioComms(
          'Kapitan Şahin',
          'QARTAL-COMMS',
          'Bölgə təmizdir! İndi yaşıl Rabitə Terminalının yanına get!',
          'command',
        );
      }
      const dist = Math.hypot(this.playerX - this.objectiveX, this.playerZ - this.objectiveZ);
      if (dist <= 3.4) {
        this.objectiveHoldProgress = Math.min(100, this.objectiveHoldProgress + dt * 45);
        if (this.objectiveHoldProgress >= 100) {
          this.objectiveCompleted = true;
          this.score += 250;
          this.clearObjectiveProp();
          soundEngine.playPickup();
          this.comboBanner = 'RABİTƏ TERMİNALI BƏRPA OLUNDU +250';
          this.comboBannerTimer = 2.0;
          this.triggerRadioComms(
            'Overwatch',
            'PEYK DƏSTƏYİ',
            'Siqnal bərpa olundu! Növbəti sektora keçid açılır.',
            'ally',
          );
        }
      }
    } else if (this.objectiveKind === 'hold' && !this.objectiveCompleted) {
      if (combatCleared && !this.midWaveRadioSent) {
        this.midWaveRadioSent = true;
        this.triggerRadioComms(
          'Overwatch',
          'PEYK DƏSTƏYİ',
          'Hücum dəf edildi! Helipad mərkəzindəki qızılı siqnal zonasını tamamla!',
          'ally',
        );
      }
      const dist = Math.hypot(this.playerX - this.objectiveX, this.playerZ - this.objectiveZ);
      if (dist <= 4.0) {
        const rate = combatCleared ? 48 : 22;
        this.objectiveHoldProgress = Math.min(100, this.objectiveHoldProgress + dt * rate);
        if (this.objectiveHoldProgress >= 100) {
          this.objectiveCompleted = true;
          this.score += 300;
          this.clearObjectiveProp();
          soundEngine.playPickup();
          this.comboBanner = 'HELİPAD SİQNALI AKTİVLƏŞDİ +300';
          this.comboBannerTimer = 2.0;
        }
      }
    } else if (this.objectiveKind === 'jammer' && !this.objectiveCompleted) {
      if (combatCleared && !this.midWaveRadioSent) {
        this.midWaveRadioSent = true;
        this.triggerRadioComms(
          'Overwatch',
          'PEYK DƏSTƏYİ',
          'Bütün əsgərlər məhv edildi — indi qırmızı Qarışdırıcı qutusunu atəşlə dağıt!',
          'ally',
        );
      }
    } else if (this.objectiveKind === 'boss' && !this.objectiveCompleted) {
      const boss = this.enemies.find((e) => e.archetype === 'boss' && e.state !== 'dying');
      if (boss) {
        this.objectiveX = boss.x;
        this.objectiveZ = boss.z;
      } else if (this.bossSpawnedInWave) {
        this.objectiveCompleted = true;
      }
    }
  }

  private damageObjective(dmg: number, hitPoint?: THREE.Vector3): void {
    if (this.objectiveKind !== 'jammer' || this.objectiveCompleted) return;
    this.objectiveHp = Math.max(0, this.objectiveHp - dmg);
    this.hitmarkerKind = 'hit';
    this.hitmarkerTimer = 0.14;
    soundEngine.playHitmarker(false, false);
    if (hitPoint) {
      this.spawnParticleBurst(hitPoint, 6, 0xf97316, 4.2);
    }
    if (this.objectiveHp <= 0) {
      this.objectiveCompleted = true;
      this.score += 300;
      const blastPos = new THREE.Vector3(this.objectiveX, 0.9, this.objectiveZ);
      this.clearObjectiveProp();
      this.triggerExplosion(blastPos, 5.2, 120);
      this.comboBanner = 'QARIŞDIRICI MƏHV EDİLDİ +300';
      this.comboBannerTimer = 2.2;
      this.triggerRadioComms(
        'Overwatch',
        'PEYK DƏSTƏYİ',
        'Qarışdırıcı sıradan çıxarıldı! Minimap və peyk bağlantısı tam təmizdir.',
        'ally',
      );
    }
  }

  private updateCameraVisuals(dt: number, moveSpeed: number): void {
    const spec = this.getActiveWeaponSpec(this.activeWeapon);
    this.adsBlend = THREE.MathUtils.damp(this.adsBlend, this.adsDesired ? 1 : 0, 14, dt);

    const slidePhase = this.slideTimer > 0 ? Math.sin((this.slideTimer / 0.45) * Math.PI) : 0;
    const sprintTarget =
      this.isSprinting && !this.adsDesired && !this.reloading && this.fireTimer <= 0 && this.slideTimer <= 0
        ? 1
        : 0;
    this.sprintBlend = THREE.MathUtils.damp(this.sprintBlend, sprintTarget, 11, dt);

    const baseFov = 74 + slidePhase * 8 + this.sprintBlend * 3.5;
    const targetFov = THREE.MathUtils.lerp(baseFov, spec.adsFov, this.adsBlend);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 12, dt);
    this.recoilYaw = THREE.MathUtils.damp(this.recoilYaw, 0, 12, dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.9);

    const shakeMag = this.trauma * this.trauma * 0.045;
    const shakeX = (Math.random() - 0.5) * 2 * shakeMag;
    const shakeY = (Math.random() - 0.5) * 2 * shakeMag;

    const bobAmp =
      this.isGrounded && this.slideTimer <= 0
        ? Math.min(1, moveSpeed / 6.7) * (1 - this.adsBlend * 0.72)
        : 0;
    const bobY = Math.sin(this.walkDistance * 2.3) * 0.045 * bobAmp;
    const bobX = Math.cos(this.walkDistance * 1.15) * 0.03 * bobAmp;
    const slideDip = -slidePhase * 0.68;
    const slideRoll = -slidePhase * 0.085;

    this.camera.position.set(this.playerX, this.playerY + bobY + slideDip, this.playerZ);
    _euler.set(
      THREE.MathUtils.clamp(this.pitch + this.recoilPitch + shakeY, -1.4, 1.4),
      this.yaw + this.recoilYaw + shakeX,
      slideRoll,
      'YXZ',
    );
    this.camera.quaternion.setFromEuler(_euler);

    const hipX = 0.21 + bobX * 0.55 - this.sprintBlend * 0.05;
    const hipY = -0.19 + bobY * 0.45 - this.sprintBlend * 0.025;
    const hipZ = -0.39 + this.sprintBlend * 0.03;
    const adsX = 0;
    const adsY = -0.101;
    const adsZ = -0.28;

    const reloadDip = this.reloading ? Math.sin((this.reloadTimer / spec.reloadDuration) * Math.PI) * 0.12 : 0;
    const recoilBack = this.recoilPitch * 1.5;

    this.weaponMount.visible =
      this.phase === 'playing' &&
      !(this.activeWeapon === 'msr' && (this.adsDesired || this.adsBlend > 0.35));

    this.weaponMount.position.set(
      THREE.MathUtils.lerp(hipX, adsX, this.adsBlend),
      THREE.MathUtils.lerp(hipY, adsY, this.adsBlend) - reloadDip,
      THREE.MathUtils.lerp(hipZ, adsZ, this.adsBlend) + recoilBack,
    );
    this.weaponMount.rotation.set(
      this.recoilPitch * 1.8 - reloadDip * 2.8 + this.sprintBlend * 0.14 - slidePhase * 0.12,
      this.sprintBlend * 0.42,
      reloadDip * 1.6 + this.sprintBlend * 0.2 + slidePhase * 0.28,
    );
  }

  private checkAutoFireSight(): boolean {
    if (this.enemies.length === 0) return false;
    const st = this.weaponStates[this.activeWeapon];
    if (st.mag <= 0) return false;

    const spec = this.getActiveWeaponSpec(this.activeWeapon);
    this.raycaster.layers.set(1);
    this.raycaster.far = spec.range;
    this.raycaster.setFromCamera(_ndcCenter, this.camera);

    const targets: THREE.Object3D[] = [];
    for (const e of this.enemies) {
      if (e.state !== 'dying') {
        targets.push(e.rig.headCollider, e.rig.torsoCollider);
      }
    }
    if (targets.length === 0) return false;

    const enemyHits = this.raycaster.intersectObjects(targets, false);
    if (enemyHits.length === 0) return false;

    const hitDist = enemyHits[0].distance;
    this.raycaster.layers.set(0);
    const wallHits = this.raycaster.intersectObjects(this.arena.obstacleRayTargets, true);
    if (wallHits.length > 0 && wallHits[0].distance < hitDist) {
      return false;
    }
    return true;
  }

  private firePlayerWeapon(): void {
    const spec = this.getActiveWeaponSpec(this.activeWeapon);
    const st = this.weaponStates[this.activeWeapon];

    if (st.mag <= 0) {
      this.triggerReload();
      return;
    }

    st.mag -= 1;
    this.shotsFired += 1;
    this.fireTimer = 1 / spec.fireRate;
    const isSuppressed = this.equippedAttachments[this.activeWeapon]?.includes('suppressor') ?? false;
    soundEngine.playGunshot(this.activeWeapon, isSuppressed);

    const vm = this.viewmodels[this.activeWeapon];
    vm.muzzleFlash.visible = true;
    vm.muzzleFlash.scale.setScalar(isSuppressed ? 0.38 : 1.0);
    vm.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    vm.boltMesh.position.z = 0.038;
    if (!this.isSoftwareGl) {
      this.muzzlePointLight.intensity = isSuppressed ? 1.5 : 4.2;
    }
    this.muzzleFlashTimer = 0.048;

    const adsMult = 1 - this.adsBlend * 0.45;
    this.recoilPitch += spec.recoilPitch * adsMult;
    this.recoilYaw += (Math.random() - 0.5) * 2 * spec.recoilYaw * adsMult;
    this.trauma = Math.min(1, this.trauma + (spec.id === 'msr' || spec.id === 'spas12' ? 0.2 : 0.12));

    const hitTargets: THREE.Object3D[] = [];
    for (const e of this.enemies) {
      if (e.state !== 'dying') {
        hitTargets.push(e.rig.headCollider, e.rig.torsoCollider);
        if (e.rig.shieldCollider && e.stunTimer <= 0) {
          hitTargets.push(e.rig.shieldCollider);
        }
      }
    }
    for (const b of this.arena.barrels) {
      if (!b.exploded) hitTargets.push(b.colliderMesh);
    }
    for (const c of this.arena.destructibleCrates) {
      if (!c.destroyed) hitTargets.push(c.colliderMesh);
    }
    if (this.objectiveKind === 'jammer' && !this.objectiveCompleted && this.objectiveProp) {
      hitTargets.push(this.objectiveProp.hitCollider);
    }

    const spread = THREE.MathUtils.lerp(spec.hipSpread, spec.adsSpread, this.adsBlend);
    const pellets = spec.pellets ?? 1;
    let countedHitThisShot = false;

    for (let pIdx = 0; pIdx < pellets; pIdx++) {
      const aimOffset = new THREE.Vector2(
        (Math.random() - 0.5) * 2 * spread,
        (Math.random() - 0.5) * 2 * spread,
      );

      this.raycaster.layers.set(0);
      this.raycaster.far = spec.range;
      this.raycaster.setFromCamera(aimOffset, this.camera);
      const wallHits = this.raycaster.intersectObjects(this.arena.obstacleRayTargets, true);
      const wallDist = wallHits.length > 0 ? wallHits[0].distance : spec.range;

      this.raycaster.layers.set(1);
      const actorHits = this.raycaster.intersectObjects(hitTargets, false);

      let impactPoint: THREE.Vector3 | null = null;

      if (actorHits.length > 0 && actorHits[0].distance <= wallDist) {
        const hit = actorHits[0];
        impactPoint = hit.point;
        if (!countedHitThisShot) {
          this.shotsHit += 1;
          countedHitThisShot = true;
        }

        if (hit.object.userData.objectiveTarget) {
          this.damageObjective(spec.damage, hit.point);
        } else if (hit.object.userData.crateId !== undefined) {
          this.damageCrate(hit.object.userData.crateId as number, spec.damage, hit.point);
        } else if (hit.object.userData.barrelId !== undefined) {
          const barrel = this.arena.barrels[hit.object.userData.barrelId as number];
          if (barrel && !barrel.exploded) {
            barrel.hp -= spec.damage;
            this.spawnParticleBurst(hit.point, 6, 0xfacc15, 4.5);
            if (barrel.hp <= 0) {
              this.detonateBarrel(barrel.id);
            }
          }
        } else if (hit.object.userData.part === 'shield') {
          const shieldEnemy = this.enemies.find((e) => e.rig.shieldCollider === hit.object);
          soundEngine.playShieldRicochet();
          this.spawnParticleBurst(hit.point, 7, 0xbae6fd, 5.2);
          if (shieldEnemy) {
            const chip = Math.max(4, Math.round(spec.damage * 0.14));
            this.damageEnemy(shieldEnemy, chip, false, hit.point, false);
          }
        } else {
          const hitEnemy = this.enemies.find(
            (e) => e.rig.headCollider === hit.object || e.rig.torsoCollider === hit.object,
          );
          if (hitEnemy) {
            const isHeadshot = hit.object.userData.part === 'head';
            const dmg = computeShotDamage(spec, hit.distance, isHeadshot);
            this.damageEnemy(hitEnemy, dmg, isHeadshot, hit.point, false);
          }
        }
      } else if (wallHits.length > 0) {
        impactPoint = wallHits[0].point;
        this.spawnParticleBurst(wallHits[0].point, 3, 0xd6c7b0, 3.2);
      }

      if (pIdx < 3) {
        vm.muzzlePoint.getWorldPosition(_v1);
        if (!impactPoint) {
          _v2.copy(this.raycaster.ray.origin).addScaledVector(this.raycaster.ray.direction, 45);
        } else {
          _v2.copy(impactPoint);
        }
        this.spawnTracer(_v1, _v2);
      }
    }

    vm.ejectionPoint.getWorldPosition(_v1);
    _vRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    _v2.set(
      _vRight.x * (2.2 + Math.random() * 1.2),
      1.8 + Math.random() * 0.9,
      _vRight.z * (2.2 + Math.random() * 1.2),
    );
    this.spawnSingleParticle(_v1, _v2, 0xfbbf24, 0.32, 0.48);

    if (st.mag === 0 && st.reserve > 0) {
      this.triggerReload();
    }
  }

  private damageCrate(crateId: number, dmg: number, hitPoint: THREE.Vector3): void {
    const crate = this.arena.destructibleCrates[crateId];
    if (!crate || crate.destroyed) return;
    crate.hp -= dmg;
    this.spawnParticleBurst(hitPoint, 5, 0xd9b382, 3.6);
    if (crate.hp <= 0) {
      crate.destroyed = true;
      crate.mesh.visible = false;
      const boxIdx = this.arena.colliders.indexOf(crate.box);
      if (boxIdx >= 0) {
        this.arena.colliders.splice(boxIdx, 1);
      }
      soundEngine.playCrateBreak();
      _v1.set(crate.x, 0.65, crate.z);
      this.spawnParticleBurst(_v1, 14, 0xd9b382, 5.2);

      const kind = this.hp < 75 ? 'medkit' : 'ammo';
      const mesh = createPickupMesh(kind, this.textures);
      mesh.position.set(crate.x, 0, crate.z);
      this.scene.add(mesh);
      this.pickups.push({
        id: this.pickupIdSeq++,
        kind,
        mesh,
        x: crate.x,
        z: crate.z,
        age: 0,
      });
    }
  }

  private saveCareerStats(): void {
    try {
      localStorage.setItem(CAREER_STATS_KEY, JSON.stringify(this.careerStats));
    } catch {
      // ignore storage failures
    }
  }

  private awardXp(baseXp: number): void {
    const mult = DIFFICULTY_SPECS[this.selectedDifficulty].xpMult;
    this.careerStats.xp += Math.round(baseXp * mult);

    for (const chal of CHALLENGE_SPECS) {
      if (this.careerStats.completedChallengeIds.includes(chal.id)) continue;
      const metricVal =
        chal.metric === 'headshots'
          ? this.careerStats.totalHeadshots
          : chal.metric === 'explosives'
            ? this.careerStats.totalExplosiveKills
            : this.careerStats.totalKills;
      if (metricVal >= chal.target) {
        this.careerStats.completedChallengeIds.push(chal.id);
        this.careerStats.xp += chal.xpReward;
        this.comboBanner = `TAPŞIRIQ: ${chal.title.toUpperCase()} +${chal.xpReward} XP`;
        this.comboBannerTimer = 2.6;
      }
    }
    this.saveCareerStats();
  }

  private damageEnemy(
    enemy: ActiveEnemy,
    dmg: number,
    isHeadshot: boolean,
    hitPoint?: THREE.Vector3,
    isExplosive = false,
  ): void {
    if (enemy.state === 'dying') return;
    enemy.hp -= dmg;
    enemy.hitFlashTimer = 0.055;
    for (const m of enemy.rig.flashMeshes) {
      (m.material as THREE.MeshStandardMaterial).emissive.setHex(0xffffff);
      (m.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.85;
    }

    if (hitPoint) {
      this.spawnParticleBurst(hitPoint, isHeadshot ? 10 : 6, isHeadshot ? 0xfef08a : 0xef4444, 4.5);
    }

    this.trauma = Math.min(1, this.trauma + (isHeadshot ? 0.24 : 0.08));

    if (enemy.hp <= 0) {
      enemy.state = 'dying';
      enemy.dyingTimer = 0.36;
      enemy.rig.telegraphBeam.visible = false;
      this.kills += 1;
      if (isHeadshot) this.headshots += 1;

      if (enemy.archetype === 'boss') {
        this.objectiveCompleted = true;
        this.triggerRadioComms(
          'Kapitan Şahin',
          'QARTAL-COMMS',
          'Komandir Xəncər məhv edildi! Qalan qüvvələri təmizləyin!',
          'command',
        );
      }

      if (this.killstreakProgress < KILLSTREAK_THRESHOLD) {
        this.killstreakProgress += 1;
        if (this.killstreakProgress === UAV_THRESHOLD && !this.uavReady) {
          this.uavReady = true;
          soundEngine.playKillstreakReady();
          this.comboBanner = 'UAV KƏŞFİYYATI HAZIRDIR [U]';
          this.comboBannerTimer = 2.0;
        } else if (this.killstreakProgress >= KILLSTREAK_THRESHOLD) {
          soundEngine.playKillstreakReady();
          this.comboBanner = 'AC-130 DRON ZƏRBƏSİ HAZIRDIR [E]';
          this.comboBannerTimer = 2.2;
        }
      }

      this.comboCount = this.comboWindowTimer > 0 ? this.comboCount + 1 : 1;
      this.comboWindowTimer = 3.2;
      const comboLabel = getComboLabel(this.comboCount);
      if (comboLabel) {
        this.comboBanner = comboLabel;
        this.comboBannerTimer = 1.8;
      }

      const pts = ENEMY_SPECS[enemy.archetype].scoreValue + (isHeadshot ? 50 : 0);
      this.score += pts;
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        try {
          localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
        } catch {
          // ignore storage failures
        }
      }

      const prevStats: CareerStats = {
        ...this.careerStats,
        completedChallengeIds: [...this.careerStats.completedChallengeIds],
      };
      this.careerStats.totalKills += 1;
      if (isHeadshot) this.careerStats.totalHeadshots += 1;
      if (isExplosive) this.careerStats.totalExplosiveKills += 1;
      this.careerStats.bestScore = Math.max(this.careerStats.bestScore, this.bestScore);
      this.awardXp(25 + (isHeadshot ? 15 : 0));

      const unlockedCamos = getNewlyUnlockedCamos(prevStats, this.careerStats);
      if (unlockedCamos.length > 0) {
        this.comboBanner = `YENİ KAMUFLYAJ: ${WEAPON_CAMOS[unlockedCamos[0]].name.toUpperCase()}`;
        this.comboBannerTimer = 2.4;
      }

      this.hitmarkerKind = 'kill';
      this.hitmarkerTimer = 0.2;
      this.hitstopTimer = 0.036;
      soundEngine.playHitmarker(isHeadshot, true);

      const label = ENEMY_SPECS[enemy.archetype].label;
      this.killFeed.unshift({
        id: this.killFeedSeq++,
        text: isHeadshot ? `${label} · BAŞDAN ZƏRBƏ +${pts}` : `${label} məhv edildi +${pts}`,
        isHeadshot,
        timestamp: this.elapsedTime,
      });
      if (this.killFeed.length > 3) this.killFeed.pop();

      if (Math.random() < 0.4) {
        const kind = this.hp < 65 && Math.random() < 0.65 ? 'medkit' : 'ammo';
        const mesh = createPickupMesh(kind, this.textures);
        mesh.position.set(enemy.x, 0, enemy.z);
        this.scene.add(mesh);
        this.pickups.push({
          id: this.pickupIdSeq++,
          kind,
          mesh,
          x: enemy.x,
          z: enemy.z,
          age: 0,
        });
      }
    } else {
      this.hitmarkerKind = 'hit';
      this.hitmarkerTimer = 0.14;
      soundEngine.playHitmarker(isHeadshot, false);
    }
  }

  private detonateBarrel(barrelId: number): void {
    const barrel = this.arena.barrels[barrelId];
    if (!barrel || barrel.exploded) return;
    barrel.exploded = true;
    barrel.mesh.visible = false;
    _v1.set(barrel.x, 0.8, barrel.z);
    this.triggerExplosion(_v1, 7.2, 165);
  }

  private detonateFlashbang(center: THREE.Vector3): void {
    soundEngine.playFlashbang();
    this.trauma = Math.min(1, this.trauma + 0.22);
    this.spawnParticleBurst(center, 22, 0xf8fafc, 8.5);
    let stunnedCount = 0;
    for (const e of this.enemies) {
      if (e.state === 'dying') continue;
      const d = Math.hypot(e.x - center.x, e.z - center.z);
      if (d <= 9.5) {
        e.stunTimer = 3.6;
        e.state = 'moving';
        e.rig.telegraphBeam.visible = false;
        stunnedCount += 1;
      }
    }
    if (stunnedCount > 0) {
      this.comboBanner = `FLASHBANG: ${stunnedCount} DÜŞMƏN İFLİC OLDU!`;
      this.comboBannerTimer = 1.6;
    }
  }

  private triggerExplosion(center: THREE.Vector3, radius: number, maxDmg: number): void {
    soundEngine.playExplosion();
    this.hitstopTimer = 0.048;
    this.trauma = Math.min(1, this.trauma + 0.75);
    this.spawnParticleBurst(center, 28, 0xff6b1a, 10.5);
    this.spawnParticleBurst(center, 16, 0x334155, 6.0);

    for (const e of this.enemies) {
      if (e.state === 'dying') continue;
      const d = Math.hypot(e.x - center.x, e.z - center.z);
      const dmg = computeExplosionDamage(d, radius, maxDmg);
      if (dmg > 0) {
        this.damageEnemy(e, dmg, false, undefined, true);
      }
    }

    if (this.objectiveKind === 'jammer' && !this.objectiveCompleted) {
      const jd = Math.hypot(this.objectiveX - center.x, this.objectiveZ - center.z);
      const jDmg = computeExplosionDamage(jd, radius, maxDmg);
      if (jDmg > 0) {
        this.damageObjective(jDmg, center);
      }
    }

    for (const b of this.arena.barrels) {
      if (b.exploded) continue;
      const d = Math.hypot(b.x - center.x, b.z - center.z);
      if (d < radius * 0.85) {
        this.detonateBarrel(b.id);
      }
    }

    const playerDist = Math.hypot(this.playerX - center.x, this.playerZ - center.z);
    if (playerDist < radius * 0.75) {
      const selfDmg = Math.round(computeExplosionDamage(playerDist, radius * 0.75, 42));
      if (selfDmg > 0) this.applyDamageToPlayer(selfDmg, center.x, center.z);
    }
  }

  private updateEnemies(dt: number): void {
    let activeTelegraphs = this.enemies.filter((e) => e.state === 'telegraph').length;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];

      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        if (e.hitFlashTimer <= 0) {
          for (const m of e.rig.flashMeshes) {
            (m.material as THREE.MeshStandardMaterial).emissive.setHex(0x000000);
            (m.material as THREE.MeshStandardMaterial).emissiveIntensity = 0;
          }
        }
      }

      if (e.rig.rotors) {
        for (const r of e.rig.rotors) {
          r.rotation.y += dt * 26;
        }
      }

      if (e.state === 'dying') {
        e.dyingTimer -= dt;
        const p = 1 - Math.max(0, e.dyingTimer) / 0.36;
        e.rig.bodyGroup.rotation.x = -p * (Math.PI * 0.48);
        e.rig.bodyGroup.position.y = -p * 0.35;
        if (e.dyingTimer <= 0) {
          this.scene.remove(e.rig.root);
          this.enemies.splice(i, 1);
        }
        continue;
      }

      if (e.stunTimer > 0) {
        e.stunTimer = Math.max(0, e.stunTimer - dt);
        e.rig.bodyGroup.rotation.z = Math.sin(this.elapsedTime * 18) * 0.14;
        continue;
      }
      e.rig.bodyGroup.rotation.z = 0;

      const dx = this.playerX - e.x;
      const dz = this.playerZ - e.z;
      const dist = Math.max(0.01, Math.hypot(dx, dz));
      const targetYaw = Math.atan2(dx, dz);
      e.yaw = targetYaw;
      e.rig.root.rotation.y = e.yaw;

      // Kamikaze Drone detonates if within close proximity
      if (e.archetype === 'drone' && dist <= 2.1) {
        _v1.set(e.x, 1.4, e.z);
        this.spawnParticleBurst(_v1, 18, 0xff6b1a, 8.2);
        soundEngine.playExplosion();
        this.applyDamageToPlayer(e.damage, e.x, e.z);
        this.scene.remove(e.rig.root);
        this.enemies.splice(i, 1);
        continue;
      }

      const spec = ENEMY_SPECS[e.archetype];
      e.fireCooldown = Math.max(0, e.fireCooldown - dt);

      _v1.set(e.x, 1.45, e.z);
      _v2.set(this.playerX, this.playerY - 0.15, this.playerZ);
      _vDir.subVectors(_v2, _v1).normalize();
      this.raycaster.layers.set(0);
      this.raycaster.far = dist;
      this.raycaster.set(_v1, _vDir);
      const blocked = this.raycaster.intersectObjects(this.arena.obstacleRayTargets, true).length > 0;

      if (e.state === 'telegraph') {
        e.telegraphTimer -= dt;
        e.rig.telegraphBeam.visible = true;
        e.rig.rightArm.rotation.x = 0.06;
        if (e.telegraphTimer <= 0) {
          e.rig.telegraphBeam.visible = false;
          e.state = 'moving';
          e.fireCooldown = spec.fireCooldown;
          if (!blocked && dist < 44) {
            soundEngine.playEnemyShot();
            _v3.set(e.x, 1.35, e.z);
            this.spawnTracer(_v3, _v2);
            const accuracy = e.archetype === 'sniper' ? 0.84 : e.archetype === 'heavy' ? 0.8 : 0.68;
            if (Math.random() < accuracy) {
              this.applyDamageToPlayer(e.damage, e.x, e.z);
            }
          }
        }
        continue;
      }

      let moveX = 0;
      let moveZ = 0;
      const dirX = dx / dist;
      const dirZ = dz / dist;
      const perpX = -dirZ;
      const perpZ = dirX;

      e.strafeTimer -= dt;
      if (e.strafeTimer <= 0) {
        e.strafeTimer = 1.4 + Math.random() * 1.4;
        e.strafeDir *= -1;
      }

      if (e.archetype === 'rusher' || e.archetype === 'drone') {
        const approach = dist > spec.preferredRange ? 1.0 : 0.25;
        moveX = dirX * approach + perpX * e.strafeDir * (e.archetype === 'drone' ? 0.4 : 0.55);
        moveZ = dirZ * approach + perpZ * e.strafeDir * (e.archetype === 'drone' ? 0.4 : 0.55);
      } else if (e.archetype === 'sniper') {
        if (dist > spec.preferredRange || blocked) {
          moveX = dirX * 0.75 + perpX * e.strafeDir * 0.25;
          moveZ = dirZ * 0.75 + perpZ * e.strafeDir * 0.25;
        } else if (dist < 14) {
          moveX = -dirX * 0.8 + perpX * e.strafeDir * 0.4;
          moveZ = -dirZ * 0.8 + perpZ * e.strafeDir * 0.4;
        } else {
          moveX = perpX * e.strafeDir * 0.35;
          moveZ = perpZ * e.strafeDir * 0.35;
        }
      } else if (e.archetype === 'heavy' || e.archetype === 'shield') {
        if (dist > spec.preferredRange || blocked) {
          moveX = dirX * 0.92;
          moveZ = dirZ * 0.92;
        } else {
          moveX = perpX * e.strafeDir * 0.22;
          moveZ = perpZ * e.strafeDir * 0.22;
        }
      } else {
        if (dist > spec.preferredRange || blocked) {
          moveX = dirX * 0.85 + perpX * e.strafeDir * 0.35;
          moveZ = dirZ * 0.85 + perpZ * e.strafeDir * 0.35;
        } else if (dist < 8) {
          moveX = -dirX * 0.5 + perpX * e.strafeDir * 0.7;
          moveZ = -dirZ * 0.5 + perpZ * e.strafeDir * 0.7;
        } else {
          moveX = perpX * e.strafeDir * 0.75;
          moveZ = perpZ * e.strafeDir * 0.75;
        }
      }

      const mLen = Math.hypot(moveX, moveZ);
      if (mLen > 0.01) {
        moveX /= mLen;
        moveZ /= mLen;
        const nextPos = resolveAllCollisions(
          e.x + moveX * e.speed * dt,
          e.z + moveZ * e.speed * dt,
          ENEMY_RADIUS,
          this.arena.colliders,
        );
        const stepDist = Math.hypot(nextPos.x - e.x, nextPos.z - e.z);
        e.x = nextPos.x;
        e.z = nextPos.z;
        e.rig.root.position.set(e.x, 0, e.z);
        e.gaitPhase += stepDist * 3.1;
        e.rig.leftLeg.rotation.x = Math.sin(e.gaitPhase) * 0.55;
        e.rig.rightLeg.rotation.x = -Math.sin(e.gaitPhase) * 0.55;
        e.rig.leftArm.rotation.x = -Math.sin(e.gaitPhase) * 0.25;
      }

      if (
        e.archetype !== 'drone' &&
        !blocked &&
        dist <= spec.preferredRange + 14 &&
        e.fireCooldown <= 0 &&
        activeTelegraphs < 3
      ) {
        e.state = 'telegraph';
        e.telegraphTimer = spec.telegraphTime;
        activeTelegraphs += 1;
        soundEngine.playTelegraph();
      }
    }
  }

  private applyDamageToPlayer(dmg: number, sourceX: number, sourceZ: number): void {
    const res = applyPlayerDamage(this.hp, this.armor, dmg);
    this.hp = res.hp;
    this.armor = res.armor;
    this.damageFlash = 1.0;
    this.trauma = Math.min(1, this.trauma + 0.42);
    soundEngine.playPlayerHurt();

    const worldAngle = Math.atan2(sourceX - this.playerX, sourceZ - this.playerZ);
    this.damageDirectionAngle = worldAngle - this.yaw;

    if (this.hp <= 0) {
      this.finishGame('defeat');
    }
  }

  private updateGrenades(dt: number): void {
    for (let i = this.activeGrenades.length - 1; i >= 0; i--) {
      const g = this.activeGrenades[i];
      g.fuse -= dt;
      g.vel.y -= 16 * dt;
      g.pos.addScaledVector(g.vel, dt);
      if (g.pos.y <= 0.12) {
        g.pos.y = 0.12;
        g.vel.y = Math.abs(g.vel.y) * 0.35;
        g.vel.x *= 0.6;
        g.vel.z *= 0.6;
      }
      const bounced = resolveAllCollisions(g.pos.x, g.pos.z, 0.18, this.arena.colliders);
      g.pos.x = bounced.x;
      g.pos.z = bounced.z;
      g.mesh.position.copy(g.pos);
      g.mesh.rotation.x += dt * 8;

      if (g.fuse <= 0) {
        this.scene.remove(g.mesh);
        this.activeGrenades.splice(i, 1);
        if (g.kind === 'flash') {
          this.detonateFlashbang(g.pos);
        } else {
          this.triggerExplosion(g.pos, 6.8, 160);
        }
      }
    }
  }

  private updatePickups(dt: number): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.age += dt;
      p.mesh.rotation.y += dt * 2.2;
      p.mesh.position.y = Math.sin(p.age * 3.5) * 0.08;

      const d = Math.hypot(p.x - this.playerX, p.z - this.playerZ);
      if (d < 2.15) {
        soundEngine.playPickup();
        if (p.kind === 'medkit') {
          this.hp = Math.min(this.maxHp, this.hp + 32);
          this.armor = Math.min(this.maxArmor, this.armor + 16);
        } else {
          for (const w of WEAPON_LIST) {
            const spec = this.getActiveWeaponSpec(w);
            const grant = Math.max(spec.magSize, Math.round(spec.maxReserve * 0.3));
            this.weaponStates[w] = addAmmoPickup(this.weaponStates[w], spec, grant);
          }
        }
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
      } else if (p.age > 24) {
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }

  private spawnSingleParticle(
    origin: THREE.Vector3,
    vel: THREE.Vector3,
    colorHex: number,
    size: number,
    maxAge: number,
  ): void {
    const idx = this.particleCursor;
    const slot = this.particles[idx];
    this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
    slot.active = true;
    slot.pos.copy(origin);
    slot.vel.copy(vel);
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.size = size;
    slot.color.setHex(colorHex);
    slot.gravity = 13;
    this.particleMesh.setColorAt(idx, slot.color);
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private spawnParticleBurst(
    origin: THREE.Vector3,
    count: number,
    colorHex: number,
    speed: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const idx = this.particleCursor;
      const slot = this.particles[idx];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      slot.active = true;
      slot.pos.copy(origin);
      slot.vel.set(
        (Math.random() - 0.5) * 2 * speed,
        Math.random() * speed * 0.9 + 1.2,
        (Math.random() - 0.5) * 2 * speed,
      );
      slot.age = 0;
      slot.maxAge = 0.25 + Math.random() * 0.35;
      slot.size = 0.65 + Math.random() * 1.1;
      slot.color.setHex(colorHex);
      slot.gravity = 12;
      this.particleMesh.setColorAt(idx, slot.color);
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateParticles(dt: number): void {
    let anyUpdated = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyUpdated = true;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < 0.05) {
        p.pos.y = 0.05;
        p.vel.y *= -0.3;
      }
      const s = p.size * (1 - p.age / p.maxAge);
      _scale.set(s, s, s);
      _quat.identity();
      _mat4.compose(p.pos, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
    }
    if (anyUpdated) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3): void {
    const slot = this.tracers[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % TRACER_POOL_SIZE;
    const dist = start.distanceTo(end);
    if (dist < 0.2) return;
    slot.mesh.position.lerpVectors(start, end, 0.5);
    slot.mesh.scale.set(1, 1, dist);
    slot.mesh.lookAt(end);
    slot.mesh.visible = true;
    slot.timer = 0.055;
  }

  private updateTracers(dt: number): void {
    for (let i = 0; i < TRACER_POOL_SIZE; i++) {
      const t = this.tracers[i];
      if (t.timer > 0) {
        t.timer -= dt;
        if (t.timer <= 0) {
          t.mesh.visible = false;
        }
      }
    }
  }

  private finishGame(outcome: 'victory' | 'defeat'): void {
    this.phase = 'gameover';
    this.outcome = outcome;
    this.isNvgActive = false;
    this.renderer.toneMappingExposure = 1.16;
    this.weaponMount.visible = false;
    this.clearHeldInputs();
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    soundEngine.playSting(outcome === 'victory');
    document.body.dataset.state = 'gameover';
    this.emitHud();
  }

  private emitHud(): void {
    const spec = this.getActiveWeaponSpec(this.activeWeapon);
    const reloadProgress = this.reloading
      ? Math.max(0, Math.min(1, 1 - this.reloadTimer / spec.reloadDuration))
      : 0;

    const activeEnemies = this.enemies.filter((e) => e.state !== 'dying');
    const radarEnemies = activeEnemies.map((e) => ({
      x: e.x,
      z: e.z,
      archetype: e.archetype,
    }));

    const uavActive = this.uavActiveTimer > 0;
    const minimalHud = DIFFICULTY_SPECS[this.selectedDifficulty].minimalHud;
    const projectedEnemies: ProjectedEnemyMarker[] = [];
    if (this.phase === 'playing') {
      this.camera.updateMatrixWorld(true);
      for (const e of activeEnemies) {
        const showAlways = e.archetype === 'boss' || uavActive || e.stunTimer > 0;
        if (!showAlways && (minimalHud || e.hp >= e.maxHp)) continue;
        _v1.set(e.x, e.archetype === 'boss' ? 2.65 : 2.25, e.z).project(this.camera);
        if (_v1.z < -1 || _v1.z > 1) continue;
        const xPct = (_v1.x * 0.5 + 0.5) * 100;
        const yPct = (-_v1.y * 0.5 + 0.5) * 100;
        if (xPct < 5 || xPct > 95 || yPct < 6 || yPct > 90) continue;
        projectedEnemies.push({
          id: e.id,
          xPct,
          yPct,
          hpPct: Math.max(0, Math.min(100, (e.hp / e.maxHp) * 100)),
          archetype: e.archetype,
          stunned: e.stunTimer > 0,
        });
        if (projectedEnemies.length >= 6) break;
      }
    }

    const slideMaxCd = this.selectedPerk === 'lightweight' ? 0.9 : 1.25;
    const slideCooldownPct =
      this.slideCooldown <= 0 ? 1 : Math.max(0, 1 - this.slideCooldown / slideMaxCd);

    const remainingTotal = this.waveToSpawn + activeEnemies.length;
    const combatCleared = remainingTotal === 0;
    const bossEnemy = activeEnemies.find((e) => e.archetype === 'boss');

    let objectiveStage: HudSnapshot['objectiveStage'] = 'combat';
    let objectiveProgressPct = 0;
    let activeObjectiveText = '';
    let objectiveWaypoint: HudSnapshot['objectiveWaypoint'] = null;

    if (this.objectiveKind === 'uplink') {
      if (this.objectiveCompleted) {
        objectiveStage = 'done';
        objectiveProgressPct = 100;
        activeObjectiveText = `Rabitə bərpa olundu · Qalan düşmən: ${remainingTotal}`;
      } else {
        objectiveStage = combatCleared ? 'interact' : 'combat';
        objectiveProgressPct = Math.round(this.objectiveHoldProgress);
        activeObjectiveText = combatCleared
          ? `Yaşıl Rabitə Terminalına yaxınlaşın (${objectiveProgressPct}%)`
          : `Keşikçiləri məhv edin (${remainingTotal}) · Rabitə Terminalını qoruyun`;
      }
    } else if (this.objectiveKind === 'jammer') {
      if (this.objectiveCompleted) {
        objectiveStage = 'done';
        objectiveProgressPct = 100;
        activeObjectiveText = `Qarışdırıcı dağıdıldı · Qalan düşmən: ${remainingTotal}`;
      } else {
        objectiveStage = combatCleared ? 'interact' : 'combat';
        objectiveProgressPct = Math.round(
          ((this.objectiveMaxHp - this.objectiveHp) / Math.max(1, this.objectiveMaxHp)) * 100,
        );
        activeObjectiveText = `${this.objectiveLabel}-nı atəşlə sıradan çıxarın (${this.objectiveHp} HP)`;
      }
    } else if (this.objectiveKind === 'hold') {
      if (this.objectiveCompleted) {
        objectiveStage = 'done';
        objectiveProgressPct = 100;
        activeObjectiveText = `Helipad siqnalı aktivdir · Qalan düşmən: ${remainingTotal}`;
      } else {
        objectiveStage = combatCleared ? 'interact' : 'combat';
        objectiveProgressPct = Math.round(this.objectiveHoldProgress);
        activeObjectiveText = combatCleared
          ? `Helipad mərkəzində siqnalı tamamlayın (${objectiveProgressPct}%)`
          : `Helipad mərkəzini saxlayın (${objectiveProgressPct}%) · Düşmən: ${remainingTotal}`;
      }
    } else if (this.objectiveKind === 'boss') {
      if (bossEnemy) {
        objectiveStage = 'boss';
        objectiveProgressPct = Math.max(
          0,
          Math.min(100, Math.round((bossEnemy.hp / bossEnemy.maxHp) * 100)),
        );
        activeObjectiveText = `Komandir Xəncər · Zireh/Can ${Math.round(bossEnemy.hp)}/${bossEnemy.maxHp}`;
      } else if (this.objectiveCompleted) {
        objectiveStage = 'done';
        objectiveProgressPct = 100;
        activeObjectiveText = `Komandir Xəncər zərərsizləşdirildi · Qalan mühafizə: ${remainingTotal}`;
      } else {
        objectiveStage = 'combat';
        objectiveProgressPct = 0;
        activeObjectiveText = `Şimal xəttini yarın — Komandir Xəncər yaxınlaşır (${remainingTotal})`;
      }
    }

    if (
      this.phase === 'playing' &&
      this.objectiveKind &&
      !this.objectiveCompleted &&
      (this.objectiveProp || bossEnemy)
    ) {
      const tx = bossEnemy ? bossEnemy.x : this.objectiveX;
      const tz = bossEnemy ? bossEnemy.z : this.objectiveZ;
      _v1.set(tx, bossEnemy ? 2.45 : 1.9, tz);
      _v2.copy(_v1).applyMatrix4(this.camera.matrixWorldInverse);
      _v3.copy(_v1).project(this.camera);
      let nx = _v3.x;
      let ny = _v3.y;
      const behind = _v2.z > -0.1;
      if (behind) {
        nx = -nx;
        ny = -0.88;
      }
      const rawX = (nx * 0.5 + 0.5) * 100;
      const rawY = (-ny * 0.5 + 0.5) * 100;
      const xPct = Math.max(8, Math.min(92, rawX));
      const yPct = Math.max(16, Math.min(82, rawY));
      const clamped = behind || rawX < 8 || rawX > 92 || rawY < 16 || rawY > 82;
      objectiveWaypoint = {
        label: this.objectiveLabel,
        distanceMeters: Math.max(1, Math.round(Math.hypot(tx - this.playerX, tz - this.playerZ))),
        xPct,
        yPct,
        clamped,
        kind: this.objectiveKind,
      };
    }

    this.onHudUpdate({
      phase: this.phase,
      outcome: this.outcome,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      armor: Math.round(this.armor),
      maxArmor: this.maxArmor,
      wave: this.wave,
      maxWaves: MAX_STORY_WAVES,
      enemiesRemaining: remainingTotal,
      waveBanner: this.waveBanner,
      comboBanner: this.comboBanner,
      score: Math.round(this.score),
      bestScore: Math.round(this.bestScore),
      kills: this.kills,
      headshots: this.headshots,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      grenades: this.grenades,
      flashbangs: this.flashbangs,
      killstreakProgress: this.killstreakProgress,
      killstreakThreshold: KILLSTREAK_THRESHOLD,
      uavThreshold: UAV_THRESHOLD,
      uavReady: this.uavReady,
      uavActiveTimer: Number(this.uavActiveTimer.toFixed(1)),
      killstreakReady: this.killstreakProgress >= KILLSTREAK_THRESHOLD,
      activeWeapon: this.activeWeapon,
      loadoutWeapons: [...this.loadoutWeapons] as [WeaponId, WeaponId],
      weapons: {
        m4a1: { ...this.weaponStates.m4a1 },
        mp5: { ...this.weaponStates.mp5 },
        scarh: { ...this.weaponStates.scarh },
        spas12: { ...this.weaponStates.spas12 },
        msr: { ...this.weaponStates.msr },
      },
      reloading: this.reloading,
      reloadProgress,
      isAds: this.adsDesired,
      isSprinting: this.isSprinting,
      isSliding: this.slideTimer > 0,
      isNvgActive: this.isNvgActive,
      slideCooldownPct,
      crosshairSpread: Math.round(
        12 +
          (1 - this.adsBlend) * 14 +
          this.sprintBlend * 7 +
          this.recoilPitch * 240,
      ),
      hitmarkerKind: this.hitmarkerKind,
      damageFlash: this.damageFlash,
      damageDirectionAngle: this.damageDirectionAngle,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.yaw,
      radarEnemies,
      projectedEnemies,
      killFeed: [...this.killFeed],
      autoFire: this.autoFire,
      elapsedTime: this.elapsedTime,
      pointerLocked: this.pointerLocked,
      careerStats: {
        ...this.careerStats,
        completedChallengeIds: [...this.careerStats.completedChallengeIds],
      },
      rankInfo: computeRankFromXp(this.careerStats.xp),
      equippedCamos: { ...this.equippedCamos },
      equippedAttachments: {
        m4a1: [...this.equippedAttachments.m4a1],
        mp5: [...this.equippedAttachments.mp5],
        scarh: [...this.equippedAttachments.scarh],
        spas12: [...this.equippedAttachments.spas12],
        msr: [...this.equippedAttachments.msr],
      },
      selectedPerk: this.selectedPerk,
      selectedDifficulty: this.selectedDifficulty,
      unlockedChapter: this.unlockedChapter,
      armorPlates: this.armorPlates,
      maxArmorPlates: this.maxArmorPlates,
      compassHeadingDeg: computeCompassHeadingDeg(this.yaw),
      activeObjectiveText,
      objectiveStage,
      objectiveProgressPct,
      objectiveWaypoint,
      radioMessage: this.radioMessage ? { ...this.radioMessage } : null,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    this.clearTitlePatrollers();
    this.clearDynamicEntities();
    this.arena.dispose();
    this.textures.dispose();
    this.envMap.dispose();
    this.grenadeGeo.dispose();
    this.grenadeMat.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
