import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import {
  BurstMode,
  GamePhase,
  GameStats,
  HEART_THEMES,
  HeartThemeId,
  PRESET_MESSAGES,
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
  onMessageChange: (msg: string) => void;
  onCyclePresetMessage: () => void;
}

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
  onMessageChange,
  onCyclePresetMessage,
}) => {
  const activeTheme = HEART_THEMES[themeId];
  const burstSvg = stats.isExploded
    ? buildSanitizedLayeredSvg(svgLayers, messageText, subtitleText, false)
    : '';

  if (phase === 'title') {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10">
        {/* Top brand lockup over calm negative space */}
        <div className="flex flex-col items-center pt-2 sm:pt-4 text-center">
          <svg
            viewBox="0 0 420 118"
            className="w-[300px] sm:w-[400px] h-auto"
            aria-label="Trái Tim Pha Lê"
          >
            <defs>
              <linearGradient id="titleGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#fda4af" />
                <stop offset="50%" stopColor="#fff1f2" />
                <stop offset="100%" stopColor="#fde047" />
              </linearGradient>
            </defs>
            <path
              d="M210,36 C210,36 196,26 196,17 C196,12 200,8 205,8 C207.8,8 209.5,9.6 210,11.5 C210.5,9.6 212.2,8 215,8 C220,8 224,12 224,17 C224,26 210,36 210,36 Z"
              fill="none"
              stroke="#fda4af"
              strokeWidth="1.6"
            />
            <line x1="86" y1="22" x2="178" y2="22" stroke="#fda4af" strokeOpacity="0.45" strokeWidth="1" />
            <line x1="242" y1="22" x2="334" y2="22" stroke="#fda4af" strokeOpacity="0.45" strokeWidth="1" />
            <text
              x="210"
              y="74"
              textAnchor="middle"
              fill="url(#titleGrad)"
              fontFamily="'Cormorant Garamond', Georgia, serif"
              fontSize="40"
              fontWeight="700"
              letterSpacing="1"
            >
              Trái Tim Pha Lê
            </text>
            <text
              x="210"
              y="100"
              textAnchor="middle"
              fill="#fbcfe8"
              fillOpacity="0.75"
              fontFamily="'Be Vietnam Pro', sans-serif"
              fontSize="11"
              fontWeight="600"
              letterSpacing="4"
            >
              CHẠM ĐỂ BÙNG NỔ ÁNH SÁNG
            </text>
          </svg>
        </div>

        {/* Bottom Start CTA + single control hint line */}
        <div className="flex flex-col items-center gap-4 pb-4">
          <button
            type="button"
            onClick={onStartGame}
            className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-rose-200/40 bg-rose-500 px-8 py-3.5 text-base font-semibold text-white shadow-lg shadow-rose-950/60 hover:bg-rose-400 active:scale-[0.98] transition-transform cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Bắt đầu
          </button>
          <p className="text-xs sm:text-sm text-rose-100/75 tracking-wide text-center">
            Chạm vào trái tim để phát nổ · Kéo để xoay 3D · Space Nổ / Tái tạo · Esc Tạm dừng
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-5">
      {/* Top Perimeter HUD */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left Stats Cluster */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-xl border border-rose-300/20 bg-[#180914]/92 px-3.5 py-2 text-xs text-rose-100 shadow-lg">
          <div className="flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: activeTheme.badgeColor }}
            />
            <span className="text-rose-200/75">Lần nổ</span>
            <span className="font-semibold text-white tabular-nums">{stats.explosions}</span>
          </div>
          <span className="text-rose-300/25">|</span>
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span className="text-rose-200/75">Hạt sáng</span>
            <span className="font-semibold text-white tabular-nums">{stats.particlesBurst}</span>
          </div>
          <span className="text-rose-300/25">|</span>
          <div className="flex items-center gap-1.5">
            <span className="text-rose-200/75">Điểm</span>
            <span className="font-semibold text-amber-300 tabular-nums">{stats.shimmerScore}</span>
          </div>
          {burstMode === 'charge' && !stats.isExploded && (
            <>
              <span className="text-rose-300/25">|</span>
              <div className="flex items-center gap-1.5">
                <span className="text-rose-200/75">Nạp</span>
                <div className="h-1.5 w-16 rounded-full bg-rose-950 overflow-hidden">
                  <div
                    className="h-full bg-amber-300 transition-all duration-150"
                    style={{ width: `${Math.round(stats.chargeProgress * 100)}%` }}
                  />
                </div>
              </div>
            </>
          )}
        </div>

        {/* Top-Right Compact Action Cluster */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenLayerStudio}
            className="flex items-center gap-1.5 rounded-xl border border-rose-300/20 bg-[#180914]/92 px-3 py-2 text-xs font-medium text-rose-100 hover:bg-[#2a1023] transition-colors cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-rose-300" />
            <span className="hidden sm:inline">Lớp SVG</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            className="rounded-xl border border-rose-300/20 bg-[#180914]/92 p-2 text-rose-100 hover:bg-[#2a1023] transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-300/70" /> : <Volume2 className="w-4 h-4 text-rose-200" />}
          </button>
          <button
            type="button"
            onClick={onPauseGame}
            aria-label="Tạm dừng"
            className="rounded-xl border border-rose-300/20 bg-[#180914]/92 p-2 text-rose-100 hover:bg-[#2a1023] transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4 text-rose-200" />
          </button>
        </div>
      </div>

      {/* Center Interactive Feedback: Prompt when intact, Celebratory Message + SVG Layers when exploded */}
      <div className="flex flex-col items-center justify-center my-auto px-4">
        {!stats.isExploded && hoveredHeart && (
          <div className="rounded-full border border-rose-200/30 bg-[#1a0a16]/90 px-4 py-1.5 text-xs font-medium text-rose-100 shadow-md">
            {burstMode === 'instant'
              ? 'Ấn chạm để phát nổ!'
              : `Chạm để nạp năng lượng (${Math.round(stats.chargeProgress * 5)}/5)`}
          </div>
        )}

        {stats.isExploded && (
          <div className="animate-message-reveal flex flex-col items-center text-center max-w-xl w-full">
            {/* Layered Sanitized SVG Crest + Message */}
            <div
              className="w-full max-w-[560px] drop-shadow-[0_4px_24px_rgba(244,63,94,0.45)]"
              dangerouslySetInnerHTML={{ __html: burstSvg }}
            />

            <div className="pointer-events-auto mt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onReformHeart}
                className="flex items-center gap-2 rounded-full border border-rose-200/35 bg-rose-500 px-5 py-2 text-xs sm:text-sm font-semibold text-white shadow-lg hover:bg-rose-400 active:scale-[0.98] transition-all cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Tái Tạo Trái Tim ({stats.reformCountdown}s)
              </button>
              <button
                type="button"
                onClick={onOpenLayerStudio}
                className="flex items-center gap-1.5 rounded-full border border-rose-300/25 bg-[#1b0917]/92 px-4 py-2 text-xs font-medium text-rose-100 hover:bg-[#2c1125] transition-colors cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5 text-amber-300" />
                Tùy chỉnh chữ &amp; lớp
              </button>
            </div>
            <p className="mt-2 text-[11px] text-rose-200/75">
              Di chuột qua các hạt lấp lánh để thu thập điểm ánh sáng
            </p>
          </div>
        )}
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div className="flex flex-col items-center">
        <button
          type="button"
          onClick={onToggleDock}
          className="pointer-events-auto flex items-center gap-1.5 rounded-t-xl border border-b-0 border-rose-300/20 bg-[#180914]/94 px-3.5 py-1 text-[11px] font-medium text-rose-200/90 hover:text-white transition-colors cursor-pointer"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              Hiện điều khiển (H)
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              Ẩn điều khiển (H)
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full max-w-[920px] rounded-2xl border border-rose-300/20 bg-[#160813]/94 px-4 py-3 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Burst Mode Toggle */}
              <div className="flex items-center gap-1.5 rounded-lg bg-[#0d040b] p-1 border border-rose-300/15">
                <button
                  type="button"
                  onClick={() => onSelectBurstMode('instant')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    burstMode === 'instant'
                      ? 'bg-rose-500 text-white'
                      : 'text-rose-200/75 hover:text-white'
                  }`}
                >
                  Chạm là nổ
                </button>
                <button
                  type="button"
                  onClick={() => onSelectBurstMode('charge')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    burstMode === 'charge'
                      ? 'bg-rose-500 text-white'
                      : 'text-rose-200/75 hover:text-white'
                  }`}
                >
                  Tích 5 nhịp
                </button>
              </div>

              {/* Crystal Material Finishes */}
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-rose-200/70 hidden sm:inline">Chất liệu:</span>
                {(Object.keys(HEART_THEMES) as HeartThemeId[]).map((id) => {
                  const t = HEART_THEMES[id];
                  const selected = id === themeId;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectTheme(id)}
                      title={t.name}
                      className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium border transition-colors cursor-pointer ${
                        selected
                          ? 'border-rose-200/60 bg-rose-500/25 text-white'
                          : 'border-rose-300/15 bg-[#0e040c] text-rose-200/75 hover:text-white'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: t.badgeColor }}
                      />
                      <span className="hidden md:inline">{t.name}</span>
                    </button>
                  );
                })}
              </div>

              {/* Message Input & Preset Switcher */}
              <div className="flex items-center gap-2 flex-1 min-w-[220px] max-w-sm">
                <input
                  type="text"
                  value={messageText}
                  onChange={(e) => onMessageChange(e.target.value)}
                  maxLength={64}
                  placeholder={PRESET_MESSAGES[0]}
                  aria-label="Dòng chữ hiển thị khi trái tim nổ"
                  className="w-full rounded-lg border border-rose-300/20 bg-[#0d040b] px-3 py-1.5 text-xs text-rose-50 placeholder-rose-300/40 focus:border-rose-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={onCyclePresetMessage}
                  title="Đổi lời nhắn mẫu"
                  className="shrink-0 rounded-lg border border-rose-300/20 bg-[#230c1e] px-2.5 py-1.5 text-xs font-medium text-rose-200 hover:bg-[#32122b] transition-colors cursor-pointer"
                >
                  Đổi chữ
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Pause Modal */}
      {phase === 'paused' && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#090308]/85 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-rose-300/25 bg-[#180914] p-6 text-center shadow-2xl">
            <h2 className="font-display-serif text-3xl font-bold text-rose-100">
              Tạm Dừng
            </h2>
            <p className="mt-1 text-xs text-rose-200/75">
              Đã phát nổ {stats.explosions} lần · {stats.shimmerScore} điểm ánh sáng
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResumeGame}
                className="w-full rounded-xl bg-rose-500 py-2.5 text-sm font-semibold text-white hover:bg-rose-400 transition-colors cursor-pointer"
              >
                Tiếp tục chơi
              </button>
              <button
                type="button"
                onClick={onOpenLayerStudio}
                className="w-full rounded-xl border border-rose-300/25 bg-[#230c1e] py-2.5 text-sm font-medium text-rose-100 hover:bg-[#32122b] transition-colors cursor-pointer"
              >
                Chỉnh sửa lớp SVG
              </button>
              <button
                type="button"
                onClick={onRestartGame}
                className="w-full rounded-xl border border-rose-300/15 bg-transparent py-2.5 text-sm font-medium text-rose-200/80 hover:bg-rose-950/50 transition-colors cursor-pointer"
              >
                Chơi lại từ đầu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
