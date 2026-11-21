import type {
  Aabb2D,
  AttachmentId,
  AttachmentSpec,
  CareerStats,
  ChallengeSpec,
  DifficultyId,
  DifficultySpec,
  EnemyArchetype,
  PerkId,
  PerkSpec,
  RankInfo,
  WaveBriefingSpec,
  WaveConfig,
  WeaponCamoId,
  WeaponCamoSpec,
  WeaponId,
  WeaponSpec,
  WeaponState,
} from './types';

export const ARENA_HALF_SIZE = 38;
export const PLAYER_RADIUS = 0.55;
export const ENEMY_RADIUS = 0.55;
export const MAX_STORY_WAVES = 5;
export const UAV_THRESHOLD = 3;
export const KILLSTREAK_THRESHOLD = 6;

export const WEAPON_LIST: WeaponId[] = ['m4a1', 'mp5', 'scarh', 'spas12', 'msr'];

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  m4a1: {
    id: 'm4a1',
    name: 'M4A1 Taktiki',
    role: 'Orta məsafə · Dəqiq',
    damage: 34,
    pellets: 1,
    headshotMult: 2.0,
    fireRate: 9.2,
    magSize: 30,
    maxReserve: 150,
    reloadDuration: 1.4,
    hipSpread: 0.025,
    adsSpread: 0.0045,
    recoilPitch: 0.016,
    recoilYaw: 0.0055,
    range: 95,
    adsFov: 52,
  },
  mp5: {
    id: 'mp5',
    name: 'MP5 Səssiz',
    role: 'Yaxın döyüş · Sürətli',
    damage: 25,
    pellets: 1,
    headshotMult: 1.85,
    fireRate: 13.5,
    magSize: 36,
    maxReserve: 180,
    reloadDuration: 1.15,
    hipSpread: 0.018,
    adsSpread: 0.0075,
    recoilPitch: 0.011,
    recoilYaw: 0.0045,
    range: 70,
    adsFov: 56,
  },
  scarh: {
    id: 'scarh',
    name: 'SCAR-H Ağır',
    role: 'Uzaq məsafə · Yüksək zərbə',
    damage: 48,
    pellets: 1,
    headshotMult: 2.15,
    fireRate: 6.4,
    magSize: 20,
    maxReserve: 120,
    reloadDuration: 1.6,
    hipSpread: 0.032,
    adsSpread: 0.003,
    recoilPitch: 0.023,
    recoilYaw: 0.006,
    range: 115,
    adsFov: 48,
  },
  spas12: {
    id: 'spas12',
    name: 'SPAS-12 Pompalı',
    role: 'Yaxın partlayış · 6 qırma',
    damage: 20,
    pellets: 6,
    headshotMult: 1.5,
    fireRate: 1.55,
    magSize: 8,
    maxReserve: 48,
    reloadDuration: 1.75,
    hipSpread: 0.065,
    adsSpread: 0.042,
    recoilPitch: 0.038,
    recoilYaw: 0.012,
    range: 34,
    adsFov: 60,
  },
  msr: {
    id: 'msr',
    name: 'MSR Snayper',
    role: 'Snayper · Optik nişangah',
    damage: 115,
    pellets: 1,
    headshotMult: 2.5,
    fireRate: 0.95,
    magSize: 5,
    maxReserve: 35,
    reloadDuration: 1.9,
    hipSpread: 0.055,
    adsSpread: 0.0008,
    recoilPitch: 0.048,
    recoilYaw: 0.008,
    range: 150,
    adsFov: 26,
  },
};

export const ATTACHMENT_LIST: AttachmentId[] = [
  'suppressor',
  'ext_mag',
  'laser',
  'acog',
];

export const ATTACHMENT_SPECS: Record<AttachmentId, AttachmentSpec> = {
  suppressor: {
    id: 'suppressor',
    name: 'Səsboğucu',
    shortName: 'Səsboğucu',
    description: 'Atəş səsini və alovu azaldır, +10% dəqiqlik',
  },
  ext_mag: {
    id: 'ext_mag',
    name: 'Böyüdülmüş Daraq',
    shortName: 'Böyük Daraq',
    description: '+40% daraq tutumu və ehtiyat güllə',
  },
  laser: {
    id: 'laser',
    name: 'Taktiki Lazer',
    shortName: 'Lazer',
    description: '-35% yaxın atəş səpələnməsi və yaşıl lazer şüası',
  },
  acog: {
    id: 'acog',
    name: 'ACOG Optik',
    shortName: 'ACOG',
    description: 'Daha dərin yaxınlaşdırma və uzaq məsafə stabilliyi',
  },
};

export const PERK_LIST: PerkId[] = [
  'fast_reload',
  'heavy_armor',
  'lightweight',
];

export const PERK_SPECS: Record<PerkId, PerkSpec> = {
  fast_reload: {
    id: 'fast_reload',
    name: 'Cəld Doldurma',
    shortName: 'Cəld Əl',
    description: 'Silahı 35% daha sürətli doldurur',
  },
  heavy_armor: {
    id: 'heavy_armor',
    name: 'Ağır Zireh',
    shortName: 'Ağır Zireh',
    description: '75 Maks Zireh və 3 Zireh Lövhəsi ilə başlayır',
  },
  lightweight: {
    id: 'lightweight',
    name: 'Sürətli Manivr',
    shortName: 'Yüngül',
    description: '+16% hərəkət sürəti və sürətli sürüş bərpası',
  },
};

export const DIFFICULTY_LIST: DifficultyId[] = ['recruit', 'regular', 'veteran'];

export const DIFFICULTY_SPECS: Record<DifficultyId, DifficultySpec> = {
  recruit: {
    id: 'recruit',
    name: 'Asan',
    description: 'Daha aşağı düşmən zərəri · 1.0x XP',
    enemyHpScale: 0.85,
    enemyDamageScale: 0.72,
    xpMult: 1.0,
    minimalHud: false,
  },
  regular: {
    id: 'regular',
    name: 'Normal',
    description: 'Balanslı taktiki döyüş · 1.2x XP',
    enemyHpScale: 1.0,
    enemyDamageScale: 1.0,
    xpMult: 1.2,
    minimalHud: false,
  },
  veteran: {
    id: 'veteran',
    name: 'Veteran',
    description: 'Yüksək zərər & minimal HUD · 1.5x XP',
    enemyHpScale: 1.2,
    enemyDamageScale: 1.45,
    xpMult: 1.5,
    minimalHud: true,
  },
};

export const RANK_LEVELS: { level: number; title: string; minXp: number }[] = [
  { level: 1, title: 'Əsgər', minXp: 0 },
  { level: 2, title: 'Onbaşı', minXp: 300 },
  { level: 3, title: 'Çavuş', minXp: 750 },
  { level: 4, title: 'Leytenant', minXp: 1400 },
  { level: 5, title: 'Kapitan', minXp: 2300 },
  { level: 6, title: 'Mayor', minXp: 3500 },
  { level: 7, title: 'Polkovnik', minXp: 5000 },
];

export const CHALLENGE_SPECS: ChallengeSpec[] = [
  {
    id: 'chal_headshots',
    title: '10 Başdan Zərbə',
    metric: 'headshots',
    target: 10,
    xpReward: 300,
  },
  {
    id: 'chal_explosives',
    title: '6 Partlayış Məhvi (Qumbara / Çəllək / Dron)',
    metric: 'explosives',
    target: 6,
    xpReward: 250,
  },
  {
    id: 'chal_kills',
    title: '25 Düşmən Zərərsizləşdir',
    metric: 'kills',
    target: 25,
    xpReward: 400,
  },
];

export interface ArchetypeSpec {
  archetype: EnemyArchetype;
  label: string;
  hp: number;
  speed: number;
  damage: number;
  telegraphTime: number;
  fireCooldown: number;
  preferredRange: number;
  scoreValue: number;
}

export const ENEMY_SPECS: Record<EnemyArchetype, ArchetypeSpec> = {
  rifleman: {
    archetype: 'rifleman',
    label: 'Əsgər',
    hp: 95,
    speed: 3.8,
    damage: 11,
    telegraphTime: 0.42,
    fireCooldown: 1.45,
    preferredRange: 16,
    scoreValue: 100,
  },
  rusher: {
    archetype: 'rusher',
    label: 'Hücumçu',
    hp: 75,
    speed: 5.8,
    damage: 13,
    telegraphTime: 0.3,
    fireCooldown: 1.05,
    preferredRange: 5.5,
    scoreValue: 130,
  },
  heavy: {
    archetype: 'heavy',
    label: 'Ağır Zirehli',
    hp: 210,
    speed: 2.5,
    damage: 20,
    telegraphTime: 0.65,
    fireCooldown: 1.9,
    preferredRange: 20,
    scoreValue: 220,
  },
  sniper: {
    archetype: 'sniper',
    label: 'Snayper',
    hp: 80,
    speed: 2.9,
    damage: 24,
    telegraphTime: 0.78,
    fireCooldown: 2.4,
    preferredRange: 30,
    scoreValue: 180,
  },
  shield: {
    archetype: 'shield',
    label: 'Qalxanlı Əsgər',
    hp: 150,
    speed: 2.35,
    damage: 12,
    telegraphTime: 0.48,
    fireCooldown: 1.65,
    preferredRange: 9,
    scoreValue: 190,
  },
  drone: {
    archetype: 'drone',
    label: 'Kamikadze Dron',
    hp: 55,
    speed: 6.4,
    damage: 20,
    telegraphTime: 0.25,
    fireCooldown: 1.0,
    preferredRange: 2.0,
    scoreValue: 150,
  },
  boss: {
    archetype: 'boss',
    label: 'Komandir Xəncər',
    hp: 620,
    speed: 2.8,
    damage: 26,
    telegraphTime: 0.58,
    fireCooldown: 1.45,
    preferredRange: 18,
    scoreValue: 750,
  },
};

export function createDefaultEquippedAttachments(): Record<WeaponId, AttachmentId[]> {
  return {
    m4a1: [],
    mp5: [],
    scarh: [],
    spas12: [],
    msr: [],
  };
}

export function sanitizeEquippedAttachments(
  raw: Partial<Record<WeaponId, AttachmentId[]>> | null | undefined,
): Record<WeaponId, AttachmentId[]> {
  const out = createDefaultEquippedAttachments();
  for (const w of WEAPON_LIST) {
    const list = raw?.[w];
    if (Array.isArray(list)) {
      const valid = list.filter(
        (id, idx): id is AttachmentId =>
          id in ATTACHMENT_SPECS && list.indexOf(id) === idx,
      );
      out[w] = valid;
    }
  }
  return out;
}

export function getEffectiveWeaponSpec(
  weaponId: WeaponId,
  attachments: readonly AttachmentId[] = [],
  perk?: PerkId,
): WeaponSpec {
  const base = WEAPON_SPECS[weaponId];
  const hasSuppressor = attachments.includes('suppressor');
  const hasExtMag = attachments.includes('ext_mag');
  const hasLaser = attachments.includes('laser');
  const hasAcog = attachments.includes('acog');

  return {
    ...base,
    magSize: hasExtMag ? Math.round(base.magSize * 1.4) : base.magSize,
    maxReserve: hasExtMag ? Math.round(base.maxReserve * 1.4) : base.maxReserve,
    reloadDuration:
      perk === 'fast_reload'
        ? Number((base.reloadDuration * 0.65).toFixed(2))
        : base.reloadDuration,
    hipSpread:
      base.hipSpread *
      (hasLaser ? 0.65 : 1.0) *
      (hasSuppressor ? 0.9 : 1.0),
    adsSpread: base.adsSpread * (hasSuppressor ? 0.9 : 1.0),
    adsFov: hasAcog ? Math.max(18, Math.round(base.adsFov * 0.78)) : base.adsFov,
    range: hasAcog ? Math.round(base.range * 1.15) : base.range,
  };
}

export function createInitialWeaponStates(
  attachments: Partial<Record<WeaponId, AttachmentId[]>> = {},
  perk?: PerkId,
): Record<WeaponId, WeaponState> {
  const out = {} as Record<WeaponId, WeaponState>;
  for (const w of WEAPON_LIST) {
    const spec = getEffectiveWeaponSpec(w, attachments[w] ?? [], perk);
    out[w] = {
      id: w,
      mag: spec.magSize,
      reserve: spec.maxReserve,
    };
  }
  return out;
}

export function getLoadoutPair(primary: WeaponId): [WeaponId, WeaponId] {
  return primary === 'mp5' ? ['mp5', 'm4a1'] : [primary, 'mp5'];
}

export function getWaveConfig(wave: number): WaveConfig {
  const w = Math.max(1, Math.floor(wave));
  const totalEnemies = 5 + w * 3;
  const maxConcurrent = Math.min(9, 3 + Math.floor(w * 0.95));
  const spawnInterval = Math.max(0.75, 2.2 - w * 0.24);

  if (w === 1) {
    return {
      wave: w,
      totalEnemies,
      maxConcurrent,
      spawnInterval,
      mix: {
        rifleman: 0.85,
        rusher: 0.15,
        heavy: 0,
        sniper: 0,
        shield: 0,
        drone: 0,
      },
      speedScale: 0.92,
      damageScale: 0.85,
    };
  }
  if (w === 2) {
    return {
      wave: w,
      totalEnemies,
      maxConcurrent,
      spawnInterval,
      mix: {
        rifleman: 0.48,
        rusher: 0.28,
        heavy: 0.08,
        sniper: 0.08,
        shield: 0,
        drone: 0.08,
      },
      speedScale: 1.0,
      damageScale: 0.95,
    };
  }
  if (w === 3) {
    return {
      wave: w,
      totalEnemies,
      maxConcurrent,
      spawnInterval,
      mix: {
        rifleman: 0.34,
        rusher: 0.24,
        heavy: 0.14,
        sniper: 0.1,
        shield: 0.1,
        drone: 0.08,
      },
      speedScale: 1.06,
      damageScale: 1.05,
    };
  }
  const heavyShare = Math.min(0.22, 0.14 + (w - 3) * 0.03);
  const sniperShare = 0.11;
  const shieldShare = 0.12;
  const droneShare = 0.11;
  const rusherShare = Math.min(0.26, 0.22 + (w - 3) * 0.02);
  const riflemanShare = Math.max(
    0.18,
    1 - heavyShare - sniperShare - shieldShare - droneShare - rusherShare,
  );
  return {
    wave: w,
    totalEnemies,
    maxConcurrent,
    spawnInterval,
    mix: {
      rifleman: riflemanShare,
      rusher: rusherShare,
      heavy: heavyShare,
      sniper: sniperShare,
      shield: shieldShare,
      drone: droneShare,
    },
    speedScale: Math.min(1.3, 1.0 + (w - 2) * 0.06),
    damageScale: Math.min(1.35, 1.0 + (w - 2) * 0.08),
  };
}

export function pickArchetypeForWave(wave: number, roll: number): EnemyArchetype {
  const cfg = getWaveConfig(wave);
  const r = Math.max(0, Math.min(0.9999, roll));
  let acc = cfg.mix.rifleman;
  if (r < acc) return 'rifleman';
  acc += cfg.mix.rusher;
  if (r < acc) return 'rusher';
  acc += cfg.mix.heavy;
  if (r < acc) return 'heavy';
  acc += cfg.mix.sniper;
  if (r < acc) return 'sniper';
  acc += cfg.mix.shield;
  if (r < acc) return 'shield';
  return 'drone';
}

export function computeShotDamage(
  weapon: WeaponSpec,
  distance: number,
  isHeadshot: boolean,
): number {
  const falloffStart = weapon.range * 0.45;
  let falloff = 1.0;
  if (distance > falloffStart) {
    const t = Math.min(1, (distance - falloffStart) / (weapon.range - falloffStart));
    falloff = 1.0 - t * 0.42;
  }
  const headMult = isHeadshot ? weapon.headshotMult : 1.0;
  return Math.max(1, Math.round(weapon.damage * falloff * headMult));
}

export function computeExplosionDamage(
  distance: number,
  maxRadius = 6.5,
  maxDamage = 150,
): number {
  if (distance >= maxRadius) return 0;
  const t = 1 - distance / maxRadius;
  return Math.round(maxDamage * (t * t * 0.65 + t * 0.35));
}

export function applyReload(state: WeaponState, spec: WeaponSpec): WeaponState {
  if (state.mag >= spec.magSize || state.reserve <= 0) {
    return state;
  }
  const needed = spec.magSize - state.mag;
  const loaded = Math.min(needed, state.reserve);
  return {
    ...state,
    mag: state.mag + loaded,
    reserve: state.reserve - loaded,
  };
}

export function addAmmoPickup(
  state: WeaponState,
  spec: WeaponSpec,
  amount: number,
): WeaponState {
  const capped = Math.min(spec.maxReserve, state.reserve + Math.max(0, Math.round(amount)));
  return {
    ...state,
    reserve: capped,
  };
}

export function applyPlayerDamage(
  hp: number,
  armor: number,
  incomingDamage: number,
): { hp: number; armor: number } {
  const dmg = Math.max(0, incomingDamage);
  const absorbedByArmor = Math.min(armor, Math.round(dmg * 0.55));
  const nextArmor = Math.max(0, armor - absorbedByArmor);
  const hpDmg = Math.max(0, dmg - absorbedByArmor);
  const nextHp = Math.max(0, hp - hpDmg);
  return { hp: nextHp, armor: nextArmor };
}

export function getComboLabel(streakCount: number): string | null {
  if (streakCount >= 4) return 'DÖRDQAT MƏHV!';
  if (streakCount === 3) return 'ÜÇLÜ MƏHV!';
  if (streakCount === 2) return 'İKİLİ MƏHV!';
  return null;
}

export function resolveCircleAabbCollision(
  x: number,
  z: number,
  radius: number,
  box: Aabb2D,
): { x: number; z: number; collided: boolean } {
  const closestX = Math.max(box.minX, Math.min(x, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));

  const dx = x - closestX;
  const dz = z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return { x, z, collided: false };
  }

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const overlap = radius - dist;
    return {
      x: x + (dx / dist) * overlap,
      z: z + (dz / dist) * overlap,
      collided: true,
    };
  }

  const leftPen = x - box.minX;
  const rightPen = box.maxX - x;
  const topPen = z - box.minZ;
  const bottomPen = box.maxZ - z;
  const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);

  if (minPen === leftPen) return { x: box.minX - radius, z, collided: true };
  if (minPen === rightPen) return { x: box.maxX + radius, z, collided: true };
  if (minPen === topPen) return { x, z: box.minZ - radius, collided: true };
  return { x, z: box.maxZ + radius, collided: true };
}

export function resolveAllCollisions(
  x: number,
  z: number,
  radius: number,
  colliders: readonly Aabb2D[],
  arenaHalfSize = ARENA_HALF_SIZE,
): { x: number; z: number } {
  let nx = x;
  let nz = z;

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const res = resolveCircleAabbCollision(nx, nz, radius, colliders[i]);
      nx = res.x;
      nz = res.z;
    }
    const limit = arenaHalfSize - radius;
    nx = Math.max(-limit, Math.min(limit, nx));
    nz = Math.max(-limit, Math.min(limit, nz));
  }

  return { x: nx, z: nz };
}

export function computeAccuracyPct(shotsFired: number, shotsHit: number): number {
  if (shotsFired <= 0) return 0;
  return Math.min(100, Math.round((shotsHit / shotsFired) * 100));
}

export type GraphicsQuality = '720p' | 'ultra';

export function computeTargetPixelRatio(
  viewportWidth: number,
  viewportHeight: number,
  devicePixelRatio: number,
  isSoftwareGl: boolean,
  quality: GraphicsQuality = '720p',
): number {
  if (isSoftwareGl) return 1;
  const dpr = Math.max(1, devicePixelRatio || 1);
  if (quality === 'ultra') {
    return Math.min(dpr, 2);
  }
  const shortSide = Math.max(1, Math.min(viewportWidth, viewportHeight));
  const targetRatioFor720p = 720 / shortSide;
  return Math.max(1, Math.min(dpr, targetRatioFor720p, 2));
}

export const WEAPON_CAMO_LIST: WeaponCamoId[] = [
  'standard',
  'desert',
  'cobalt',
  'crimson',
  'gold',
];

export const WEAPON_CAMOS: Record<WeaponCamoId, WeaponCamoSpec> = {
  standard: {
    id: 'standard',
    name: 'Standart Taktiki',
    shortName: 'Standart',
    swatchHex: '#32373f',
    accentHex: '#525864',
    receiverHex: 0x2b3038,
    polymerHex: 0x3b3830,
    metalness: 0.78,
    roughness: 0.32,
    unlockType: 'default',
    unlockThreshold: 0,
    unlockLabel: 'Açıqdır',
  },
  desert: {
    id: 'desert',
    name: 'Səhra Qumu',
    shortName: 'Səhra',
    swatchHex: '#c2a371',
    accentHex: '#7d6340',
    receiverHex: 0xd4b98c,
    polymerHex: 0x7c6544,
    metalness: 0.38,
    roughness: 0.48,
    unlockType: 'kills',
    unlockThreshold: 5,
    unlockLabel: '5 Məhv',
  },
  cobalt: {
    id: 'cobalt',
    name: 'Kobalt Taktiki',
    shortName: 'Kobalt',
    swatchHex: '#2563eb',
    accentHex: '#0f172a',
    receiverHex: 0x3b82f6,
    polymerHex: 0x1e293b,
    metalness: 0.68,
    roughness: 0.28,
    unlockType: 'headshots',
    unlockThreshold: 3,
    unlockLabel: '3 Başdan Zərbə',
  },
  crimson: {
    id: 'crimson',
    name: 'Qan Qırmızısı',
    shortName: 'Qırmızı',
    swatchHex: '#dc2626',
    accentHex: '#260d0d',
    receiverHex: 0xef4444,
    polymerHex: 0x271315,
    metalness: 0.64,
    roughness: 0.3,
    unlockType: 'score',
    unlockThreshold: 1500,
    unlockLabel: '1500 Xal',
  },
  gold: {
    id: 'gold',
    name: 'Qızılı Elit',
    shortName: 'Qızılı',
    swatchHex: '#eab308',
    accentHex: '#78350f',
    receiverHex: 0xfacc15,
    polymerHex: 0x272014,
    metalness: 0.92,
    roughness: 0.2,
    unlockType: 'kills',
    unlockThreshold: 20,
    unlockLabel: '20 Məhv',
  },
};

export function createDefaultCareerStats(bestScore = 0): CareerStats {
  return {
    totalKills: 0,
    totalHeadshots: 0,
    bestScore,
    totalExplosiveKills: 0,
    xp: 0,
    completedChallengeIds: [],
  };
}

export function createDefaultEquippedCamos(): Record<WeaponId, WeaponCamoId> {
  return {
    m4a1: 'standard',
    mp5: 'standard',
    scarh: 'standard',
    spas12: 'standard',
    msr: 'standard',
  };
}

export function getCamoProgress(
  camoId: WeaponCamoId,
  stats: CareerStats,
): { unlocked: boolean; current: number; target: number } {
  const spec = WEAPON_CAMOS[camoId];
  if (spec.unlockType === 'default') {
    return { unlocked: true, current: 1, target: 1 };
  }
  const current =
    spec.unlockType === 'kills'
      ? Math.max(0, stats.totalKills)
      : spec.unlockType === 'headshots'
        ? Math.max(0, stats.totalHeadshots)
        : Math.max(0, stats.bestScore);
  return {
    unlocked: current >= spec.unlockThreshold,
    current: Math.min(current, spec.unlockThreshold),
    target: spec.unlockThreshold,
  };
}

export function isCamoUnlocked(camoId: WeaponCamoId, stats: CareerStats): boolean {
  return getCamoProgress(camoId, stats).unlocked;
}

export function getUnlockedCamoIds(stats: CareerStats): WeaponCamoId[] {
  return WEAPON_CAMO_LIST.filter((id) => isCamoUnlocked(id, stats));
}

export function getNewlyUnlockedCamos(
  prevStats: CareerStats,
  nextStats: CareerStats,
): WeaponCamoId[] {
  return WEAPON_CAMO_LIST.filter(
    (id) => !isCamoUnlocked(id, prevStats) && isCamoUnlocked(id, nextStats),
  );
}

export function sanitizeEquippedCamos(
  equipped: Partial<Record<WeaponId, WeaponCamoId>> | null | undefined,
  stats: CareerStats,
): Record<WeaponId, WeaponCamoId> {
  const defaults = createDefaultEquippedCamos();
  for (const w of WEAPON_LIST) {
    const candidate = equipped?.[w];
    if (candidate && candidate in WEAPON_CAMOS && isCamoUnlocked(candidate, stats)) {
      defaults[w] = candidate;
    }
  }
  return defaults;
}

export function computeRankFromXp(xp: number): RankInfo {
  const safeXp = Math.max(0, Math.floor(xp));
  let current = RANK_LEVELS[0];
  let next = RANK_LEVELS[1];

  for (let i = 0; i < RANK_LEVELS.length; i++) {
    if (safeXp >= RANK_LEVELS[i].minXp) {
      current = RANK_LEVELS[i];
      next = RANK_LEVELS[i + 1] ?? RANK_LEVELS[i];
    }
  }

  if (next.level === current.level) {
    return {
      level: current.level,
      title: current.title,
      xp: safeXp,
      currentFloorXp: current.minXp,
      nextLevelXp: current.minXp,
      progressPct: 100,
    };
  }

  const span = Math.max(1, next.minXp - current.minXp);
  const progressPct = Math.max(
    0,
    Math.min(100, Math.round(((safeXp - current.minXp) / span) * 100)),
  );
  return {
    level: current.level,
    title: current.title,
    xp: safeXp,
    currentFloorXp: current.minXp,
    nextLevelXp: next.minXp,
    progressPct,
  };
}

export function getChallengeProgress(
  challenge: ChallengeSpec,
  stats: CareerStats,
): { completed: boolean; current: number; target: number } {
  const raw =
    challenge.metric === 'headshots'
      ? stats.totalHeadshots
      : challenge.metric === 'explosives'
        ? stats.totalExplosiveKills
        : stats.totalKills;
  const current = Math.max(0, Math.min(challenge.target, raw));
  const completed =
    stats.completedChallengeIds.includes(challenge.id) || raw >= challenge.target;
  return {
    completed,
    current,
    target: challenge.target,
  };
}

export function applyArmorPlate(
  armor: number,
  maxArmor: number,
  plates: number,
  plateAmount = 35,
): { armor: number; plates: number; applied: boolean } {
  if (plates <= 0 || armor >= maxArmor) {
    return { armor, plates, applied: false };
  }
  return {
    armor: Math.min(maxArmor, armor + plateAmount),
    plates: plates - 1,
    applied: true,
  };
}

export function computeCompassHeadingDeg(yawRadians: number): number {
  const deg = Math.round(((-yawRadians * 180) / Math.PI) % 360);
  return (deg + 360) % 360;
}

export function clampChapterSelection(
  requestedChapter: number,
  unlockedChapter: number,
): number {
  const maxUnlocked = Math.max(1, Math.min(MAX_STORY_WAVES, Math.floor(unlockedChapter)));
  return Math.max(1, Math.min(maxUnlocked, Math.floor(requestedChapter)));
}

export function getWaveBriefing(wave: number): WaveBriefingSpec {
  const cfg = getWaveConfig(wave);
  const expectedEnemyTypes: EnemyArchetype[] = [];
  if (cfg.mix.rifleman > 0) expectedEnemyTypes.push('rifleman');
  if (cfg.mix.rusher > 0) expectedEnemyTypes.push('rusher');
  if (cfg.mix.heavy > 0) expectedEnemyTypes.push('heavy');
  if (cfg.mix.sniper > 0) expectedEnemyTypes.push('sniper');
  if (cfg.mix.shield > 0) expectedEnemyTypes.push('shield');
  if (cfg.mix.drone > 0) expectedEnemyTypes.push('drone');

  if (cfg.wave === 1) {
    return {
      wave: cfg.wave,
      codeName: 'İLKİN TƏMAS',
      title: 'Fəsil 01 · Qulaq Kəsmə',
      locationTime: '05:40 · QALA-04 SƏRHƏD RADAR POSTU',
      context:
        '"Qara Qartal" diversiya qrupu sərhəd bazasına sızıb və peyk rabitəsini kəsib. Giriş xəttini təmizləyib mərkəzi rabitə terminalını bərpa edin.',
      storyDialogue:
        'Kapitan Şahin: "Qartal-1, bazaya giriş təmizlənməlidir — rabitə terminalını geri almasaq, hava dəstəyi kor qalacaq."',
      primaryObjective: `${cfg.totalEnemies} keşikçini məhv edin və Rabitə Terminalını bərpa edin`,
      tacticalObjective:
        'Taxta təchizat qutularını vuraraq sursat çıxarın · 3 məhvlə UAV [U] açın',
      objectiveKind: 'uplink',
      objectiveLabel: 'RABİTƏ TERMİNALI',
      threatLevel: 'Aşağı',
      enemyCount: cfg.totalEnemies,
      expectedEnemyTypes,
    };
  }

  if (cfg.wave === 2) {
    return {
      wave: cfg.wave,
      codeName: 'KÖLGƏ CİNAHI',
      title: 'Fəsil 02 · Səssiz Sızma',
      locationTime: '06:15 · KONTEYNER ANBARI SEKTORU',
      context:
        'Düşmən snayperləri, kamikadze dronları və hücumçuları anbar arasına siqnal qarışdırıcısı yerləşdirib. Piyadaları dəf edin və Alpha qarışdırıcısını atəşlə sıradan çıxarın.',
      storyDialogue:
        'Overwatch: "Uzaqda snayper lazerləri və havada dronlar görünür! Alpha qarışdırıcısını dağıdın."',
      primaryObjective: `Alpha Qarışdırıcısını məhv edin və ${cfg.totalEnemies} düşməni zərərsizləşdirin`,
      tacticalObjective:
        'Snayper lazerindən qorunun · Qırmızı Qarışdırıcı qutusunu atəşlə partladın',
      objectiveKind: 'jammer',
      objectiveLabel: 'QARIŞDIRICI ALPHA',
      threatLevel: 'Orta',
      enemyCount: cfg.totalEnemies,
      expectedEnemyTypes,
    };
  }

  if (cfg.wave === 3) {
    return {
      wave: cfg.wave,
      codeName: 'DƏMİR YAĞIŞI',
      title: 'Fəsil 03 · Zirehli Təzyiq',
      locationTime: '17:50 · MƏRKƏZİ QƏRARGAH XƏTTİ',
      context:
        'Axşamçağı toz fırtınası qalxır. Düşmən Qalxanlı əsgərlər, ağır zirehlilər və Beta qarışdırıcısı ilə irəliləyir. Flashbang [X] və Dron zərbəsindən [E] yararlanın.',
      storyDialogue:
        'Kapitan Şahin: "Qalxanlı əsgərlər gəlir! Flashbang [X] atıb onları iflic edin və yanlardan vurun!"',
      primaryObjective: `Beta Qarışdırıcısını dağıdın və ${cfg.totalEnemies} düşməni məhv edin`,
      tacticalObjective:
        'Qalxanlılara Flashbang [X] atın · 3 məhvdə UAV [U], 6 məhvdə AC-130 Dron [E]',
      objectiveKind: 'jammer',
      objectiveLabel: 'QARIŞDIRICI BETA',
      threatLevel: 'Yüksək',
      enemyCount: cfg.totalEnemies,
      expectedEnemyTypes,
    };
  }

  if (cfg.wave === 4) {
    return {
      wave: cfg.wave,
      codeName: 'MÜHASİRƏ XƏTTİ',
      title: 'Fəsil 04 · Son Xəbərdarlıq',
      locationTime: '18:45 · HELİPAD TƏXLİYƏ MEYDANI',
      context:
        'Sindikat əsas qüvvələri hər iki cinahdan hücuma keçib. Overwatch məlumat paketini yükləyənə qədər Helipad koordinatını qoruyun.',
      storyDialogue:
        'Overwatch: "Məlumat köçürülməsi üçün mərkəzi Helipad siqnalını aktivləşdirməlisiniz. Dron və snayperlərə diqqət!"',
      primaryObjective: `${cfg.totalEnemies} hücumçunu dəf edin və Helipad köçürmə nöqtəsini saxlayın`,
      tacticalObjective:
        'Zireh lövhələrini [V] qoruyun · Qumbara [G] və Flashbang [X] ilə qrupları parçalayın',
      objectiveKind: 'hold',
      objectiveLabel: 'HELİPAD SİQNALI',
      threatLevel: 'Yüksək',
      enemyCount: cfg.totalEnemies,
      expectedEnemyTypes,
    };
  }

  if (cfg.wave === 5) {
    return {
      wave: cfg.wave,
      codeName: 'XƏNCƏRİN SONU',
      title: 'Fəsil 05 · Gecə Əməliyyatı',
      locationTime: '22:10 · QALA-04 GECƏ HÜCUMU',
      context:
        'Gecə qaranlığında projektorlar yanır. "Qara Qartal" lideri Komandir "Xəncər" şəxsi mühafizəçiləri ilə meydana girir. Gecə Görüş Eynəyi [N] ilə onu məhv edin.',
      storyDialogue:
        'Komandir Xəncər: "Qala-04 artıq bizimdir, əsgər." — Kapitan Şahin: "Qartal-1, [N] ilə Gecə Görüşünü aç və Xəncəri zərərsizləşdir!"',
      primaryObjective: `Komandir "Xəncər"i və ${cfg.totalEnemies} mühafizəçini məhv edin`,
      tacticalObjective:
        'Gecə Görüşü [N] açın · Komandir Xəncərin başına nişan alıb AC-130 Dron [E] çağırın',
      objectiveKind: 'boss',
      objectiveLabel: 'HƏDƏF: XƏNCƏR',
      threatLevel: 'Kritik',
      enemyCount: cfg.totalEnemies,
      expectedEnemyTypes: [...expectedEnemyTypes, 'boss'],
    };
  }

  return {
    wave: cfg.wave,
    codeName: 'XÜSUSİ ƏMƏLİYYAT',
    title: `Sonsuz Dalğa ${cfg.wave} · Dərin Müdafiə`,
    locationTime: `GECE ${cfg.wave} · QALA-04 SEKTORU`,
    context:
      'Əsas hekayə missiyası tamamlanıb, lakin düşmənin əlavə xüsusi təyinatlıları yüksək sürətlə sektoru yenidən ələ keçirməyə çalışır.',
    storyDialogue:
      'Overwatch: "Bütün bölmələrə — sektoru rekord xal üçün maksimum müddət əldə saxlayın!"',
    primaryObjective: `Artan gücdə ${cfg.totalEnemies} düşmənə qarşı sağ qalın`,
    tacticalObjective: 'UAV [U], AC-130 Dron [E] və zireh lövhələri [V] ilə sağ qalın',
    objectiveKind: 'hold',
    objectiveLabel: 'MÖVQE MÜDAFİƏSİ',
    threatLevel: 'Kritik',
    enemyCount: cfg.totalEnemies,
    expectedEnemyTypes,
  };
}
