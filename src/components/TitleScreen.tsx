import { Volume2, VolumeX } from 'lucide-react';
import { ASSET_PATHS } from '../game/assets';
import { LEVELS } from '../game/levels';
import type { SavedProgress } from '../lib/progress';

interface TitleScreenProps {
  assetsReady: boolean;
  muted: boolean;
  progress: SavedProgress;
  onToggleMute: () => void;
  onStart: () => void;
  onSelectCar: (levelIndex: number) => void;
}

function formatBestTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function TitleScreen({
  assetsReady,
  muted,
  progress,
  onToggleMute,
  onStart,
  onSelectCar,
}: TitleScreenProps) {
  return (
    <main className="relative flex h-[100dvh] w-full flex-col justify-between overflow-hidden bg-[#090B0E] text-[#EAE4D9]">
      {/* Full-bleed moonlit train backdrop */}
      <img
        src={ASSET_PATHS.exterior}
        alt="Nightline 05 curving through a foggy forest under a full moon"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-60 brightness-75"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090B0E] via-[#090B0E]/65 to-[#090B0E]/45"
      />

      {/* Minimal top strip */}
      <header className="relative z-10 flex items-center justify-between px-6 py-5 sm:px-10">
        <div className="flex items-center gap-3 text-xs tracking-wide text-[#BFB6A6]">
          <span>Nightline 05</span>
          <span aria-hidden="true">·</span>
          <span>Browser Demo</span>
          <span aria-hidden="true">·</span>
          <span>No Sign-In Required</span>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="inline-flex min-h-[40px] items-center gap-2 border border-[#D4A359]/30 bg-[#090B0E]/75 px-3.5 py-2 text-xs font-medium text-[#EAE4D9] transition-colors hover:border-[#D4A359]/60 hover:bg-[#1A1614] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4A359] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {muted ? <VolumeX className="h-4 w-4 text-[#C49B5C]" /> : <Volume2 className="h-4 w-4 text-[#C49B5C]" />}
          <span>{muted ? 'Sound Off' : 'Sound On'}</span>
        </button>
      </header>

      {/* Main focal anchor */}
      <section className="relative z-10 mx-auto flex w-full max-w-3xl flex-col items-start px-6 sm:px-10">
        <p className="mb-3 text-xs font-medium tracking-wide text-[#D4A359]">
          2D Horror Train Demo · 4 Cars · 5–8 Min
          {progress.bestTimeSeconds !== null
            ? ` · Best Run ${formatBestTime(progress.bestTimeSeconds)}`
            : ''}
        </p>

        <h1 className="font-display text-4xl font-bold leading-tight tracking-wide text-[#F5EFE4] sm:text-6xl [text-wrap:balance]">
          Nightline 05: Last Car
        </h1>

        <p className="mt-5 max-w-xl text-base leading-relaxed text-[#D2C9BA] sm:text-lg">
          Board a midnight train where riders vanish between stops. Push car by car toward the
          engine. Something is hunting you — and most riders never make it past car three.
        </p>

        <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#A89E8E]">
          Combat rewards bravery: attacks and jumps only land up close. Step inside its reach and
          strike before the lights cut out.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-5">
          <button
            type="button"
            onClick={onStart}
            className="min-h-[48px] bg-[#B91C1C] px-8 py-3.5 text-sm font-semibold tracking-wide text-[#F8F4EC] transition-all duration-150 hover:bg-[#DC2626] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4A359] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {assetsReady ? 'Board Train' : 'Loading Cars…'}
          </button>
        </div>

        {progress.survivedOnce && (
          <div className="mt-6 flex flex-wrap items-center gap-2 text-xs text-[#BFB6A6]">
            <span className="mr-1 text-[#A89E8E]">Jump to Car:</span>
            {LEVELS.map((lvl) => (
              <button
                key={lvl.index}
                type="button"
                onClick={() => onSelectCar(lvl.index)}
                className="min-h-[34px] border border-[#D4A359]/25 bg-[#12100F]/85 px-3 py-1 text-xs font-medium text-[#EAE4D9] transition-colors hover:border-[#D4A359]/65 hover:text-[#F5E7CE] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {lvl.carNumber}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Quiet controls legend footer */}
      <footer className="relative z-10 border-t border-[#D4A359]/15 bg-[#090B0E]/80 px-6 py-4 backdrop-blur-sm sm:px-10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-[#A89E8E]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>Move: WASD / Arrows</span>
            <span aria-hidden="true">·</span>
            <span>Jump: Space</span>
            <span aria-hidden="true">·</span>
            <span>Close Attack: J</span>
            <span aria-hidden="true">·</span>
            <span>Interact: E</span>
            <span aria-hidden="true">·</span>
            <span>Gamepad & Phone Touch Supported</span>
          </div>
          <span className="text-[#857C6E]">3 hits restarts the current car</span>
        </div>
      </footer>
    </main>
  );
}
