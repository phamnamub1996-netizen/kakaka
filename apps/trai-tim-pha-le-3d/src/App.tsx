import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { GameHud } from './components/GameHud';
import { SvgLayerStudio } from './components/SvgLayerStudio';
import { HeartSceneManager } from './three/HeartSceneManager';
import {
  BurstMode,
  GamePhase,
  GameStats,
  HeartThemeId,
  PRESET_MESSAGES,
  SvgLayerItem,
} from './types/game';
import { DEFAULT_SVG_LAYERS } from './utils/svgBuilder';

const INITIAL_STATS: GameStats = {
  explosions: 0,
  particlesBurst: 0,
  shimmerScore: 0,
  combo: 0,
  chargeProgress: 0,
  isExploded: false,
  reformCountdown: 0,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<HeartSceneManager | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [stats, setStats] = useState<GameStats>(INITIAL_STATS);
  const [themeId, setThemeId] = useState<HeartThemeId>('ruby');
  const [burstMode, setBurstMode] = useState<BurstMode>('instant');
  const [muted, setMuted] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [hoveredHeart, setHoveredHeart] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);

  const [presetIndex, setPresetIndex] = useState(0);
  const [messageText, setMessageText] = useState(PRESET_MESSAGES[0]);
  const [subtitleText, setSubtitleText] = useState('NHỊP ĐẬP PHA LÊ 3D');
  const [svgLayers, setSvgLayers] = useState<SvgLayerItem[]>(DEFAULT_SVG_LAYERS);

  // Isolated Three.js scene mount — never recreated on React UI state changes
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const manager = new HeartSceneManager(mountEl, {
      onStatsChange: (nextStats) => setStats(nextStats),
      onExplode: () => {},
      onHoverHeartChange: (hovered) => setHoveredHeart(hovered),
    });
    sceneRef.current = manager;

    return () => {
      manager.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Sync phase and settings into Three.js manager
  useEffect(() => {
    sceneRef.current?.setPhase(phase);
  }, [phase]);

  const handleSelectTheme = useCallback((id: HeartThemeId) => {
    setThemeId(id);
    sceneRef.current?.setTheme(id);
  }, []);

  const handleSelectBurstMode = useCallback((mode: BurstMode) => {
    setBurstMode(mode);
    sceneRef.current?.setBurstMode(mode);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const handleStartGame = useCallback(() => {
    setPhase('playing');
  }, []);

  const handlePauseGame = useCallback(() => {
    setPhase((prev) => (prev === 'playing' ? 'paused' : prev));
  }, []);

  const handleResumeGame = useCallback(() => {
    setPhase('playing');
  }, []);

  const handleRestartGame = useCallback(() => {
    sceneRef.current?.resetSession();
    setPhase('playing');
  }, []);

  const handleReformHeart = useCallback(() => {
    sceneRef.current?.reformHeart();
  }, []);

  const handleCyclePresetMessage = useCallback(() => {
    setPresetIndex((prev) => {
      const next = (prev + 1) % PRESET_MESSAGES.length;
      setMessageText(PRESET_MESSAGES[next]);
      return next;
    });
  }, []);

  // Keyboard shortcuts: Enter/Space to start or explode/reform, Esc to pause/close studio, H to toggle dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if (e.key === 'Escape') {
        if (studioOpen) {
          setStudioOpen(false);
          return;
        }
        setPhase((prev) => {
          if (prev === 'playing') return 'paused';
          if (prev === 'paused') return 'playing';
          return prev;
        });
        return;
      }

      if (isTyping || studioOpen) return;

      if (e.key === ' ' || e.key === 'Enter') {
        if (phase === 'title') {
          e.preventDefault();
          setPhase('playing');
          return;
        }
        if (phase === 'playing' && e.key === ' ') {
          e.preventDefault();
          sceneRef.current?.triggerSpaceAction();
        }
      } else if (e.key.toLowerCase() === 'h' && phase === 'playing') {
        setDockCollapsed((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, studioOpen]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#0d050c]">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Khung cảnh 3D Trái Tim Pha Lê"
      />

      {/* Game Shell HUD Overlay */}
      <GameHud
        phase={phase}
        stats={stats}
        themeId={themeId}
        burstMode={burstMode}
        muted={muted}
        dockCollapsed={dockCollapsed}
        hoveredHeart={hoveredHeart}
        messageText={messageText}
        subtitleText={subtitleText}
        svgLayers={svgLayers}
        onStartGame={handleStartGame}
        onResumeGame={handleResumeGame}
        onPauseGame={handlePauseGame}
        onRestartGame={handleRestartGame}
        onReformHeart={handleReformHeart}
        onSelectTheme={handleSelectTheme}
        onSelectBurstMode={handleSelectBurstMode}
        onToggleMute={handleToggleMute}
        onToggleDock={() => setDockCollapsed((p) => !p)}
        onOpenLayerStudio={() => setStudioOpen(true)}
        onMessageChange={setMessageText}
        onCyclePresetMessage={handleCyclePresetMessage}
      />

      {/* Editable SVG Layers Studio Modal */}
      <SvgLayerStudio
        open={studioOpen}
        onClose={() => setStudioOpen(false)}
        layers={svgLayers}
        onLayersChange={setSvgLayers}
        messageText={messageText}
        onMessageChange={setMessageText}
        subtitleText={subtitleText}
        onSubtitleChange={setSubtitleText}
      />
    </main>
  );
}
