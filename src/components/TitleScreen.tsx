import React from 'react';
import { Award, Crosshair, Lock, Play, Sliders, Volume2, VolumeX } from 'lucide-react';
import {
  DIFFICULTY_LIST,
  DIFFICULTY_SPECS,
  MAX_STORY_WAVES,
  PERK_SPECS,
  WEAPON_CAMOS,
  WEAPON_LIST,
  WEAPON_SPECS,
} from '../game/rules';
import type {
  AttachmentId,
  DifficultyId,
  PerkId,
  RankInfo,
  WeaponCamoId,
  WeaponId,
} from '../game/types';

interface TitleScreenProps {
  selectedWeapon: WeaponId;
  onSelectWeapon: (weapon: WeaponId) => void;
  selectedChapter: number;
  unlockedChapter: number;
  onSelectChapter: (chapter: number) => void;
  selectedDifficulty: DifficultyId;
  onSelectDifficulty: (difficulty: DifficultyId) => void;
  selectedPerk: PerkId;
  equippedAttachments: Record<WeaponId, AttachmentId[]>;
  equippedCamos: Record<WeaponId, WeaponCamoId>;
  rankInfo: RankInfo;
  onOpenArsenal: () => void;
  onStart: () => void;
  bestScore: number;
  muted: boolean;
  onToggleMute: () => void;
}

const CHAPTER_SHORT_NAMES = [
  'Qulaq Kəsmə',
  'Səssiz Sızma',
  'Zirehli Təzyiq',
  'Son Xəbərdarlıq',
  'Gecə Hücumu',
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedWeapon,
  onSelectWeapon,
  selectedChapter,
  unlockedChapter,
  onSelectChapter,
  selectedDifficulty,
  onSelectDifficulty,
  selectedPerk,
  equippedAttachments,
  equippedCamos,
  rankInfo,
  onOpenArsenal,
  onStart,
  bestScore,
  muted,
  onToggleMute,
}) => {
  const activeCamo = WEAPON_CAMOS[equippedCamos[selectedWeapon] ?? 'standard'];
  const activeAttCount = (equippedAttachments[selectedWeapon] ?? []).length;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Contrast scrims over 3D flyover leaving center-right world vista clear */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(11,13,16,0.9) 0%, rgba(11,13,16,0.58) 48%, rgba(11,13,16,0.12) 100%), linear-gradient(180deg, rgba(11,13,16,0.48) 0%, rgba(11,13,16,0) 28%, rgba(11,13,16,0.86) 100%)',
        }}
      />

      {/* Top minimal utility strip */}
      <div className="relative z-10 flex items-center justify-between px-4 pt-3 sm:px-8 sm:pt-5">
        <div className="flex items-center gap-2.5 text-xs tracking-wider text-stone-300 font-mono-num hud-stroke truncate">
          <span>QALA-04 · DƏMİR KÖLGƏ</span>
          {bestScore > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-400">REKORD {bestScore}</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'Səsi aç' : 'Səsi bağla'}
          className="pointer-events-auto min-w-[44px] min-h-[44px] flex items-center justify-center bg-[#14171c]/90 border border-stone-700/80 text-stone-200 hover:border-amber-500 hover:text-amber-400 transition-colors rounded-sm cursor-pointer shrink-0"
        >
          {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
      </div>

      {/* Main negative-space title lockup, rank, chapters, difficulty & 5-weapon selector */}
      <div className="relative z-10 px-4 sm:px-10 max-w-2xl my-auto">
        {/* Bespoke inline SVG tactical emblem & lockup */}
        <div className="mb-2 sm:mb-2.5">
          <svg
            viewBox="0 0 360 92"
            className="w-44 sm:w-64 h-auto overflow-visible"
            aria-label="IRON BREACH"
          >
            <g fill="none" stroke="#f59e0b" strokeWidth="2.2">
              <path d="M10 20 L28 8 L46 20 L46 54 L28 70 L10 54 Z" fill="rgba(20,23,28,0.85)" />
              <circle cx="28" cy="37" r="9" stroke="#f4f1ea" strokeWidth="2" />
              <line x1="28" y1="22" x2="28" y2="31" stroke="#f59e0b" />
              <line x1="28" y1="43" x2="28" y2="52" stroke="#f59e0b" />
              <line x1="13" y1="37" x2="22" y2="37" stroke="#f59e0b" />
              <line x1="34" y1="37" x2="43" y2="37" stroke="#f59e0b" />
            </g>
            <text
              x="62"
              y="43"
              fill="#f4f1ea"
              fontFamily="'Chakra Petch', sans-serif"
              fontWeight="700"
              fontSize="37"
              letterSpacing="2"
            >
              IRON BREACH
            </text>
            <line x1="62" y1="53" x2="316" y2="53" stroke="#f59e0b" strokeWidth="2" />
            <text
              x="62"
              y="72"
              fill="#d6d3d1"
              fontFamily="'Plus Jakarta Sans', sans-serif"
              fontWeight="600"
              fontSize="12"
              letterSpacing="2.8"
            >
              ƏMƏLİYYAT: DƏMİR KÖLGƏ
            </text>
          </svg>
        </div>

        {/* Rank & XP slim progress strip */}
        <div
          data-testid="title-rank-bar"
          className="mb-2.5 sm:mb-3 max-w-md bg-[#12161b]/88 border border-stone-700/80 px-2.5 py-1.5 rounded-sm"
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num">
            <span className="flex items-center gap-1.5 text-stone-100 font-semibold">
              <Award className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>
                RÜTBƏ {rankInfo.level} · {rankInfo.title.toUpperCase()}
              </span>
            </span>
            <span className="text-amber-300 font-semibold">{rankInfo.xp} XP</span>
          </div>
          <div className="h-1 bg-stone-800 mt-1 overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-all duration-200"
              style={{ width: `${rankInfo.progressPct}%` }}
            />
          </div>
        </div>

        {/* Story Chapter Selector (Fəsil 1-5) */}
        <div className="mb-2.5 sm:mb-3 pointer-events-auto">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[11px] font-semibold tracking-wider text-stone-400 hud-stroke">
              HEKAYƏ KAMPANİYASI · FƏSİL SEÇİMİ
            </span>
            <span className="text-[11px] font-mono-num text-amber-400/90 hud-stroke">
              {unlockedChapter}/{MAX_STORY_WAVES} AÇIQ
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {CHAPTER_SHORT_NAMES.map((name, idx) => {
              const ch = idx + 1;
              const unlocked = ch <= unlockedChapter;
              const active = selectedChapter === ch;
              return (
                <button
                  key={ch}
                  type="button"
                  data-chapter={ch}
                  disabled={!unlocked}
                  aria-pressed={active}
                  onClick={() => unlocked && onSelectChapter(ch)}
                  className={`px-1.5 py-1.5 border rounded-sm text-center min-h-[40px] transition-colors ${
                    active
                      ? 'bg-[#1a1f26]/95 border-amber-500 text-stone-100 cursor-pointer'
                      : unlocked
                        ? 'bg-[#121519]/88 border-stone-700/80 text-stone-300 hover:border-stone-500 cursor-pointer'
                        : 'bg-[#0e1014]/80 border-stone-800/80 text-stone-500 opacity-65 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1 text-[10px] font-mono-num font-bold">
                    {!unlocked && <Lock className="w-2.5 h-2.5 shrink-0" />}
                    <span className={active ? 'text-amber-400' : ''}>F0{ch}</span>
                  </div>
                  <div className="text-[9px] leading-tight truncate mt-0.5 text-stone-400">
                    {name}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Difficulty Selector */}
        <div className="mb-2.5 sm:mb-3 pointer-events-auto">
          <div className="text-[11px] font-semibold tracking-wider text-stone-400 mb-1 hud-stroke">
            ÇƏTİNLİK SƏVİYYƏSİ
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {DIFFICULTY_LIST.map((diffId) => {
              const spec = DIFFICULTY_SPECS[diffId];
              const active = selectedDifficulty === diffId;
              return (
                <button
                  key={diffId}
                  type="button"
                  data-difficulty={diffId}
                  aria-pressed={active}
                  onClick={() => onSelectDifficulty(diffId)}
                  className={`px-2 py-1.5 border rounded-sm text-left min-h-[42px] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1a1f26]/95 border-amber-500 text-stone-100'
                      : 'bg-[#121519]/85 border-stone-700/75 text-stone-300 hover:border-stone-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-display font-bold text-xs sm:text-sm">
                      {spec.name}
                    </span>
                    <span className="text-[10px] font-mono-num text-amber-400 font-semibold">
                      {spec.xpMult}x XP
                    </span>
                  </div>
                  <div className="text-[9px] text-stone-400 truncate">
                    {spec.minimalHud ? 'Minimal HUD' : `Zərər ${Math.round(spec.enemyDamageScale * 100)}%`}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 5-Weapon Loadout Selector */}
        <div className="mb-2.5 sm:mb-3 pointer-events-auto">
          <div className="text-[11px] font-semibold tracking-wider text-stone-400 mb-1 hud-stroke">
            ƏSAS SİLAH SEÇİMİ (5 SİLAH)
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
            {WEAPON_LIST.map((id) => {
              const spec = WEAPON_SPECS[id];
              const active = selectedWeapon === id;
              const camoId = equippedCamos[id] ?? 'standard';
              const camo = WEAPON_CAMOS[camoId];
              const attCount = (equippedAttachments[id] ?? []).length;
              return (
                <button
                  key={id}
                  type="button"
                  data-weapon={id}
                  aria-pressed={active}
                  onClick={() => onSelectWeapon(id)}
                  className={`text-left px-2 py-1.5 border transition-colors rounded-sm min-h-[46px] cursor-pointer ${
                    active
                      ? 'bg-[#1a1f26]/95 border-amber-500 text-stone-100'
                      : 'bg-[#121519]/85 border-stone-700/75 text-stone-300 hover:border-stone-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-display font-bold text-xs whitespace-nowrap truncate">
                      {spec.name.split(' ')[0]}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs border border-stone-400/60 shrink-0"
                        style={{
                          background: `linear-gradient(135deg, ${camo.swatchHex} 50%, ${camo.accentHex} 50%)`,
                        }}
                        title={camo.name}
                      />
                      <Crosshair
                        className={`w-3 h-3 shrink-0 ${active ? 'text-amber-400' : 'text-stone-500'}`}
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[9px] text-stone-400 mt-0.5">
                    <span className="truncate">{spec.role.split(' · ')[0]}</span>
                    {attCount > 0 && (
                      <span className="font-mono-num text-amber-400 font-bold shrink-0">
                        +{attCount}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-1.5 text-[11px] text-stone-300 hud-stroke truncate">
            <span>
              Perk: <strong className="text-sky-300">{PERK_SPECS[selectedPerk].shortName}</strong>
            </span>
            <span className="mx-1.5 text-stone-500">·</span>
            <span>
              Boya: <strong className="text-amber-300">{activeCamo.shortName}</strong>
            </span>
            <span className="mx-1.5 text-stone-500">·</span>
            <span>
              Əlavələr: <strong className="text-stone-100">{activeAttCount}/4</strong>
            </span>
          </div>
        </div>

        {/* Primary Action Row */}
        <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="inline-flex items-center justify-center gap-2.5 px-6 py-3 min-h-[48px] bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-stone-950 font-display font-bold text-sm sm:text-base tracking-wider rounded-sm transition-colors shadow-lg cursor-pointer"
          >
            <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
            <span>FƏSİL 0{selectedChapter} · BAŞLA</span>
          </button>

          <button
            type="button"
            data-testid="open-arsenal-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenArsenal();
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] bg-[#161b22]/95 hover:bg-[#1f2630] border border-stone-600 hover:border-amber-400 text-stone-100 font-display font-bold text-xs sm:text-sm tracking-wider rounded-sm transition-colors shadow-lg cursor-pointer"
          >
            <Sliders className="w-4 h-4 text-amber-400" />
            <span>CƏBBƏXANA & PERK</span>
          </button>
        </div>
      </div>

      {/* Bottom single-line flat control hint */}
      <div className="relative z-10 px-4 pb-3 sm:px-8 sm:pb-5">
        <p className="text-[11px] sm:text-sm text-stone-300/90 hud-stroke truncate">
          PC: WASD · Q Nişan · G Qumbara · X Flash · N NVG · U UAV · E Dron · V Zireh
        </p>
      </div>
    </div>
  );
};
