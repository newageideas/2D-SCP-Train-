import type { RunStats } from '../game/types';

export interface SavedProgress {
  survivedOnce: boolean;
  bestTimeSeconds: number | null;
  bestBraveHits: number;
}

const PROGRESS_KEY = 'nightline05_progress';

export function loadProgress(): SavedProgress {
  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    if (!raw) return { survivedOnce: false, bestTimeSeconds: null, bestBraveHits: 0 };
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    return {
      survivedOnce: Boolean(parsed.survivedOnce),
      bestTimeSeconds:
        typeof parsed.bestTimeSeconds === 'number' ? parsed.bestTimeSeconds : null,
      bestBraveHits: typeof parsed.bestBraveHits === 'number' ? parsed.bestBraveHits : 0,
    };
  } catch {
    return { survivedOnce: false, bestTimeSeconds: null, bestBraveHits: 0 };
  }
}

export function recordVictoryProgress(stats: RunStats): SavedProgress {
  const current = loadProgress();
  const roundedTime = Math.max(1, Math.round(stats.elapsedSeconds));
  const next: SavedProgress = {
    survivedOnce: true,
    bestTimeSeconds:
      current.bestTimeSeconds === null
        ? roundedTime
        : Math.min(current.bestTimeSeconds, roundedTime),
    bestBraveHits: Math.max(current.bestBraveHits, stats.braveHits),
  };

  try {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }

  return next;
}

export function triggerHaptic(pattern: number | number[]) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported devices
  }
}
