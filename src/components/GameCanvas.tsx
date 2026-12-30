import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Hand,
  Pause,
  Play,
  RotateCcw,
  Swords,
  ArrowUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { LoadedAssets } from '../game/assets';
import { NightlineEngine } from '../game/engine';
import { UnifiedInput, type TouchControlState } from '../game/input';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from '../game/levels';
import type { HudSnapshot, RunStats } from '../game/types';

interface GameCanvasProps {
  assets: LoadedAssets;
  startLevelIndex: number;
  muted: boolean;
  onToggleMute: () => void;
  onLevelComplete: (completedLevelIndex: number, stats: RunStats) => void;
  onExitToTitle: () => void;
}

const INITIAL_HUD: HudSnapshot = {
  levelIndex: 0,
  carNumber: 'Stop 00',
  levelName: 'Station Platform',
  hp: 3,
  maxHp: 3,
  objective: '',
  whisperText: '',
  interactPrompt: null,
  bossActive: false,
  bossHp: 18,
  bossMaxHp: 18,
  bossPhase: 1,
  braveHits: 0,
  elapsedSeconds: 0,
  playerDead: false,
  paused: false,
  gamepadConnected: false,
  transitioning: false,
  transitionTitle: '',
  transitionSubtitle: '',
};

export function GameCanvas({
  assets,
  startLevelIndex,
  muted,
  onToggleMute,
  onLevelComplete,
  onExitToTitle,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<NightlineEngine | null>(null);
  const inputRef = useRef<UnifiedInput | null>(null);
  const onLevelCompleteRef = useRef(onLevelComplete);
  onLevelCompleteRef.current = onLevelComplete;

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [showTouch, setShowTouch] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      window.innerWidth < 900
    );
  });

  // Update assets reference if images finish preloading mid-play
  useEffect(() => {
    engineRef.current?.setAssets(assets);
  }, [assets]);

  // Mount engine, unified input, and fixed-step requestAnimationFrame loop
  useEffect(() => {
    const input = new UnifiedInput();
    input.attach();
    inputRef.current = input;

    const engine = new NightlineEngine(
      assets,
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onLevelComplete: (completedIdx, stats) => {
          onLevelCompleteRef.current(completedIdx, stats);
        },
      },
      startLevelIndex
    );
    engineRef.current = engine;

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const snapshot = input.poll();
      engine.update(dt, snapshot, input.isGamepadConnected());

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        engine.render(ctx);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      input.detach();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startLevelIndex]);

  const bindTouch = (btn: keyof TouchControlState) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      inputRef.current?.setTouchButton(btn, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      inputRef.current?.setTouchButton(btn, false);
    },
    onPointerCancel: () => {
      inputRef.current?.setTouchButton(btn, false);
    },
    onLostPointerCapture: () => {
      inputRef.current?.setTouchButton(btn, false);
    },
  });

  return (
    <div className="relative flex h-[100dvh] w-full flex-col items-center justify-center overflow-hidden bg-[#060709] select-none">
      {/* 1280x720 scaling stage container */}
      <div className="relative aspect-video max-h-full w-full max-w-[calc(100dvh*16/9)] overflow-hidden bg-[#08090C] shadow-2xl">
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          className="block h-full w-full"
        />

        {/* Top HUD — clean unboxed typography & clear 3-hit health segments */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-4 bg-gradient-to-b from-[#06070A]/90 via-[#06070A]/55 to-transparent px-4 py-3 sm:px-6 sm:py-4">
          {/* Left: Health + Car indicator */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5" aria-label={`Health ${hud.hp} of ${hud.maxHp}`}>
                {Array.from({ length: hud.maxHp }).map((_, i) => (
                  <span
                    key={i}
                    className={`block h-3 w-7 border transition-colors duration-150 sm:w-9 ${
                      i < hud.hp
                        ? hud.hp === 1
                          ? 'border-[#FCA5A5] bg-[#DC2626]'
                          : 'border-[#E7C27D] bg-[#B91C1C]'
                        : 'border-[#EAE4D9]/20 bg-[#1A1614]/80'
                    }`}
                  />
                ))}
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-[#EAE4D9]">
                HP {hud.hp}/{hud.maxHp}
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs text-[#C8BEAE]">
              <span className="font-semibold text-[#D4A359]">{hud.carNumber}</span>
              <span aria-hidden="true">·</span>
              <span>{hud.levelName}</span>
            </div>
          </div>

          {/* Center: Objective or Boss Phase Health Bar */}
          <div className="hidden max-w-md flex-1 flex-col items-center text-center md:flex">
            {hud.bossActive ? (
              <div className="w-full max-w-sm">
                <div className="mb-1 flex items-center justify-between text-xs font-semibold text-[#F5EFE4]">
                  <span className="font-display tracking-wider">THE CREATURE</span>
                  <span className="font-mono-tabular text-[#F87171]">
                    Phase {hud.bossPhase}/3 · {hud.bossHp}/{hud.bossMaxHp}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden border border-[#DC2626]/50 bg-[#120D0D]">
                  <div
                    className="h-full bg-[#DC2626] transition-transform duration-150 origin-left"
                    style={{
                      transform: `scaleX(${Math.max(0, hud.bossHp / hud.bossMaxHp)})`,
                    }}
                  />
                </div>
              </div>
            ) : (
              <p className="text-xs font-medium tracking-wide text-[#DDD4C5]">{hud.objective}</p>
            )}
          </div>

          {/* Right: Real interactive controls */}
          <div className="pointer-events-auto flex items-center gap-2">
            {hud.gamepadConnected && (
              <span
                title="Controller connected"
                className="hidden items-center gap-1 text-xs text-[#D4A359] sm:inline-flex"
              >
                <Gamepad2 className="h-4 w-4" />
              </span>
            )}

            <button
              type="button"
              onClick={() => setShowTouch((v) => !v)}
              aria-label={showTouch ? 'Hide touch buttons' : 'Show touch buttons'}
              title={showTouch ? 'Hide touch buttons' : 'Show touch buttons'}
              className={`inline-flex h-9 w-9 items-center justify-center border transition-colors cursor-pointer ${
                showTouch
                  ? 'border-[#D4A359]/60 bg-[#261F1A]/90 text-[#F5E7CE]'
                  : 'border-[#EAE4D9]/20 bg-[#090B0E]/75 text-[#B9AFA0] hover:text-[#EAE4D9]'
              }`}
            >
              <Hand className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="inline-flex h-9 w-9 items-center justify-center border border-[#EAE4D9]/20 bg-[#090B0E]/75 text-[#EAE4D9] transition-colors hover:border-[#D4A359]/60 cursor-pointer"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => engineRef.current?.togglePause()}
              aria-label={hud.paused ? 'Resume game' : 'Pause game'}
              className="inline-flex h-9 w-9 items-center justify-center border border-[#EAE4D9]/20 bg-[#090B0E]/75 text-[#EAE4D9] transition-colors hover:border-[#D4A359]/60 cursor-pointer"
            >
              {hud.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile boss health bar (shown cleanly below top strip on narrow screens) */}
        {hud.bossActive && (
          <div className="pointer-events-none absolute inset-x-4 top-14 z-20 md:hidden">
            <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#F5EFE4]">
              <span className="font-display tracking-wider">THE CREATURE</span>
              <span className="font-mono-tabular text-[#F87171]">Phase {hud.bossPhase}/3</span>
            </div>
            <div className="h-2 w-full overflow-hidden border border-[#DC2626]/50 bg-[#120D0D]">
              <div
                className="h-full bg-[#DC2626] origin-left transition-transform duration-150"
                style={{ transform: `scaleX(${Math.max(0, hud.bossHp / hud.bossMaxHp)})` }}
              />
            </div>
          </div>
        )}

        {/* Story Whisper Subtitle */}
        {hud.whisperText && !hud.transitioning && !hud.playerDead && (
          <div className="pointer-events-none absolute inset-x-4 bottom-4 z-20 flex justify-center sm:bottom-6">
            <p className="max-w-xl bg-[#090B0E]/82 px-4 py-2 text-center text-xs font-medium text-[#EAE4D9] sm:text-sm">
              {hud.whisperText}
            </p>
          </div>
        )}

        {/* Car Title Card Transition */}
        {hud.transitioning && (
          <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#08090C]/85 px-6 text-center">
            <h2 className="font-display text-2xl font-bold tracking-wider text-[#F5EFE4] sm:text-4xl">
              {hud.transitionTitle}
            </h2>
            <p className="mt-2 max-w-md text-sm text-[#BFB6A6] sm:text-base">
              {hud.transitionSubtitle}
            </p>
          </div>
        )}

        {/* 3-Hit Car Restart Overlay */}
        {hud.playerDead && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#080506]/85 px-6 text-center">
            <h2 className="font-display text-3xl font-bold tracking-wide text-[#F87171] sm:text-4xl">
              Taken by Nightline 05
            </h2>
            <p className="mt-2 text-sm text-[#D2C9BA]">
              Restarting {hud.carNumber} · {hud.levelName}
            </p>
            <button
              type="button"
              onClick={() => engineRef.current?.restartCurrentCar()}
              className="mt-5 inline-flex min-h-[44px] items-center gap-2 bg-[#B91C1C] px-6 py-2.5 text-sm font-semibold text-[#F8F4EC] hover:bg-[#DC2626] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Retry Car</span>
            </button>
          </div>
        )}

        {/* Pause Overlay */}
        {hud.paused && !hud.playerDead && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#07080B]/85 px-4">
            <div className="w-full max-w-xs border border-[#D4A359]/30 bg-[#12100F] p-6 text-center">
              <h2 className="font-display text-2xl font-bold text-[#F5EFE4]">Paused</h2>
              <p className="mt-1 text-xs text-[#A89E8E]">
                {hud.carNumber} · {hud.levelName}
              </p>

              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.setPaused(false)}
                  className="min-h-[44px] bg-[#B91C1C] px-5 py-2.5 text-sm font-semibold text-[#F8F4EC] hover:bg-[#DC2626] cursor-pointer"
                >
                  Resume
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.restartCurrentCar()}
                  className="min-h-[44px] border border-[#D4A359]/35 bg-[#1B1715] px-5 py-2.5 text-sm font-medium text-[#EAE4D9] hover:border-[#D4A359]/70 cursor-pointer"
                >
                  Restart Car
                </button>
                <button
                  type="button"
                  onClick={onExitToTitle}
                  className="min-h-[40px] px-4 py-2 text-xs font-medium text-[#A89E8E] hover:text-[#EAE4D9] cursor-pointer"
                >
                  Return to Title
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* On-Screen Touch Controls for Phones & Tablets (positioned over bottom corners cleanly) */}
      {showTouch && !hud.paused && !hud.playerDead && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex items-end justify-between px-4 pb-4 sm:px-6 sm:pb-6">
          {/* Left movement pad */}
          <div className="pointer-events-auto flex items-center gap-3">
            <button
              type="button"
              aria-label="Move Left"
              {...bindTouch('left')}
              className="touch-btn flex h-14 w-14 items-center justify-center border border-[#D4A359]/40 bg-[#0D0E12]/78 text-[#EAE4D9] active:bg-[#D4A359]/30 sm:h-16 sm:w-16"
            >
              <ChevronLeft className="h-7 w-7" />
            </button>
            <button
              type="button"
              aria-label="Move Right"
              {...bindTouch('right')}
              className="touch-btn flex h-14 w-14 items-center justify-center border border-[#D4A359]/40 bg-[#0D0E12]/78 text-[#EAE4D9] active:bg-[#D4A359]/30 sm:h-16 sm:w-16"
            >
              <ChevronRight className="h-7 w-7" />
            </button>
          </div>

          {/* Right action buttons */}
          <div className="pointer-events-auto flex items-end gap-2.5">
            <button
              type="button"
              aria-label="Interact"
              {...bindTouch('interact')}
              className={`touch-btn flex h-14 w-14 flex-col items-center justify-center border text-[11px] font-semibold transition-colors sm:h-16 sm:w-16 ${
                hud.interactPrompt
                  ? 'border-[#D4A359] bg-[#D4A359]/30 text-[#F8F1E1] active:bg-[#D4A359]/55'
                  : 'border-[#EAE4D9]/20 bg-[#0D0E12]/65 text-[#8E867A] active:bg-[#1B1715]'
              }`}
            >
              <span>Use</span>
            </button>
            <button
              type="button"
              aria-label="Close Attack"
              {...bindTouch('attack')}
              className="touch-btn flex h-14 w-14 flex-col items-center justify-center border border-[#DC2626]/70 bg-[#7F1D1D]/70 text-[#F8F4EC] active:bg-[#DC2626] sm:h-16 sm:w-16"
            >
              <Swords className="h-5 w-5" />
              <span className="mt-0.5 text-[10px] font-semibold">Hit</span>
            </button>
            <button
              type="button"
              aria-label="Jump"
              {...bindTouch('jump')}
              className="touch-btn flex h-14 w-14 flex-col items-center justify-center border border-[#D4A359]/50 bg-[#0D0E12]/80 text-[#EAE4D9] active:bg-[#D4A359]/35 sm:h-16 sm:w-16"
            >
              <ArrowUp className="h-5 w-5" />
              <span className="mt-0.5 text-[10px] font-semibold">Jump</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
