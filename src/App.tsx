import { useCallback, useEffect, useRef, useState } from 'react';
import { ArsenalModal } from './components/ArsenalModal';
import { GameModals } from './components/GameModals';
import { MissionBriefingModal } from './components/MissionBriefingModal';
import { TacticalHud } from './components/TacticalHud';
import { TitleScreen } from './components/TitleScreen';
import { soundEngine } from './game/audio';
import { FpsEngine } from './game/FpsEngine';
import {
  computeRankFromXp,
  createDefaultCareerStats,
  createDefaultEquippedAttachments,
  createDefaultEquippedCamos,
  createInitialWeaponStates,
  KILLSTREAK_THRESHOLD,
  UAV_THRESHOLD,
  type GraphicsQuality,
} from './game/rules';
import type { HudSnapshot, WeaponId } from './game/types';

const INITIAL_CAREER_STATS = createDefaultCareerStats(0);

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  outcome: null,
  hp: 100,
  maxHp: 100,
  armor: 50,
  maxArmor: 50,
  wave: 1,
  maxWaves: 5,
  enemiesRemaining: 0,
  waveBanner: null,
  comboBanner: null,
  score: 0,
  bestScore: 0,
  kills: 0,
  headshots: 0,
  shotsFired: 0,
  shotsHit: 0,
  grenades: 3,
  flashbangs: 2,
  killstreakProgress: 0,
  killstreakThreshold: KILLSTREAK_THRESHOLD,
  uavThreshold: UAV_THRESHOLD,
  uavReady: false,
  uavActiveTimer: 0,
  killstreakReady: false,
  activeWeapon: 'm4a1',
  loadoutWeapons: ['m4a1', 'mp5'],
  weapons: createInitialWeaponStates(),
  reloading: false,
  reloadProgress: 0,
  isAds: false,
  isSprinting: false,
  isSliding: false,
  isNvgActive: false,
  slideCooldownPct: 1,
  crosshairSpread: 18,
  hitmarkerKind: 'none',
  damageFlash: 0,
  damageDirectionAngle: null,
  playerX: 0,
  playerZ: 22,
  playerYaw: 0,
  radarEnemies: [],
  projectedEnemies: [],
  killFeed: [],
  autoFire: true,
  elapsedTime: 0,
  pointerLocked: false,
  careerStats: INITIAL_CAREER_STATS,
  rankInfo: computeRankFromXp(INITIAL_CAREER_STATS.xp),
  equippedCamos: createDefaultEquippedCamos(),
  equippedAttachments: createDefaultEquippedAttachments(),
  selectedPerk: 'fast_reload',
  selectedDifficulty: 'regular',
  unlockedChapter: 1,
  armorPlates: 2,
  maxArmorPlates: 2,
  compassHeadingDeg: 0,
  activeObjectiveText: '',
  objectiveStage: 'combat',
  objectiveProgressPct: 0,
  objectiveWaypoint: null,
  radioMessage: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FpsEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [selectedWeapon, setSelectedWeapon] = useState<WeaponId>('m4a1');
  const [selectedChapter, setSelectedChapter] = useState<number>(1);
  const [arsenalOpen, setArsenalOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>('720p');
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return (
      window.innerWidth <= 960 ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0
    );
  });

  const selectedWeaponRef = useRef<WeaponId>(selectedWeapon);
  selectedWeaponRef.current = selectedWeapon;
  const selectedChapterRef = useRef<number>(selectedChapter);
  selectedChapterRef.current = selectedChapter;

  const handleStart = useCallback(() => {
    setArsenalOpen(false);
    engineRef.current?.startGame(selectedWeaponRef.current, false, selectedChapterRef.current);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const handleToggleGraphicsQuality = useCallback(() => {
    setGraphicsQuality((prev) => {
      const next: GraphicsQuality = prev === '720p' ? 'ultra' : '720p';
      engineRef.current?.setGraphicsQuality(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (selectedChapter > hud.unlockedChapter) {
      setSelectedChapter(hud.unlockedChapter);
    }
  }, [hud.unlockedChapter, selectedChapter]);

  useEffect(() => {
    if (hud.phase !== 'title' && arsenalOpen) {
      setArsenalOpen(false);
    }
  }, [hud.phase, arsenalOpen]);

  useEffect(() => {
    document.body.dataset.state = 'title';
    const container = mountRef.current;
    if (!container) return;

    const engine = new FpsEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const chParam = parseInt(params.get('chapter') || '1', 10);
      const weaponParam = params.get('weapon') as WeaponId | null;
      const startW =
        weaponParam && ['m4a1', 'mp5', 'scarh', 'spas12', 'msr'].includes(weaponParam)
          ? weaponParam
          : selectedWeaponRef.current;
      engine.startGame(startW, true, Number.isFinite(chParam) ? chParam : 1);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Responsive check for touch controls on window resize
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth <= 768) {
        setShowTouchControls(true);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Global keyboard shortcuts (Title Enter/Space, Arsenal Esc, Pause Esc/P, Mute M)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyM') {
        handleToggleMute();
        return;
      }

      const phase = hud.phase;
      if (phase === 'title') {
        if (arsenalOpen) {
          if (e.code === 'Escape') {
            e.preventDefault();
            setArsenalOpen(false);
          }
          return;
        }
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStart();
        }
      } else if (phase === 'briefing' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        engineRef.current?.deployWave();
      } else if (phase === 'playing' && (e.code === 'Escape' || e.code === 'KeyP')) {
        e.preventDefault();
        engineRef.current?.pauseGame();
      } else if (phase === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) {
        e.preventDefault();
        engineRef.current?.resumeGame();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.phase, arsenalOpen, handleStart, handleToggleMute]);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0e1114]">
      {/* Isolated WebGL canvas mount */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {hud.phase === 'title' && (
        <TitleScreen
          selectedWeapon={selectedWeapon}
          onSelectWeapon={setSelectedWeapon}
          selectedChapter={selectedChapter}
          unlockedChapter={hud.unlockedChapter}
          onSelectChapter={setSelectedChapter}
          selectedDifficulty={hud.selectedDifficulty}
          onSelectDifficulty={(diff) => engineRef.current?.setDifficulty(diff)}
          selectedPerk={hud.selectedPerk}
          equippedAttachments={hud.equippedAttachments}
          equippedCamos={hud.equippedCamos}
          rankInfo={hud.rankInfo}
          onOpenArsenal={() => setArsenalOpen(true)}
          onStart={handleStart}
          bestScore={hud.bestScore}
          muted={muted}
          onToggleMute={handleToggleMute}
        />
      )}

      {hud.phase === 'title' && arsenalOpen && (
        <ArsenalModal
          selectedWeapon={selectedWeapon}
          onSelectWeapon={setSelectedWeapon}
          equippedCamos={hud.equippedCamos}
          onSelectCamo={(weapon, camo) => engineRef.current?.setWeaponCamo(weapon, camo)}
          equippedAttachments={hud.equippedAttachments}
          onToggleAttachment={(weapon, att) => engineRef.current?.toggleAttachment(weapon, att)}
          selectedPerk={hud.selectedPerk}
          onSelectPerk={(perk) => engineRef.current?.setPerk(perk)}
          careerStats={hud.careerStats}
          rankInfo={hud.rankInfo}
          onClose={() => setArsenalOpen(false)}
        />
      )}

      {hud.phase === 'briefing' && (
        <MissionBriefingModal
          hud={hud}
          onDeploy={() => engineRef.current?.deployWave()}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {hud.phase === 'playing' && (
        <TacticalHud
          hud={hud}
          muted={muted}
          showTouchControls={showTouchControls}
          onToggleTouchControls={() => setShowTouchControls((v) => !v)}
          onToggleMute={handleToggleMute}
          onPause={() => engineRef.current?.pauseGame()}
          onToggleAutoFire={() => engineRef.current?.toggleAutoFire()}
          onToggleNvg={() => engineRef.current?.toggleNvg()}
          onMoveInput={(x, y) => engineRef.current?.setMoveInput(x, y)}
          onLookDelta={(dx, dy) => engineRef.current?.addLookDelta(dx, dy)}
          onFireHeld={(held) => engineRef.current?.setFireHeld(held)}
          onToggleAds={() => engineRef.current?.toggleAds()}
          onReload={() => engineRef.current?.triggerReload()}
          onGrenade={() => engineRef.current?.throwGrenade()}
          onThrowFlashbang={() => engineRef.current?.throwFlashbang()}
          onJump={() => engineRef.current?.triggerJump()}
          onSlide={() => engineRef.current?.triggerSlide()}
          onUseArmorPlate={() => engineRef.current?.useArmorPlate()}
          onTriggerUav={() => engineRef.current?.triggerUavSweep()}
          onKillstreak={() => engineRef.current?.triggerKillstreak()}
          onSwitchWeapon={(id) => engineRef.current?.switchWeapon(id)}
        />
      )}

      {(hud.phase === 'paused' || hud.phase === 'gameover') && (
        <GameModals
          hud={hud}
          showTouchControls={showTouchControls}
          graphicsQuality={graphicsQuality}
          onToggleTouchControls={() => setShowTouchControls((v) => !v)}
          onToggleGraphicsQuality={handleToggleGraphicsQuality}
          onResume={() => engineRef.current?.resumeGame()}
          onRestart={handleStart}
          onTitle={() => engineRef.current?.returnToTitle()}
          onContinueEndless={() => engineRef.current?.continueEndless()}
        />
      )}
    </main>
  );
}
