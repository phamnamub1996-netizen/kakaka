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
    <div className="pointer-events-none fixed inset-0 z-20 flex h-dvh w-full flex-col justify-between overflow-hidden safe-frame">
      {/* Dark stage behind the poem so crystal shards never compete with the words */}
      {stats.isExploded && <div className="poem-stage absolute inset-0 -z-10" aria-hidden="true" />}

      {/* Hàng trên gọn 1 dòng */}
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div className={`${PANEL} flex h-9 min-w-0 items-center gap-3 whitespace-nowrap rounded-full px-3 text-[12px] sm:h-10 sm:text-sm`}>
          <span>
            Lần nổ <strong className="font-semibold tabular-nums">{stats.explosions}</strong>
          </span>
          <span>
            Điểm <strong className="font-semibold tabular-nums">{stats.shimmerScore}</strong>
          </span>
          {burstMode === 'charge' && !stats.isExploded && (
            <span
              className="h-1.5 w-11 overflow-hidden rounded-full bg-white/15"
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

        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            className={`${GHOST_BUTTON} h-9 w-9 sm:h-10 sm:w-10`}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onPauseGame}
            aria-label="Tạm dừng"
            className={`${GHOST_BUTTON} h-9 w-9 sm:h-10 sm:w-10`}
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Vùng giữa: trái tim 3D thông thoáng hoặc bài thơ khi vỡ ra */}
      <div className="my-auto flex min-h-0 flex-col items-center justify-center">
        {!stats.isExploded && hoveredHeart && (
          <div className={`${PANEL} rounded-full px-3.5 py-1.5 text-xs font-medium`}>
            {burstMode === 'instant' ? 'Chạm để mở trái tim' : `Chạm thêm ${5 - chargedTaps} nhịp`}
          </div>
        )}

        {stats.isExploded && (
          <div className="flex w-full max-w-[400px] flex-col items-center px-1">
            <div
              className="message-art poem-reveal w-full"
              dangerouslySetInnerHTML={{ __html: burstSvg }}
            />
            <div className="poem-actions pointer-events-auto mt-3 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onReformHeart}
                className="flex h-10 items-center justify-center gap-2 rounded-full bg-rose-50 px-5 text-sm font-semibold text-[#3b0a1c] transition-transform hover:bg-white active:scale-[0.98] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                <span>Ghép lại trái tim</span>
              </button>
              <button
                type="button"
                onClick={onOpenLayerStudio}
                className={`${GHOST_BUTTON} h-10 px-4 text-xs sm:text-sm`}
              >
                <PenLine className="h-3.5 w-3.5 shrink-0" />
                <span>Sửa lời thơ</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Thanh điều khiển gọn 1 màn hình phía dưới */}
      {!stats.isExploded && (
        <div className="flex w-full shrink-0 flex-col items-center gap-1.5">
          {stats.explosions === 0 && (
            <p className="rounded-full bg-[#12060e]/65 px-3 py-1 text-center text-[11px] text-rose-100/85">
              Chạm trái tim để mở bài thơ · Kéo để xoay 3D
            </p>
          )}

          <div className="flex w-full flex-col items-center gap-1">
            <button
              type="button"
              onClick={onToggleDock}
              aria-expanded={!dockCollapsed}
              className={`${GHOST_BUTTON} pointer-events-auto h-7 px-3 text-[11px]`}
            >
              {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              <span>{dockCollapsed ? 'Mở tùy chỉnh' : 'Thu gọn'}</span>
            </button>

            {!dockCollapsed && (
              <div
                className={`${PANEL} pointer-events-auto flex w-full flex-col gap-2 rounded-2xl px-2.5 py-2`}
              >
                {/* Hàng 1: Chế độ nổ + 4 màu pha lê */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex shrink-0 items-center gap-0.5 rounded-full bg-black/30 p-0.5" role="group" aria-label="Cách làm nổ">
                    {BURST_MODES.map(({ id, label }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSelectBurstMode(id)}
                        aria-pressed={burstMode === id}
                        className={`h-8 rounded-full px-2.5 text-[11.5px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                          burstMode === id
                            ? 'bg-rose-50 text-[#3b0a1c]'
                            : 'text-rose-50/80 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex shrink-0 items-center gap-1" role="group" aria-label="Chất liệu">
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
                          className="flex h-8 w-8 items-center justify-center rounded-full cursor-pointer"
                        >
                          <span
                            className={`h-5 w-5 rounded-full ${
                              selected ? 'ring-2 ring-rose-50 ring-offset-2 ring-offset-[#12060e]' : ''
                            }`}
                            style={{ backgroundColor: t.badgeColor }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Hàng 2: Sửa bài thơ + Đổi lời */}
                <div className="flex min-w-0 items-center justify-between gap-1.5 border-t border-white/10 pt-1.5">
                  <button
                    type="button"
                    onClick={onOpenLayerStudio}
                    title="Sửa lời thơ"
                    className="flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-full px-2 text-left text-[11.5px] hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <PenLine className="h-3.5 w-3.5 shrink-0 text-rose-200" />
                    <span className="min-w-0 flex-1 truncate">
                      {messageText.trim().split('\n')[0] || 'Viết lời thơ'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onCyclePresetMessage}
                    className="h-8 shrink-0 rounded-full border border-white/20 px-3 text-[11.5px] font-medium whitespace-nowrap hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    Đổi lời
                  </button>
                </div>
              </div>
            )}
          </div>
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
