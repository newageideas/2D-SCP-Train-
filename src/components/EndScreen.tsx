import { useState } from 'react';
import { Check, Copy, ExternalLink, RotateCcw } from 'lucide-react';
import { ASSET_PATHS } from '../game/assets';
import type { RunStats } from '../game/types';

interface EndScreenProps {
  stats: RunStats;
  bestTimeSeconds: number | null;
  onPlayAgain: () => void;
}

const LINKS = [
  { label: 'Full 3D game', href: 'https://scptrain.vercel.app', primary: true },
  { label: 'My site', href: 'https://imas-five.vercel.app', primary: false },
  { label: 'itch.io', href: 'https://newageideas.itch.io', primary: false },
  { label: 'GameJolt', href: 'https://gamejolt.com/@ImaMartin', primary: false },
  {
    label: 'LinkedIn',
    href: 'https://www.linkedin.com/in/ima-martinez-485859245/',
    primary: false,
  },
];

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function EndScreen({ stats, bestTimeSeconds, onPlayAgain }: EndScreenProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyResult = async () => {
    const line = `I survived Nightline 05: Last Car in ${formatDuration(stats.elapsedSeconds)} (${stats.braveHits} Brave Hits).`;
    try {
      await navigator.clipboard.writeText(line);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <main className="relative flex h-[100dvh] w-full items-center justify-center overflow-y-auto bg-[#090B0E] px-5 py-8 text-[#EAE4D9]">
      <img
        src={ASSET_PATHS.cab}
        alt="Engine cab control console inside Nightline 05"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-45 brightness-75"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090B0E] via-[#090B0E]/75 to-[#090B0E]/60"
      />

      <section className="relative z-10 w-full max-w-2xl border border-[#D4A359]/30 bg-[#110F0E]/92 p-7 sm:p-10">
        <p className="text-xs font-medium tracking-wide text-[#D4A359]">
          Emergency Brake Engaged · Nightline 05 Stopped
        </p>

        <h1 className="font-display mt-3 text-3xl font-bold leading-tight text-[#F5EFE4] sm:text-5xl [text-wrap:balance]">
          You survived Nightline 05… this time.
        </h1>

        <p className="mt-4 text-base text-[#D2C9BA] sm:text-lg">
          The full 3D game is coming. Play more free games:
        </p>

        {/* Quiet unboxed run summary */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-y border-[#D4A359]/15 py-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#A89E8E] font-mono-tabular">
            <span>Run Time {formatDuration(stats.elapsedSeconds)}</span>
            {bestTimeSeconds !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#D4A359]">Best {formatDuration(bestTimeSeconds)}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>Brave Close Hits {stats.braveHits}</span>
            <span aria-hidden="true">·</span>
            <span>Car Restarts {stats.restarts}</span>
          </div>

          <button
            type="button"
            onClick={handleCopyResult}
            className="inline-flex min-h-[32px] items-center gap-1.5 text-xs font-medium text-[#D4A359] hover:text-[#F5E7CE] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy Result'}</span>
          </button>
        </div>

        {/* Clickable link buttons */}
        <div className="mt-6 flex flex-wrap gap-3">
          {LINKS.map((link) => (
            <a
              key={link.label}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4A359] whitespace-nowrap shrink-0 ${
                link.primary
                  ? 'bg-[#B91C1C] text-[#F8F4EC] hover:bg-[#DC2626]'
                  : 'border border-[#D4A359]/35 bg-[#1B1715] text-[#EAE4D9] hover:border-[#D4A359]/75 hover:bg-[#26201D]'
              }`}
            >
              <span>{link.label}</span>
              <ExternalLink className="h-3.5 w-3.5 opacity-80" />
            </a>
          ))}
        </div>

        <div className="mt-8 flex items-center justify-between border-t border-[#D4A359]/15 pt-5">
          <button
            type="button"
            onClick={onPlayAgain}
            className="inline-flex min-h-[42px] items-center gap-2 text-sm font-medium text-[#D4A359] transition-colors hover:text-[#F5E7CE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4A359] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Play Again</span>
          </button>

          <span className="text-xs text-[#857C6E]">Nightline 05: Last Car</span>
        </div>
      </section>
    </main>
  );
}
