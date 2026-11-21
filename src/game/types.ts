export type GamePhase = 'title' | 'briefing' | 'playing' | 'paused' | 'gameover';

export type WeaponId = 'm4a1' | 'mp5' | 'scarh' | 'spas12' | 'msr';

export type WeaponCamoId = 'standard' | 'desert' | 'cobalt' | 'crimson' | 'gold';

export type AttachmentId = 'suppressor' | 'ext_mag' | 'laser' | 'acog';

export type PerkId = 'fast_reload' | 'heavy_armor' | 'lightweight';

export type DifficultyId = 'recruit' | 'regular' | 'veteran';

export type EnemyArchetype =
  | 'rifleman'
  | 'rusher'
  | 'heavy'
  | 'sniper'
  | 'shield'
  | 'drone'
  | 'boss';

export type MissionObjectiveKind = 'uplink' | 'jammer' | 'hold' | 'boss';

export interface WeaponCamoSpec {
  id: WeaponCamoId;
  name: string;
  shortName: string;
  swatchHex: string;
  accentHex: string;
  receiverHex: number;
  polymerHex: number;
  metalness: number;
  roughness: number;
  unlockType: 'default' | 'kills' | 'headshots' | 'score';
  unlockThreshold: number;
  unlockLabel: string;
}

export interface AttachmentSpec {
  id: AttachmentId;
  name: string;
  shortName: string;
  description: string;
}

export interface PerkSpec {
  id: PerkId;
  name: string;
  shortName: string;
  description: string;
}

export interface DifficultySpec {
  id: DifficultyId;
  name: string;
  description: string;
  enemyHpScale: number;
  enemyDamageScale: number;
  xpMult: number;
  minimalHud: boolean;
}

export interface CareerStats {
  totalKills: number;
  totalHeadshots: number;
  bestScore: number;
  totalExplosiveKills: number;
  xp: number;
  completedChallengeIds: string[];
}

export interface RankInfo {
  level: number;
  title: string;
  xp: number;
  currentFloorXp: number;
  nextLevelXp: number;
  progressPct: number;
}

export interface ChallengeSpec {
  id: string;
  title: string;
  metric: 'kills' | 'headshots' | 'explosives';
  target: number;
  xpReward: number;
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  role: string;
  damage: number;
  pellets?: number;
  headshotMult: number;
  fireRate: number; // rounds per second
  magSize: number;
  maxReserve: number;
  reloadDuration: number; // seconds
  hipSpread: number; // radians
  adsSpread: number; // radians
  recoilPitch: number; // radians per shot
  recoilYaw: number;
  range: number;
  adsFov: number;
}

export interface WeaponState {
  id: WeaponId;
  mag: number;
  reserve: number;
}

export interface Aabb2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  label?: string;
}

export interface RadarBlip {
  x: number;
  z: number;
  archetype: EnemyArchetype;
}

export interface ProjectedEnemyMarker {
  id: number;
  xPct: number;
  yPct: number;
  hpPct: number;
  archetype: EnemyArchetype;
  stunned?: boolean;
}

export interface KillFeedItem {
  id: number;
  text: string;
  isHeadshot: boolean;
  timestamp: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  outcome: 'victory' | 'defeat' | null;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  wave: number;
  maxWaves: number;
  enemiesRemaining: number;
  waveBanner: string | null;
  comboBanner: string | null;
  score: number;
  bestScore: number;
  kills: number;
  headshots: number;
  shotsFired: number;
  shotsHit: number;
  grenades: number;
  flashbangs: number;
  killstreakProgress: number; // 0..6
  killstreakThreshold: number; // 6 for Heavy Drone Strike
  uavThreshold: number; // 3 for UAV Sweep
  uavReady: boolean;
  uavActiveTimer: number;
  killstreakReady: boolean;
  activeWeapon: WeaponId;
  loadoutWeapons: [WeaponId, WeaponId];
  weapons: Record<WeaponId, WeaponState>;
  reloading: boolean;
  reloadProgress: number; // 0..1
  isAds: boolean;
  isSprinting: boolean;
  isSliding: boolean;
  isNvgActive: boolean;
  slideCooldownPct: number; // 0..1 (1 = ready)
  crosshairSpread: number; // pixels
  hitmarkerKind: 'none' | 'hit' | 'kill';
  damageFlash: number; // 0..1
  damageDirectionAngle: number | null; // radians relative to player forward
  playerX: number;
  playerZ: number;
  playerYaw: number;
  radarEnemies: RadarBlip[];
  projectedEnemies: ProjectedEnemyMarker[];
  killFeed: KillFeedItem[];
  autoFire: boolean;
  elapsedTime: number;
  pointerLocked: boolean;
  careerStats: CareerStats;
  rankInfo: RankInfo;
  equippedCamos: Record<WeaponId, WeaponCamoId>;
  equippedAttachments: Record<WeaponId, AttachmentId[]>;
  selectedPerk: PerkId;
  selectedDifficulty: DifficultyId;
  unlockedChapter: number;
  armorPlates: number;
  maxArmorPlates: number;
  compassHeadingDeg: number;
  activeObjectiveText: string;
  objectiveStage: 'combat' | 'interact' | 'boss' | 'done';
  objectiveProgressPct: number;
  objectiveWaypoint: {
    label: string;
    distanceMeters: number;
    xPct: number;
    yPct: number;
    clamped: boolean;
    kind: MissionObjectiveKind;
  } | null;
  radioMessage: {
    speaker: string;
    callsign: string;
    text: string;
    tone: 'ally' | 'command' | 'enemy';
  } | null;
}

export interface WaveConfig {
  wave: number;
  totalEnemies: number;
  maxConcurrent: number;
  spawnInterval: number;
  mix: {
    rifleman: number;
    rusher: number;
    heavy: number;
    sniper: number;
    shield: number;
    drone: number;
  };
  speedScale: number;
  damageScale: number;
}

export interface WaveBriefingSpec {
  wave: number;
  codeName: string;
  title: string;
  locationTime: string;
  context: string;
  storyDialogue: string;
  primaryObjective: string;
  tacticalObjective: string;
  objectiveKind: MissionObjectiveKind;
  objectiveLabel: string;
  threatLevel: 'Aşağı' | 'Orta' | 'Yüksək' | 'Kritik';
  enemyCount: number;
  expectedEnemyTypes: EnemyArchetype[];
}

