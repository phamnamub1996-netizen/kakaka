import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  Pause,
  PenLine,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  BurstMode,
  GamePhase,
  GameStats,
  HEART_THEMES,
  HeartThemeId,
  SvgLayerItem,
} from '../types/game';
import { buildSanitizedLayeredSvg } from '../utils/svgBuilder';

interface GameHudProps {
  phase: GamePhase;
  stats: GameStats;
  themeId: HeartThemeId;
  burstMode: BurstMode;
  muted: boolean;
  dockCollapsed: boolean;
  hoveredHeart: boolean;
  messageText: string;
  subtitleText: string;
  svgLayers: SvgLayerItem[];
  onStartGame: () => void;
  onResumeGame: () => void;
  onPauseGame: () => void;
  onRestartGame: () => void;
  onReformHeart: () => void;
  onSelectTheme: (id: HeartThemeId) => void;
  onSelectBurstMode: (mode: BurstMode) => void;
  onToggleMute: () => void;
  onToggleDock: () => void;
  onOpenLayerStudio: () => void;
  onCyclePresetMessage: () => void;
}

const PANEL = 'border border-white/15 bg-[#12060e]/80 text-rose-50';
const GHOST_BUTTON = `${PANEL} flex items-center justify-center gap-2 rounded-full text-sm font-medium hover:bg-[#2a1222] transition-colors cursor-pointer`;
const PRIMARY_BUTTON =
  'flex h-12 items-center justify-center gap-2.5 rounded-full bg-rose-50 px-7 text-base font-semibold text-[#3b0a1c] hover:bg-white active:scale-[0.98] transition-transform cursor-pointer';

const BURST_MODES: { id: BurstMode; label: string }[] = [
  { id: 'instant', label: 'Chạm là nổ' },
  { id: 'charge', label: 'Tích 5 nhịp' },
];

export const GameHud: React.FC<GameHudProps> = ({
  phase,
  stats,
  themeId,
  burstMode,
  muted,
  dockCollapsed,
  hoveredHeart,
  messageText,
  subtitleText,
  svgLayers,
  onStartGame,
  onResumeGame,
  onPauseGame,
  onRestartGame,
  onReformHeart,
  onSelectTheme,
  onSelectBurstMode,
  onToggleMute,
  onToggleDock,
  onOpenLayerStudio,
  onCyclePresetMessage,
}) => {
  const activeTheme = HEART_THEMES[themeId];
  const chargedTaps = Math.round(stats.chargeProgress * 5);
  const burstSvg = stats.isExploded
    ? buildSanitizedLayeredSvg(svgLayers, messageText, subtitleText, false)
    : '';

  if (phase === 'title') {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-end bg-linear-to-t from-[#0a0308] via-[#0a0308]/75 via-25% to-transparent to-50% safe-frame short:bg-none">
        <div className="flex flex-col items-center pb-4 text-center short:my-auto short:ml-auto short:w-1/2 short:pb-0">
          <h1 className="font-display-serif text-[2.6rem] font-semibold leading-tight text-balance text-rose-50 max-[340px]:text-4xl sm:text-7xl short:text-5xl">
            Trái tim pha lê
          </h1>
          <p className="mt-1 max-w-md text-balance text-base text-rose-100/85">
            Chạm cho trái tim vỡ ra, bên trong có một bài thơ.
          </p>
          <button
            type="button"
            onClick={onStartGame}
            className={`${PRIMARY_BUTTON} pointer-events-auto mt-6 short:mt-4`}
          >
            <Play className="h-4 w-4 fill-current" />
            Bắt đầu
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 safe-frame flex flex-col justify-between sm:[--frame:1.25rem]">
      {/* Dark stage behind the poem so crystal shards never compete with the words */}
      {stats.isExploded && <div className="poem-stage absolute inset-0 -z-10" aria-hidden="true" />}

      <div className="flex items-start justify-between gap-2">
        <div className={`${PANEL} flex h-11 items-center gap-4 whitespace-nowrap max-[340px]:gap-2.5 max-[340px]:px-3 rounded-full px-4 text-sm`}>
          <span>
            Lần nổ <strong className="font-semibold tabular-nums">{stats.explosions}</strong>
          </span>
          <span>
            Điểm <strong className="font-semibold tabular-nums">{stats.shimmerScore}</strong>
          </span>
          {burstMode === 'charge' && !stats.isExploded && (
            <span
              className="h-1.5 w-14 overflow-hidden rounded-full bg-white/15"
              role="progressbar"
              aria-label="Nhịp đã tích"
              aria-valuemin={0}
              aria-valuemax={5}
              aria-valuenow={chargedTaps}
            >
              <span
                className="block h-full transition-all duration-150"
                style={{
                  width: `${chargedTaps * 20}%`,
                  backgroundColor: activeTheme.badgeColor,
                }}
              />
            </span>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            className={`${GHOST_BUTTON} h-11 w-11`}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onPauseGame}
            aria-label="Tạm dừng"
            className={`${GHOST_BUTTON} h-11 w-11`}
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="my-auto flex flex-col items-center justify-center">
        {!stats.isExploded && hoveredHeart && (
          <div className={`${PANEL} rounded-full px-4 py-2 text-sm font-medium`}>
            {burstMode === 'instant' ? 'Chạm để mở trái tim' : `Chạm thêm ${5 - chargedTaps} nhịp`}
          </div>
        )}

        {stats.isExploded && (
          <div className="flex w-full max-w-[640px] flex-col items-center">
            <div
              className="message-art poem-reveal w-full"
              dangerouslySetInnerHTML={{ __html: burstSvg }}
            />
            <div className="poem-actions pointer-events-auto mt-4 flex flex-wrap items-center justify-center gap-3 short:mt-1">
              <button type="button" onClick={onReformHeart} className={PRIMARY_BUTTON}>
                <RotateCcw className="h-4 w-4" />
                Ghép lại trái tim
              </button>
              <button
                type="button"
                onClick={onOpenLayerStudio}
                className={`${GHOST_BUTTON} h-12 px-5`}
              >
                <PenLine className="h-4 w-4" />
                Sửa lời thơ
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Controls step aside while the poem is on screen */}
      {!stats.isExploded && (
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={onToggleDock}
            aria-expanded={!dockCollapsed}
            className={`${GHOST_BUTTON} pointer-events-auto h-11 px-4`}
          >
            {dockCollapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            {dockCollapsed ? 'Tùy chỉnh' : 'Thu gọn'}
          </button>

          {!dockCollapsed && (
            <div
              className={`${PANEL} pointer-events-auto flex w-full max-w-[920px] flex-wrap items-center justify-center gap-x-6 gap-y-3 rounded-3xl px-4 py-3 short:gap-x-2 short:py-1.5 lg:justify-between`}
            >
              <div className="flex items-center gap-1" role="group" aria-label="Cách làm nổ">
                {BURST_MODES.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectBurstMode(id)}
                    aria-pressed={burstMode === id}
                    className={`h-10 rounded-full px-4 text-sm font-medium transition-colors cursor-pointer ${
                      burstMode === id
                        ? 'bg-rose-50 text-[#3b0a1c]'
                        : 'text-rose-50/80 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1" role="group" aria-label="Chất liệu">
                {(Object.keys(HEART_THEMES) as HeartThemeId[]).map((id) => {
                  const t = HEART_THEMES[id];
                  const selected = id === themeId;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectTheme(id)}
                      title={t.name}
                      aria-label={t.name}
                      aria-pressed={selected}
                      className="flex h-10 w-10 items-center justify-center rounded-full cursor-pointer"
                    >
                      <span
                        className={`h-6 w-6 rounded-full ${
                          selected ? 'ring-2 ring-rose-50 ring-offset-3 ring-offset-[#12060e]' : ''
                        }`}
                        style={{ backgroundColor: t.badgeColor }}
                      />
                    </button>
                  );
                })}
                <span className="ml-2 hidden w-28 text-sm text-rose-50/85 sm:inline short:hidden">
                  {activeTheme.name}
                </span>
              </div>

              <div className="flex min-w-0 max-w-full items-center gap-1">
                <button
                  type="button"
                  onClick={onOpenLayerStudio}
                  title="Sửa lời thơ"
                  className="flex h-10 min-w-0 items-center gap-2 rounded-full px-3 text-sm hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <PenLine className="h-4 w-4 shrink-0" />
                  <span className="max-w-[190px] truncate short:max-w-[84px]">
                    {messageText.trim().split('\n')[0] || 'Viết lời thơ'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onCyclePresetMessage}
                  className="h-10 shrink-0 rounded-full border border-white/20 px-4 text-sm font-medium hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Đổi lời
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {phase === 'paused' && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex overflow-y-auto bg-[#090308]/90 safe-frame">
          <div className="m-auto w-full max-w-xs text-center text-rose-50 short:max-w-xl">
            <h2 className="font-display-serif text-5xl font-semibold">Tạm dừng</h2>
            <div className="mt-7 flex flex-col gap-3 short:mt-4 short:flex-row short:justify-center">
              <button type="button" onClick={onResumeGame} className={PRIMARY_BUTTON}>
                Tiếp tục
              </button>
              <button
                type="button"
                onClick={onOpenLayerStudio}
                className={`${GHOST_BUTTON} h-12 px-5`}
              >
                Sửa lời thơ
              </button>
              <button
                type="button"
                onClick={onRestartGame}
                className="h-12 rounded-full text-sm font-medium text-rose-50/80 hover:text-white transition-colors cursor-pointer"
              >
                Chơi lại từ đầu
              </button>
            </div>
            <p className="mt-6 text-sm text-rose-50/75">
              Kéo để xoay trái tim, chụm hai ngón để phóng to.
              <span className="pointer-coarse:hidden">
                {' '}
                Phím cách để làm nổ hoặc ghép lại, H để mở tùy chỉnh.
              </span>
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
