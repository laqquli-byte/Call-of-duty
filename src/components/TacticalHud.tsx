import React, { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Eye,
  Flame,
  Gamepad2,
  Pause,
  Plane,
  Radar,
  Radio,
  RotateCw,
  Shield,
  Sparkles,
  Target,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { DIFFICULTY_SPECS, WEAPON_SPECS } from '../game/rules';
import type { HudSnapshot, WeaponId } from '../game/types';

interface TacticalHudProps {
  hud: HudSnapshot;
  muted: boolean;
  showTouchControls: boolean;
  onToggleTouchControls: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onToggleAutoFire: () => void;
  onToggleNvg: () => void;
  onMoveInput: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onFireHeld: (held: boolean) => void;
  onToggleAds: () => void;
  onReload: () => void;
  onGrenade: () => void;
  onThrowFlashbang: () => void;
  onJump: () => void;
  onSlide: () => void;
  onUseArmorPlate: () => void;
  onTriggerUav: () => void;
  onKillstreak: () => void;
  onSwitchWeapon: (id: WeaponId) => void;
}

const COMPASS_LABELS: Record<number, string> = {
  0: 'N',
  45: 'NE',
  90: 'E',
  135: 'SE',
  180: 'S',
  225: 'SW',
  270: 'W',
  315: 'NW',
};

const COMPASS_TICKS = Array.from({ length: 24 }, (_, i) => i * 15);

function getCardinalLabel(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(((deg % 360) + 360) % 360 / 45) % 8;
  return dirs[idx];
}

export const TacticalHud: React.FC<TacticalHudProps> = ({
  hud,
  muted,
  showTouchControls,
  onToggleTouchControls,
  onToggleMute,
  onPause,
  onToggleAutoFire,
  onToggleNvg,
  onMoveInput,
  onLookDelta,
  onFireHeld,
  onToggleAds,
  onReload,
  onGrenade,
  onThrowFlashbang,
  onJump,
  onSlide,
  onUseArmorPlate,
  onTriggerUav,
  onKillstreak,
  onSwitchWeapon,
}) => {
  // Trailing ghost HP bar for weight-scaled damage feedback
  const [ghostHp, setGhostHp] = useState(hud.hp);
  useEffect(() => {
    if (hud.hp >= ghostHp) {
      setGhostHp(hud.hp);
      return;
    }
    const timer = window.setTimeout(() => {
      setGhostHp(hud.hp);
    }, 380);
    return () => window.clearTimeout(timer);
  }, [hud.hp, ghostHp]);

  // Virtual Joystick state
  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });

  // Touch Look Pad state
  const lookPointerId = useRef<number | null>(null);
  const lookLastPos = useRef({ x: 0, y: 0 });

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.38;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnobOffset({ x: dx, y: dy });
    onMoveInput(dx / maxR, -dy / maxR);
  };

  const resetJoystick = () => {
    joyPointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMoveInput(0, 0);
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (ghostHp / hud.maxHp) * 100));
  const armorPct = Math.max(0, Math.min(100, (hud.armor / hud.maxArmor) * 100));
  const plateReady = hud.armorPlates > 0 && hud.armor < hud.maxArmor;
  const minimalHud = DIFFICULTY_SPECS[hud.selectedDifficulty].minimalHud;
  const isSniperScoped = hud.activeWeapon === 'msr' && hud.isAds;
  const uavActive = hud.uavActiveTimer > 0;

  // Radar blip transform helper (world to player-local space)
  const cosYaw = Math.cos(-hud.playerYaw);
  const sinYaw = Math.sin(-hud.playerYaw);

  const wpColor =
    hud.objectiveWaypoint?.kind === 'uplink'
      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
      : hud.objectiveWaypoint?.kind === 'hold'
        ? 'border-amber-400 bg-amber-500/20 text-amber-300'
        : 'border-red-400 bg-red-500/20 text-red-300';

  const objectiveBarColor =
    hud.objectiveStage === 'boss' || hud.objectiveWaypoint?.kind === 'jammer'
      ? 'bg-red-500'
      : hud.objectiveStage === 'done'
        ? 'bg-emerald-400'
        : 'bg-amber-400';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Night Vision Goggles (NVG) Phosphor Tint & Vignette */}
      {hud.isNvgActive && (
        <div
          data-testid="nvg-overlay"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, rgba(16,185,129,0.14) 36%, rgba(2,28,16,0.72) 100%)',
            boxShadow: 'inset 0 0 90px rgba(4,40,22,0.75)',
          }}
        />
      )}

      {/* MSR Sniper Optic Scope Overlay */}
      {isSniperScoped && (
        <div
          data-testid="sniper-scope"
          className="absolute inset-0 pointer-events-none flex items-center justify-center"
          style={{
            background:
              'radial-gradient(circle at center, rgba(0,0,0,0) 31%, rgba(6,9,12,0.96) 33%)',
          }}
        >
          <svg viewBox="0 0 200 200" className="w-[72vmin] h-[72vmin] opacity-90">
            <circle cx="100" cy="100" r="96" fill="none" stroke="#181c20" strokeWidth="4" />
            <line x1="6" y1="100" x2="88" y2="100" stroke="#0c0f12" strokeWidth="1.2" />
            <line x1="112" y1="100" x2="194" y2="100" stroke="#0c0f12" strokeWidth="1.2" />
            <line x1="100" y1="6" x2="100" y2="88" stroke="#0c0f12" strokeWidth="1.2" />
            <line x1="100" y1="112" x2="100" y2="194" stroke="#0c0f12" strokeWidth="1.6" />
            {/* Mil-dot stadia ticks */}
            {[40, 58, 76, 124, 142, 160].map((pos) => (
              <React.Fragment key={pos}>
                <circle cx={pos} cy="100" r="1.2" fill="#e5e7eb" />
                <circle cx="100" cy={pos} r="1.2" fill="#e5e7eb" />
              </React.Fragment>
            ))}
            <circle cx="100" cy="100" r="1.8" fill="#ef4444" />
          </svg>
        </div>
      )}

      {/* World-projected floating HP bars above injured active enemies (Boss always visible; Veteran hides regular bars) */}
      {hud.projectedEnemies.map((marker) => {
        const isBoss = marker.archetype === 'boss';
        if (minimalHud && !isBoss) return null;
        return (
          <div
            key={marker.id}
            className="absolute -translate-x-1/2 -translate-y-full pointer-events-none"
            style={{
              left: `${marker.xPct.toFixed(2)}%`,
              top: `${marker.yPct.toFixed(2)}%`,
            }}
          >
            {marker.stunned && (
              <div className="text-[9px] font-mono-num font-bold tracking-wider text-sky-300 text-center mb-0.5 hud-stroke whitespace-nowrap">
                STUN
              </div>
            )}
            {isBoss && (
              <div className="text-[10px] font-display font-bold tracking-wider text-amber-300 text-center mb-0.5 hud-stroke whitespace-nowrap">
                KOMANDİR XƏNCƏR
              </div>
            )}
            <div
              className={`${
                isBoss ? 'w-24 h-2 border-amber-400/90' : 'w-11 h-1.5 border-stone-600/80'
              } bg-[#0b0e12]/85 border overflow-hidden mx-auto`}
            >
              <div
                className={`h-full transition-all duration-100 ${
                  isBoss
                    ? 'bg-gradient-to-r from-red-600 to-amber-400'
                    : marker.archetype === 'heavy' || marker.archetype === 'shield'
                      ? 'bg-amber-400'
                      : marker.archetype === 'sniper'
                        ? 'bg-fuchsia-400'
                        : 'bg-red-500'
                }`}
                style={{ width: `${marker.hpPct}%` }}
              />
            </div>
          </div>
        );
      })}

      {/* 3D Projected Story Objective Waypoint Diamond */}
      {hud.objectiveWaypoint &&
        !(
          hud.objectiveWaypoint.kind === 'boss' &&
          hud.projectedEnemies.some((m) => m.archetype === 'boss')
        ) && (
          <div
            data-testid="objective-waypoint"
            className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center"
            style={{
              left: `${hud.objectiveWaypoint.xPct.toFixed(2)}%`,
              top: `${hud.objectiveWaypoint.yPct.toFixed(2)}%`,
            }}
          >
            <div className={`w-4 h-4 rotate-45 border-2 ${wpColor} shadow-md`} />
            <div className="mt-1 px-1.5 py-0.5 bg-[#0e1217]/85 border border-stone-700/80 rounded-xs text-[10px] font-mono-num text-stone-100 whitespace-nowrap hud-stroke">
              <span className="text-amber-300 font-bold">{hud.objectiveWaypoint.label}</span>{' '}
              <span>{hud.objectiveWaypoint.distanceMeters}m</span>
            </div>
          </div>
        )}

      {/* Peripheral low-HP & incoming hit vignette */}
      {(hud.damageFlash > 0.02 || hud.hp <= 30) && (
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-150"
          style={{
            background:
              'radial-gradient(circle at center, rgba(220,38,38,0) 48%, rgba(185,28,28,0.58) 100%)',
            opacity: Math.max(hud.damageFlash * 0.9, hud.hp <= 30 ? 0.45 : 0),
          }}
        />
      )}

      {/* Directional damage arc indicator */}
      {hud.damageFlash > 0.08 && hud.damageDirectionAngle !== null && (
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-44 h-44 pointer-events-none"
          style={{
            transform: `translate(-50%, -50%) rotate(${hud.damageDirectionAngle}rad)`,
            opacity: hud.damageFlash,
          }}
        >
          <svg viewBox="0 0 100 100" className="w-full h-full">
            <path
              d="M 32 10 Q 50 2 68 10"
              fill="none"
              stroke="#ef4444"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
          </svg>
        </div>
      )}

      {/* Right-side Touch Look Zone */}
      {showTouchControls && (
        <div
          data-testid="touch-look-pad"
          className="absolute right-0 top-16 bottom-0 w-[56%] pointer-events-auto touch-none"
          onPointerDown={(e) => {
            if (lookPointerId.current !== null) return;
            lookPointerId.current = e.pointerId;
            lookLastPos.current = { x: e.clientX, y: e.clientY };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (lookPointerId.current !== e.pointerId) return;
            const dx = e.clientX - lookLastPos.current.x;
            const dy = e.clientY - lookLastPos.current.y;
            lookLastPos.current = { x: e.clientX, y: e.clientY };
            onLookDelta(dx * 1.45, dy * 1.45);
          }}
          onPointerUp={(e) => {
            if (lookPointerId.current === e.pointerId) {
              lookPointerId.current = null;
            }
          }}
          onPointerCancel={(e) => {
            if (lookPointerId.current === e.pointerId) {
              lookPointerId.current = null;
            }
          }}
        />
      )}

      {/* TOP-LEFT CLUSTER: Tactical Radar + Vitality/Armor Bars */}
      <div className="absolute top-3 left-3 sm:top-4 sm:left-4 flex items-start gap-1.5 sm:gap-2.5">
        {/* Live Radar Minimap */}
        <div
          className={`relative w-14 h-14 sm:w-24 sm:h-24 rounded-sm bg-[#101418]/85 border shadow-md overflow-hidden shrink-0 ${
            uavActive ? 'border-emerald-400' : 'border-stone-600/80'
          }`}
        >
          <svg viewBox="-40 -40 80 80" className="w-full h-full">
            <circle cx="0" cy="0" r="36" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
            <circle cx="0" cy="0" r="18" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
            <path d="M 0 0 L -18 -34 L 18 -34 Z" fill="rgba(245,158,11,0.16)" />
            {hud.radarEnemies.map((en, idx) => {
              const rx = en.x - hud.playerX;
              const rz = en.z - hud.playerZ;
              const lx = rx * cosYaw - rz * sinYaw;
              const lz = rx * sinYaw + rz * cosYaw;
              const clampedX = Math.max(-35, Math.min(35, lx));
              const clampedZ = Math.max(-35, Math.min(35, lz));
              const fill =
                en.archetype === 'boss'
                  ? '#facc15'
                  : en.archetype === 'heavy' || en.archetype === 'shield'
                    ? '#f59e0b'
                    : en.archetype === 'sniper'
                      ? '#e879f9'
                      : en.archetype === 'drone'
                        ? '#38bdf8'
                        : '#ef4444';
              return (
                <circle
                  key={idx}
                  cx={clampedX}
                  cy={clampedZ}
                  r={en.archetype === 'boss' ? 4.4 : en.archetype === 'heavy' ? 3.5 : 2.6}
                  fill={fill}
                />
              );
            })}
            <polygon points="0,-4.5 3.5,3.5 -3.5,3.5" fill="#f4f1ea" />
          </svg>
          {uavActive && (
            <span className="absolute bottom-0.5 right-1 text-[8px] font-mono-num font-bold text-emerald-300 hud-stroke">
              UAV {Math.ceil(hud.uavActiveTimer)}s
            </span>
          )}
        </div>

        {/* Health & Armor Bars + Plate pips */}
        <div className="bg-[#101418]/85 border border-stone-700/80 px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-sm w-[100px] sm:min-w-[156px]">
          <div className="flex items-baseline justify-between gap-2 mb-0.5 sm:mb-1">
            <span className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-stone-400">CAN</span>
            <span
              data-testid="hud-hp"
              className={`font-mono-num font-bold text-sm sm:text-lg leading-none ${
                hud.hp <= 30 ? 'text-red-400' : 'text-stone-100'
              }`}
            >
              {hud.hp}
            </span>
          </div>
          <div className="relative h-1.5 sm:h-2 bg-stone-800 overflow-hidden mb-1 sm:mb-1.5">
            <div
              className="absolute inset-y-0 left-0 bg-red-500/70 transition-all duration-300"
              style={{ width: `${ghostPct}%` }}
            />
            <div
              className={`relative h-full transition-all duration-100 ${
                hud.hp <= 30 ? 'bg-red-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${hpPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-1 mb-0.5">
            <span className="text-[9px] sm:text-[10px] font-semibold tracking-wider text-stone-400">ZİREH</span>
            <div className="flex items-center gap-0.5 sm:gap-1">
              {Array.from({ length: hud.maxArmorPlates }).map((_, idx) => (
                <span
                  key={idx}
                  className={`w-1.5 sm:w-2 h-1.5 rounded-xs ${
                    idx < hud.armorPlates ? 'bg-sky-400' : 'bg-stone-700'
                  }`}
                />
              ))}
              <span className="font-mono-num text-[11px] sm:text-xs text-sky-300 leading-none ml-0.5">
                {hud.armor}
              </span>
            </div>
          </div>
          <div className="h-1 sm:h-1.5 bg-stone-800 overflow-hidden">
            <div
              className="h-full bg-sky-400 transition-all duration-150"
              style={{ width: `${armorPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* TOP-CENTER DESKTOP: MW2 Tactical Compass + Chapter & Active Objective */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 hidden sm:flex flex-col items-center gap-1.5">
        <div
          data-testid="tactical-compass"
          className="relative w-72 h-6 bg-[#101418]/85 border border-stone-700/80 rounded-sm overflow-hidden flex items-center"
        >
          <div className="absolute left-1/2 top-0 -translate-x-1/2 w-0 h-0 border-l-[4px] border-r-[4px] border-t-[5px] border-l-transparent border-r-transparent border-t-amber-400 z-10" />
          {COMPASS_TICKS.map((deg) => {
            const delta = ((deg - hud.compassHeadingDeg + 540) % 360) - 180;
            if (Math.abs(delta) > 72) return null;
            const leftPct = 50 + (delta / 72) * 46;
            const label = COMPASS_LABELS[deg];
            return (
              <div
                key={deg}
                className="absolute -translate-x-1/2 flex flex-col items-center"
                style={{ left: `${leftPct.toFixed(1)}%` }}
              >
                <span
                  className={`font-mono-num leading-none ${
                    label
                      ? 'text-[10px] font-bold text-stone-100'
                      : 'text-[9px] text-stone-500'
                  }`}
                >
                  {label ?? deg}
                </span>
              </div>
            );
          })}
          <span className="ml-auto mr-1.5 px-1 bg-[#161b22] text-[10px] font-mono-num font-bold text-amber-400 z-10">
            {String(hud.compassHeadingDeg).padStart(3, '0')}°
          </span>
        </div>

        <div className="flex items-center gap-3 px-4 py-1 bg-[#101418]/85 border border-stone-700/80 rounded-sm">
          <div className="text-xs text-stone-300 font-display font-bold tracking-wider">
            FƏSİL <span className="font-mono-num text-amber-400">{hud.wave}</span>
          </div>
          <span className="text-stone-600" aria-hidden="true">·</span>
          <div className="text-xs text-stone-300 font-display font-bold tracking-wider">
            DÜŞMƏN <span className="font-mono-num text-red-400">{hud.enemiesRemaining}</span>
          </div>
          <span className="text-stone-600" aria-hidden="true">·</span>
          <div className="text-xs text-stone-300 font-display font-bold tracking-wider">
            XAL <span className="font-mono-num text-stone-100">{hud.score}</span>
          </div>
        </div>

        {hud.activeObjectiveText && (
          <div
            data-testid="objective-tracker"
            className="w-80 bg-[#101418]/85 border border-stone-700/80 px-3 py-1 rounded-sm"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-100 truncate">
              <Target className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">{hud.activeObjectiveText}</span>
            </div>
            <div className="h-1 bg-stone-800 mt-1 overflow-hidden">
              <div
                className={`h-full transition-all duration-150 ${objectiveBarColor}`}
                style={{ width: `${Math.max(4, hud.objectiveProgressPct)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* MOBILE COMPACT STATUS + OBJECTIVE STRIP */}
      <div className="sm:hidden absolute top-[72px] left-3 right-3 flex flex-col gap-1 pointer-events-none">
        <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num text-stone-200 hud-stroke">
          <div className="flex items-center gap-1.5">
            <span className="text-amber-400 font-bold">FƏSİL {hud.wave}</span>
            <span>·</span>
            <span className="text-red-300 font-bold">DÜŞMƏN {hud.enemiesRemaining}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-amber-300 font-bold">
              {String(hud.compassHeadingDeg).padStart(3, '0')}° {getCardinalLabel(hud.compassHeadingDeg)}
            </span>
            <span>·</span>
            <span>XAL {hud.score}</span>
          </div>
        </div>
        {hud.activeObjectiveText && (
          <div
            data-testid="objective-tracker-mobile"
            className="bg-[#101418]/80 border border-stone-700/75 px-2 py-1 rounded-sm"
          >
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-stone-100 truncate">
              <Target className="w-3 h-3 text-amber-400 shrink-0" />
              <span className="truncate">{hud.activeObjectiveText}</span>
            </div>
            <div className="h-1 bg-stone-800 mt-0.5 overflow-hidden">
              <div
                className={`h-full transition-all duration-150 ${objectiveBarColor}`}
                style={{ width: `${Math.max(4, hud.objectiveProgressPct)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* SQUAD RADIO COMMS BANNER */}
      {hud.radioMessage && (
        <div
          data-testid="radio-comms"
          className={`absolute top-[134px] left-3 sm:top-[114px] sm:left-4 max-w-[300px] sm:max-w-[340px] bg-[#0f1318]/92 border-l-4 ${
            hud.radioMessage.tone === 'enemy'
              ? 'border-red-500'
              : hud.radioMessage.tone === 'command'
                ? 'border-amber-400'
                : 'border-emerald-400'
          } border-t border-r border-b border-stone-700/80 px-3 py-2 rounded-r-sm shadow-lg`}
        >
          <div className="flex items-center gap-2 text-[10px] font-mono-num font-bold tracking-wider mb-0.5">
            <Radio
              className={`w-3.5 h-3.5 shrink-0 ${
                hud.radioMessage.tone === 'enemy'
                  ? 'text-red-400'
                  : hud.radioMessage.tone === 'command'
                    ? 'text-amber-400'
                    : 'text-emerald-400'
              }`}
            />
            <span className="text-stone-100">{hud.radioMessage.speaker.toUpperCase()}</span>
            <span className="text-stone-400">· {hud.radioMessage.callsign}</span>
          </div>
          <p className="text-xs text-stone-200 leading-snug">{hud.radioMessage.text}</p>
        </div>
      )}

      {/* TOP-RIGHT UTILITY BUTTONS (NVG + AutoFire + Gamepad + Mute + Pause) */}
      <div className="absolute top-3 right-3 sm:top-4 sm:right-4 flex items-center gap-1 sm:gap-1.5 pointer-events-auto">
        <button
          type="button"
          tabIndex={-1}
          data-testid="nvg-toggle-btn"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleNvg();
          }}
          aria-label="Gecə Görüş Eynəyi"
          title="Gecə Görüş Eynəyi [N]"
          className={`min-w-[40px] min-h-[40px] sm:min-w-[44px] sm:min-h-[44px] px-1.5 sm:px-2.5 flex items-center justify-center gap-1 border rounded-sm text-xs font-semibold transition-colors cursor-pointer ${
            hud.isNvgActive
              ? 'bg-emerald-500/90 border-emerald-300 text-stone-950'
              : 'bg-[#101418]/85 border-stone-700/80 text-stone-300 hover:border-emerald-400'
          }`}
        >
          <Eye className="w-4 h-4" />
          <span className="hidden md:inline">NVG [N]</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleAutoFire();
          }}
          aria-label="Avto-Atəş"
          title="Avto-Atəş (Hədəfdə avtomatik atəş)"
          className={`min-w-[40px] min-h-[40px] sm:min-w-[44px] sm:min-h-[44px] px-1.5 sm:px-2.5 flex items-center justify-center gap-1.5 border rounded-sm text-xs font-semibold transition-colors cursor-pointer ${
            hud.autoFire
              ? 'bg-amber-500/90 border-amber-400 text-stone-950'
              : 'bg-[#101418]/85 border-stone-700/80 text-stone-300 hover:border-stone-500'
          }`}
        >
          <Zap className="w-4 h-4" />
          <span className="hidden md:inline">AVTO</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleTouchControls();
          }}
          aria-label="Ekran düymələri"
          title="Mobil düymələri göstər/gizlət"
          className={`hidden sm:flex min-w-[44px] min-h-[44px] items-center justify-center border rounded-sm transition-colors cursor-pointer ${
            showTouchControls
              ? 'bg-[#1a222b]/90 border-amber-500/80 text-amber-400'
              : 'bg-[#101418]/85 border-stone-700/80 text-stone-300 hover:border-stone-500'
          }`}
        >
          <Gamepad2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'Səsi aç' : 'Səsi bağla'}
          className="min-w-[40px] min-h-[40px] sm:min-w-[44px] sm:min-h-[44px] flex items-center justify-center bg-[#101418]/85 border border-stone-700/80 text-stone-200 hover:border-amber-500 rounded-sm transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          aria-label="Fasilə"
          className="min-w-[40px] min-h-[40px] sm:min-w-[44px] sm:min-h-[44px] flex items-center justify-center bg-[#101418]/85 border border-stone-700/80 text-stone-200 hover:border-amber-500 rounded-sm transition-colors cursor-pointer"
        >
          <Pause className="w-4 h-4" />
        </button>
      </div>

      {/* NVG Active indicator badge */}
      {hud.isNvgActive && (
        <div
          data-testid="nvg-indicator"
          className="hidden sm:block absolute top-16 right-4 text-[10px] font-mono-num font-bold tracking-widest text-emerald-300 hud-stroke"
        >
          NVG AKTİV · [N]
        </div>
      )}

      {/* Wave Announcement Banner */}
      {hud.waveBanner && (
        <div className="absolute top-[208px] sm:top-[132px] left-1/2 -translate-x-1/2 px-5 py-1.5 bg-[#101418]/90 border border-amber-500/80 text-amber-400 font-display font-bold text-sm sm:text-lg tracking-widest rounded-sm whitespace-nowrap">
          {hud.waveBanner}
        </div>
      )}

      {/* Multi-kill & Killstreak Callout Banner */}
      {hud.comboBanner && (
        <div className="absolute top-[248px] sm:top-[174px] left-1/2 -translate-x-1/2 px-4 py-1 bg-[#14181e]/90 border-b-2 border-amber-400 text-amber-300 font-display font-bold text-xs sm:text-sm tracking-widest whitespace-nowrap hud-stroke">
          {hud.comboBanner}
        </div>
      )}

      {/* Killfeed */}
      {hud.killFeed.length > 0 && (
        <div className="hidden sm:flex flex-col items-end gap-1 absolute top-22 right-4 text-xs font-semibold hud-stroke">
          {hud.killFeed.map((item) => (
            <div
              key={item.id}
              className={`px-2 py-0.5 bg-[#101418]/75 border-r-2 ${
                item.isHeadshot
                  ? 'border-amber-400 text-amber-300'
                  : 'border-stone-400 text-stone-200'
              }`}
            >
              {item.text}
            </div>
          ))}
        </div>
      )}

      {/* CENTER CROSSHAIR & HITMARKER */}
      <div
        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        aria-hidden="true"
      >
        {!isSniperScoped && (
          hud.isAds ? (
            <div className="relative w-8 h-8 flex items-center justify-center">
              <div className="w-1.5 h-1.5 rounded-full bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.9)]" />
            </div>
          ) : (
            <div className="relative w-2 h-2 flex items-center justify-center">
              <div className="w-1 h-1 rounded-full bg-stone-100/90" />
              <div
                className="absolute w-2.5 h-0.5 bg-stone-100/90 shadow-sm"
                style={{ transform: `translateX(${-hud.crosshairSpread}px)` }}
              />
              <div
                className="absolute w-2.5 h-0.5 bg-stone-100/90 shadow-sm"
                style={{ transform: `translateX(${hud.crosshairSpread}px)` }}
              />
              <div
                className="absolute w-0.5 h-2.5 bg-stone-100/90 shadow-sm"
                style={{ transform: `translateY(${-hud.crosshairSpread}px)` }}
              />
              <div
                className="absolute w-0.5 h-2.5 bg-stone-100/90 shadow-sm"
                style={{ transform: `translateY(${hud.crosshairSpread}px)` }}
              />
            </div>
          )
        )}

        {/* Hitmarker X flash */}
        {hud.hitmarkerKind !== 'none' && (
          <svg
            viewBox="0 0 36 36"
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9"
          >
            <g
              stroke={hud.hitmarkerKind === 'kill' ? '#ef4444' : '#ffffff'}
              strokeWidth="2.4"
              strokeLinecap="round"
            >
              <line x1="7" y1="7" x2="13" y2="13" />
              <line x1="29" y1="7" x2="23" y2="13" />
              <line x1="7" y1="29" x2="13" y2="23" />
              <line x1="29" y1="29" x2="23" y2="23" />
            </g>
          </svg>
        )}

        {/* Reloading bar directly under center gaze */}
        {hud.reloading && (
          <div className="absolute left-1/2 top-8 -translate-x-1/2 w-24">
            <div className="text-[10px] font-display font-bold tracking-wider text-amber-300 text-center mb-1 hud-stroke">
              DOLDURULUR...
            </div>
            <div className="h-1 bg-stone-900/90 border border-stone-600/60 overflow-hidden">
              <div
                className="h-full bg-amber-400"
                style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM WEAPON SWITCHER & PC TACTICAL BAR */}
      <div
        className={`absolute flex items-center gap-1.5 sm:gap-2 pointer-events-auto ${
          showTouchControls
            ? 'bottom-2.5 left-1/2 -translate-x-1/2'
            : 'bottom-4 right-4'
        }`}
      >
        {hud.loadoutWeapons.map((id, idx) => {
          const isActive = hud.activeWeapon === id;
          const st = hud.weapons[id];
          return (
            <button
              key={id}
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onSwitchWeapon(id);
              }}
              className={`min-h-[44px] px-2.5 sm:px-3 py-1.5 border rounded-sm text-left transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#151a20]/95 border-amber-500 text-stone-100'
                  : 'bg-[#101418]/80 border-stone-700/75 text-stone-400 hover:border-stone-500'
              }`}
            >
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="text-[10px] font-mono-num text-amber-400">[{idx + 1}]</span>
                <span className="font-display font-bold text-xs sm:text-sm whitespace-nowrap">
                  {WEAPON_SPECS[id].name}
                </span>
              </div>
              <div className="font-mono-num text-xs text-stone-300">
                <span className={isActive && st.mag <= 3 ? 'text-red-400 font-bold' : ''}>
                  {st.mag}
                </span>{' '}
                <span className="text-stone-500">/ {st.reserve}</span>
              </div>
            </button>
          );
        })}

        {!showTouchControls && (
          <>
            <button
              type="button"
              tabIndex={-1}
              data-testid="armor-plate-btn"
              disabled={!plateReady}
              onClick={(e) => {
                e.currentTarget.blur();
                onUseArmorPlate();
              }}
              className={`min-h-[44px] px-2.5 py-1.5 border rounded-sm text-center transition-colors ${
                plateReady
                  ? 'bg-sky-500/90 border-sky-300 text-stone-950 cursor-pointer'
                  : 'bg-[#101418]/85 border-stone-700/80 text-stone-400'
              }`}
            >
              <div className="text-[10px] font-semibold">LÖVHƏ [V]</div>
              <div className="font-mono-num font-bold text-xs leading-tight">
                {hud.armorPlates}/{hud.maxArmorPlates}
              </div>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="uav-btn"
              disabled={!hud.uavReady}
              onClick={(e) => {
                e.currentTarget.blur();
                onTriggerUav();
              }}
              className={`min-h-[44px] px-2.5 py-1.5 border rounded-sm text-center transition-colors ${
                uavActive
                  ? 'bg-emerald-500/90 border-emerald-300 text-stone-950'
                  : hud.uavReady
                    ? 'bg-emerald-500/90 border-emerald-300 text-stone-950 cursor-pointer'
                    : 'bg-[#101418]/85 border-stone-700/80 text-stone-400'
              }`}
            >
              <div className="text-[10px] font-semibold">UAV [U]</div>
              <div className="font-mono-num font-bold text-xs leading-tight">
                {uavActive
                  ? `${Math.ceil(hud.uavActiveTimer)}s`
                  : hud.uavReady
                    ? 'HAZIR'
                    : `${Math.min(hud.uavThreshold, hud.killstreakProgress)}/${hud.uavThreshold}`}
              </div>
            </button>

            <button
              type="button"
              tabIndex={-1}
              disabled={!hud.killstreakReady}
              onClick={(e) => {
                e.currentTarget.blur();
                onKillstreak();
              }}
              className={`min-h-[44px] px-2.5 py-1.5 border rounded-sm text-center transition-colors ${
                hud.killstreakReady
                  ? 'bg-amber-500/95 border-amber-300 text-stone-950 cursor-pointer'
                  : 'bg-[#101418]/85 border-stone-700/80 text-stone-400'
              }`}
            >
              <div className="text-[10px] font-semibold">DRON [E]</div>
              <div className="font-mono-num font-bold text-xs leading-tight">
                {hud.killstreakReady
                  ? 'HAZIR'
                  : `${hud.killstreakProgress}/${hud.killstreakThreshold}`}
              </div>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="flashbang-btn"
              disabled={hud.flashbangs <= 0}
              onClick={(e) => {
                e.currentTarget.blur();
                onThrowFlashbang();
              }}
              className="min-h-[44px] px-2.5 py-1.5 bg-[#101418]/85 border border-stone-700/80 hover:border-sky-400 disabled:opacity-50 rounded-sm text-center cursor-pointer"
            >
              <div className="text-[10px] font-semibold text-stone-400">FLASH [X]</div>
              <div className="font-mono-num font-bold text-sm text-sky-300 leading-tight">
                {hud.flashbangs}
              </div>
            </button>

            <button
              type="button"
              tabIndex={-1}
              disabled={hud.grenades <= 0}
              onClick={(e) => {
                e.currentTarget.blur();
                onGrenade();
              }}
              className="min-h-[44px] px-2.5 py-1.5 bg-[#101418]/85 border border-stone-700/80 hover:border-amber-400 disabled:opacity-50 rounded-sm text-center cursor-pointer"
            >
              <div className="text-[10px] font-semibold text-stone-400">QUMBARA [G]</div>
              <div className="font-mono-num font-bold text-sm text-amber-400 leading-tight">
                {hud.grenades}
              </div>
            </button>
          </>
        )}
      </div>

      {/* MOBILE / TOUCH DUAL-THUMB CONTROLS */}
      {showTouchControls && (
        <>
          {/* Left-side Armor Plate + UAV + Heavy Drone triggers above Joystick */}
          <div className="absolute bottom-[202px] left-4 sm:bottom-[180px] sm:left-8 flex flex-col gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              data-testid="armor-plate-btn-mobile"
              disabled={!plateReady}
              onPointerDown={(e) => {
                e.stopPropagation();
                onUseArmorPlate();
              }}
              aria-label="Zireh lövhəsi tax"
              className={`min-h-[38px] px-2.5 py-1 border rounded-sm flex items-center gap-1.5 transition-colors ${
                plateReady
                  ? 'bg-sky-500 border-stone-100 text-stone-950 shadow-md'
                  : 'bg-[#101418]/80 border-stone-700/80 text-stone-400 opacity-75'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span className="font-display font-bold text-[11px] tracking-wider">
                LÖVHƏ {hud.armorPlates}/{hud.maxArmorPlates}
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="uav-btn-mobile"
              disabled={!hud.uavReady}
              onPointerDown={(e) => {
                e.stopPropagation();
                onTriggerUav();
              }}
              aria-label="UAV Kəşfiyyat"
              className={`min-h-[38px] px-2.5 py-1 border rounded-sm flex items-center gap-1.5 transition-colors ${
                uavActive || hud.uavReady
                  ? 'bg-emerald-500 border-stone-100 text-stone-950 shadow-md'
                  : 'bg-[#101418]/80 border-stone-700/80 text-stone-300 opacity-80'
              }`}
            >
              <Radar className="w-3.5 h-3.5" />
              <span className="font-display font-bold text-[11px] tracking-wider">
                {uavActive
                  ? `UAV ${Math.ceil(hud.uavActiveTimer)}s`
                  : hud.uavReady
                    ? 'UAV HAZIR'
                    : `UAV ${Math.min(hud.uavThreshold, hud.killstreakProgress)}/${hud.uavThreshold}`}
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              disabled={!hud.killstreakReady}
              onPointerDown={(e) => {
                e.stopPropagation();
                onKillstreak();
              }}
              aria-label="Dron zərbəsi"
              className={`min-h-[40px] px-2.5 py-1 border rounded-sm flex items-center gap-1.5 transition-colors ${
                hud.killstreakReady
                  ? 'bg-amber-500 border-stone-100 text-stone-950 shadow-lg'
                  : 'bg-[#101418]/80 border-stone-700/80 text-stone-300 opacity-80'
              }`}
            >
              <Plane className="w-3.5 h-3.5" />
              <span className="font-display font-bold text-[11px] tracking-wider">
                {hud.killstreakReady
                  ? 'DRON HAZIR'
                  : `DRON ${hud.killstreakProgress}/${hud.killstreakThreshold}`}
              </span>
            </button>
          </div>

          {/* Left Thumb Virtual Analog Joystick */}
          <div
            ref={joyRef}
            data-testid="virtual-joystick"
            className={`absolute bottom-20 left-4 sm:bottom-10 sm:left-8 w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-[#101418]/65 border-2 pointer-events-auto touch-none flex items-center justify-center transition-colors ${
              hud.isSprinting ? 'border-amber-400' : 'border-stone-500/60'
            }`}
            onPointerDown={(e) => {
              if (joyPointerId.current !== null) return;
              joyPointerId.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
              updateJoystick(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (joyPointerId.current !== e.pointerId) return;
              updateJoystick(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (joyPointerId.current === e.pointerId) resetJoystick();
            }}
            onPointerCancel={(e) => {
              if (joyPointerId.current === e.pointerId) resetJoystick();
            }}
          >
            {hud.isSprinting && (
              <span className="absolute top-1.5 text-[9px] font-display font-bold tracking-wider text-amber-300 pointer-events-none">
                QAÇIŞ
              </span>
            )}
            <div
              className="w-12 h-12 rounded-full bg-amber-500/85 border-2 border-stone-100/80 shadow-md pointer-events-none"
              style={{
                transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
              }}
            />
          </div>

          {/* Right Thumb Ergonomic Combat Trigger Cluster */}
          <div className="absolute bottom-20 right-4 sm:bottom-10 sm:right-8 flex flex-col items-end gap-2.5 pointer-events-none">
            {/* Upper quick actions: Slide, Jump, Reload, Flashbang, Grenade */}
            <div className="flex items-center gap-1 sm:gap-1.5 pointer-events-auto">
              <button
                type="button"
                tabIndex={-1}
                disabled={hud.slideCooldownPct < 1}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSlide();
                }}
                aria-label="Sürüş"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#101418]/85 border border-stone-500/80 text-stone-100 disabled:opacity-45 font-display font-bold text-[9px] sm:text-[10px] active:scale-95 transition-transform flex items-center justify-center"
              >
                SÜRÜŞ
              </button>

              <button
                type="button"
                tabIndex={-1}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onJump();
                }}
                aria-label="Tullan"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#101418]/85 border border-stone-500/80 text-stone-100 font-display font-bold text-[9px] sm:text-[10px] active:scale-95 transition-transform flex items-center justify-center"
              >
                TULLAN
              </button>

              <button
                type="button"
                tabIndex={-1}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onReload();
                }}
                aria-label="Doldur"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#101418]/85 border border-stone-500/80 text-stone-100 active:scale-95 transition-transform flex items-center justify-center"
              >
                <RotateCw className="w-4 h-4" />
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="flashbang-btn-mobile"
                disabled={hud.flashbangs <= 0}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onThrowFlashbang();
                }}
                aria-label="Flashbang at"
                className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#101418]/85 border border-stone-500/80 text-sky-300 disabled:opacity-40 active:scale-95 transition-transform flex items-center justify-center"
              >
                <Sparkles className="w-4 h-4" />
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-sky-400 text-stone-950 font-mono-num font-bold text-[10px] flex items-center justify-center">
                  {hud.flashbangs}
                </span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                disabled={hud.grenades <= 0}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onGrenade();
                }}
                aria-label="Qumbara at"
                className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#101418]/85 border border-stone-500/80 text-amber-400 disabled:opacity-40 active:scale-95 transition-transform flex items-center justify-center"
              >
                <Flame className="w-4 h-4" />
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-stone-950 font-mono-num font-bold text-[10px] flex items-center justify-center">
                  {hud.grenades}
                </span>
              </button>
            </div>

            {/* Primary Thumb Triggers: ADS + FIRE */}
            <div className="flex items-center gap-3 pointer-events-auto">
              <button
                type="button"
                tabIndex={-1}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onToggleAds();
                }}
                aria-label="Nişangah"
                className={`w-14 h-14 rounded-full border-2 font-display font-bold text-xs active:scale-95 transition-transform flex flex-col items-center justify-center ${
                  hud.isAds
                    ? 'bg-amber-500 border-stone-100 text-stone-950'
                    : 'bg-[#101418]/85 border-stone-400/80 text-stone-100'
                }`}
              >
                <Crosshair className="w-5 h-5" />
                <span className="text-[9px] mt-0.5">NİŞAN</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="touch-fire-btn"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onFireHeld(true);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  onFireHeld(false);
                }}
                onPointerCancel={() => onFireHeld(false)}
                aria-label="Atəş et"
                className="w-[72px] h-[72px] rounded-full bg-red-600/90 active:bg-red-500 border-2 border-amber-300 text-white font-display font-bold text-xs shadow-lg active:scale-95 transition-transform flex flex-col items-center justify-center touch-none"
              >
                <svg viewBox="0 0 24 24" className="w-6 h-6 fill-current">
                  <path d="M12 2L14.8 8.2L14.8 18L9.2 18L9.2 8.2Z M9.2 19.5L14.8 19.5L14.8 22L9.2 22Z" />
                </svg>
                <span className="text-[10px] tracking-wider mt-0.5">ATƏŞ</span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
