import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHALLENGE_SPECS,
  DIFFICULTY_SPECS,
  WEAPON_SPECS,
  applyArmorPlate,
  applyPlayerDamage,
  applyReload,
  clampChapterSelection,
  computeAccuracyPct,
  computeCompassHeadingDeg,
  computeExplosionDamage,
  computeRankFromXp,
  computeShotDamage,
  computeTargetPixelRatio,
  createDefaultCareerStats,
  getCamoProgress,
  getChallengeProgress,
  getComboLabel,
  getEffectiveWeaponSpec,
  getLoadoutPair,
  getNewlyUnlockedCamos,
  getUnlockedCamoIds,
  getWaveBriefing,
  getWaveConfig,
  isCamoUnlocked,
  pickArchetypeForWave,
  resolveAllCollisions,
  resolveCircleAabbCollision,
  sanitizeEquippedAttachments,
  sanitizeEquippedCamos,
} from './rules';
import type { Aabb2D, CareerStats } from './types';

test('computeShotDamage applies headshot multiplier and distance falloff', () => {
  const m4 = WEAPON_SPECS.m4a1;
  const scar = WEAPON_SPECS.scarh;
  const msr = WEAPON_SPECS.msr;
  const bodyClose = computeShotDamage(m4, 10, false);
  const headClose = computeShotDamage(m4, 10, true);
  const bodyFar = computeShotDamage(m4, m4.range, false);

  assert.equal(bodyClose, m4.damage);
  assert.equal(headClose, Math.round(m4.damage * m4.headshotMult));
  assert.ok(bodyFar < bodyClose);
  assert.ok(bodyFar >= Math.round(m4.damage * 0.55));
  assert.ok(computeShotDamage(scar, 15, true) > headClose);
  assert.equal(computeShotDamage(msr, 25, true), Math.round(msr.damage * msr.headshotMult));
  assert.equal(WEAPON_SPECS.spas12.pellets, 6);
});

test('getEffectiveWeaponSpec applies Gunsmith attachments and fast_reload perk cleanly', () => {
  const base = WEAPON_SPECS.m4a1;
  const modded = getEffectiveWeaponSpec('m4a1', ['ext_mag', 'laser', 'acog', 'suppressor'], 'fast_reload');
  assert.equal(modded.magSize, Math.round(base.magSize * 1.4));
  assert.equal(modded.maxReserve, Math.round(base.maxReserve * 1.4));
  assert.ok(modded.hipSpread < base.hipSpread * 0.65);
  assert.ok(modded.adsFov < base.adsFov);
  assert.ok(modded.range > base.range);
  assert.ok(modded.reloadDuration < base.reloadDuration);

  const sanitized = sanitizeEquippedAttachments({
    m4a1: ['laser', 'laser', 'suppressor'],
    msr: ['acog'],
  });
  assert.deepEqual(sanitized.m4a1, ['laser', 'suppressor']);
  assert.deepEqual(sanitized.msr, ['acog']);
  assert.deepEqual(sanitized.spas12, []);
});

test('getLoadoutPair pairs primary weapon with SMG or M4A1', () => {
  assert.deepEqual(getLoadoutPair('m4a1'), ['m4a1', 'mp5']);
  assert.deepEqual(getLoadoutPair('scarh'), ['scarh', 'mp5']);
  assert.deepEqual(getLoadoutPair('spas12'), ['spas12', 'mp5']);
  assert.deepEqual(getLoadoutPair('msr'), ['msr', 'mp5']);
  assert.deepEqual(getLoadoutPair('mp5'), ['mp5', 'm4a1']);
});

test('getComboLabel returns multi-kill callouts at thresholds', () => {
  assert.equal(getComboLabel(1), null);
  assert.equal(getComboLabel(2), 'İKİLİ MƏHV!');
  assert.equal(getComboLabel(3), 'ÜÇLÜ MƏHV!');
  assert.equal(getComboLabel(5), 'DÖRDQAT MƏHV!');
});

test('applyReload transfers only needed rounds from reserve', () => {
  const m4 = WEAPON_SPECS.m4a1;
  const partial = applyReload({ id: 'm4a1', mag: 18, reserve: 60 }, m4);
  assert.equal(partial.mag, 30);
  assert.equal(partial.reserve, 48);

  const lowReserve = applyReload({ id: 'm4a1', mag: 5, reserve: 10 }, m4);
  assert.equal(lowReserve.mag, 15);
  assert.equal(lowReserve.reserve, 0);

  const alreadyFull = applyReload({ id: 'm4a1', mag: 30, reserve: 60 }, m4);
  assert.equal(alreadyFull.mag, 30);
  assert.equal(alreadyFull.reserve, 60);
});

test('applyPlayerDamage splits absorption with armor and floors at zero', () => {
  const hit1 = applyPlayerDamage(100, 50, 20);
  assert.equal(hit1.armor, 39);
  assert.equal(hit1.hp, 91);

  const lethal = applyPlayerDamage(10, 0, 50);
  assert.equal(lethal.hp, 0);
  assert.equal(lethal.armor, 0);
});

test('computeExplosionDamage drops off smoothly to zero outside blast radius', () => {
  const center = computeExplosionDamage(0, 6.5, 150);
  const mid = computeExplosionDamage(3.25, 6.5, 150);
  const edge = computeExplosionDamage(7.0, 6.5, 150);

  assert.equal(center, 150);
  assert.ok(mid > 0 && mid < center);
  assert.equal(edge, 0);
});

test('getWaveConfig scales enemy count, speed, and includes sniper/shield/drone archetypes', () => {
  const w1 = getWaveConfig(1);
  const w3 = getWaveConfig(3);
  const w5 = getWaveConfig(5);

  assert.ok(w1.totalEnemies < w3.totalEnemies);
  assert.ok(w3.totalEnemies < w5.totalEnemies);
  assert.equal(w1.mix.heavy, 0);
  assert.ok(w5.mix.heavy > 0.15);
  assert.ok(w3.mix.shield > 0);
  assert.ok(w3.mix.sniper > 0);
  assert.ok(w3.mix.drone > 0);
  assert.equal(pickArchetypeForWave(1, 0.1), 'rifleman');
  assert.equal(pickArchetypeForWave(5, 0.99), 'drone');
});

test('resolveCircleAabbCollision pushes entity outside obstacle and arena bounds', () => {
  const box: Aabb2D = { minX: -2, maxX: 2, minZ: -2, maxZ: 2, height: 2.5 };
  const pushed = resolveCircleAabbCollision(1.9, 0, 0.55, box);
  assert.equal(pushed.collided, true);
  assert.ok(pushed.x >= 2.549);

  const clamped = resolveAllCollisions(100, -100, 0.55, [box], 38);
  assert.ok(clamped.x <= 37.45);
  assert.ok(clamped.z >= -37.45);
});

test('computeAccuracyPct handles zero shots safely', () => {
  assert.equal(computeAccuracyPct(0, 0), 0);
  assert.equal(computeAccuracyPct(20, 10), 50);
  assert.equal(computeAccuracyPct(10, 15), 100);
});

test('computeTargetPixelRatio caps high-DPR phones to crisp 720p render budget', () => {
  assert.equal(computeTargetPixelRatio(390, 844, 3, true, '720p'), 1);
  const mobile720 = computeTargetPixelRatio(390, 844, 3, false, '720p');
  assert.ok(Math.abs(mobile720 * 390 - 720) < 2);
  assert.equal(computeTargetPixelRatio(390, 844, 3, false, 'ultra'), 2);
  assert.equal(computeTargetPixelRatio(1440, 900, 2, false, '720p'), 1);
});

test('weapon camo unlock thresholds, newly unlocked detection, and sanitization', () => {
  const rookie: CareerStats = createDefaultCareerStats(0);
  assert.deepEqual(getUnlockedCamoIds(rookie), ['standard']);
  assert.equal(isCamoUnlocked('desert', rookie), false);
  assert.deepEqual(getCamoProgress('desert', { ...rookie, totalKills: 3 }), {
    unlocked: false,
    current: 3,
    target: 5,
  });

  const mid: CareerStats = {
    ...rookie,
    totalKills: 6,
    totalHeadshots: 3,
    bestScore: 1600,
  };
  assert.deepEqual(getNewlyUnlockedCamos(rookie, mid), ['desert', 'cobalt', 'crimson']);
  assert.equal(isCamoUnlocked('gold', mid), false);

  const sanitized = sanitizeEquippedCamos(
    { m4a1: 'desert', mp5: 'gold', scarh: 'cobalt', spas12: 'crimson', msr: 'gold' },
    mid,
  );
  assert.deepEqual(sanitized, {
    m4a1: 'desert',
    mp5: 'standard',
    scarh: 'cobalt',
    spas12: 'crimson',
    msr: 'standard',
  });
});

test('getWaveBriefing aligns enemy count and archetypes with wave config', () => {
  const b1 = getWaveBriefing(1);
  assert.equal(b1.wave, 1);
  assert.equal(b1.enemyCount, getWaveConfig(1).totalEnemies);
  assert.equal(b1.threatLevel, 'Aşağı');
  assert.deepEqual(b1.expectedEnemyTypes, ['rifleman', 'rusher']);
  assert.ok(b1.primaryObjective.includes(String(b1.enemyCount)));

  const b3 = getWaveBriefing(3);
  assert.equal(b3.threatLevel, 'Yüksək');
  assert.equal(b3.objectiveKind, 'jammer');
  assert.ok(b3.expectedEnemyTypes.includes('shield'));
  assert.ok(b3.expectedEnemyTypes.includes('sniper'));
  assert.ok(b3.expectedEnemyTypes.includes('drone'));

  const b5 = getWaveBriefing(5);
  assert.equal(b5.objectiveKind, 'boss');
  assert.ok(b5.expectedEnemyTypes.includes('boss'));

  const b6 = getWaveBriefing(6);
  assert.equal(b6.wave, 6);
  assert.equal(b6.threatLevel, 'Kritik');
  assert.equal(b6.enemyCount, getWaveConfig(6).totalEnemies);
});

test('computeRankFromXp, getChallengeProgress, and DIFFICULTY_SPECS behave deterministically', () => {
  const r1 = computeRankFromXp(0);
  assert.equal(r1.level, 1);
  assert.equal(r1.title, 'Əsgər');
  assert.equal(r1.progressPct, 0);

  const r2 = computeRankFromXp(525);
  assert.equal(r2.level, 2);
  assert.equal(r2.title, 'Onbaşı');
  assert.equal(r2.progressPct, 50);

  const maxR = computeRankFromXp(9999);
  assert.equal(maxR.level, 7);
  assert.equal(maxR.title, 'Polkovnik');
  assert.equal(maxR.progressPct, 100);

  const stats: CareerStats = {
    totalKills: 12,
    totalHeadshots: 10,
    bestScore: 900,
    totalExplosiveKills: 4,
    xp: 600,
    completedChallengeIds: [],
  };
  const headChal = getChallengeProgress(CHALLENGE_SPECS[0], stats);
  assert.equal(headChal.completed, true);
  assert.equal(headChal.current, 10);

  const expChal = getChallengeProgress(CHALLENGE_SPECS[1], stats);
  assert.equal(expChal.completed, false);
  assert.equal(expChal.current, 4);

  assert.ok(DIFFICULTY_SPECS.veteran.enemyDamageScale > DIFFICULTY_SPECS.regular.enemyDamageScale);
  assert.equal(DIFFICULTY_SPECS.veteran.minimalHud, true);
});

test('applyArmorPlate, computeCompassHeadingDeg, and clampChapterSelection behave deterministically', () => {
  const plated = applyArmorPlate(20, 50, 2, 35);
  assert.deepEqual(plated, { armor: 50, plates: 1, applied: true });

  const full = applyArmorPlate(50, 50, 2, 35);
  assert.deepEqual(full, { armor: 50, plates: 2, applied: false });

  const empty = applyArmorPlate(10, 50, 0, 35);
  assert.deepEqual(empty, { armor: 10, plates: 0, applied: false });

  assert.equal(computeCompassHeadingDeg(0), 0);
  assert.equal(computeCompassHeadingDeg(-Math.PI / 2), 90);
  assert.equal(computeCompassHeadingDeg(Math.PI / 2), 270);

  assert.equal(clampChapterSelection(4, 2), 2);
  assert.equal(clampChapterSelection(2, 5), 2);
  assert.equal(clampChapterSelection(0, 3), 1);
});
