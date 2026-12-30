import { useEffect, useState } from 'react';
import { EmailGateModal } from './components/EmailGateModal';
import { EndScreen } from './components/EndScreen';
import { GameCanvas } from './components/GameCanvas';
import { TitleScreen } from './components/TitleScreen';
import { loadGameAssets, type LoadedAssets } from './game/assets';
import { soundEngine } from './game/audio';
import { LEVELS } from './game/levels';
import type { RunStats, ScreenState } from './game/types';
import { hasCompletedEmailGate } from './lib/leads';
import { loadProgress, recordVictoryProgress, type SavedProgress } from './lib/progress';

export default function App() {
  const [screen, setScreen] = useState<ScreenState>('TITLE');
  const [currentLevel, setCurrentLevel] = useState(0);
  const [muted, setMuted] = useState(false);
  const [progress, setProgress] = useState<SavedProgress>(() => loadProgress());
  const [assets, setAssets] = useState<LoadedAssets>({
    images: {},
    compressed: {},
    ready: false,
  });
  const [runStats, setRunStats] = useState<RunStats>({
    elapsedSeconds: 0,
    braveHits: 0,
    restarts: 0,
  });

  useEffect(() => {
    let mounted = true;
    loadGameAssets().then((loaded) => {
      if (mounted) {
        setAssets(loaded);
      }
    });
    return () => {
      mounted = false;
      soundEngine.stopAmbience();
    };
  }, []);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const handleStartGame = (startIndex = 0) => {
    soundEngine.unlock();
    setRunStats({ elapsedSeconds: 0, braveHits: 0, restarts: 0 });
    setCurrentLevel(startIndex);
    setScreen('PLAYING');
  };

  const handleLevelComplete = (completedLevelIndex: number, stats: RunStats) => {
    const combinedStats: RunStats = {
      elapsedSeconds: runStats.elapsedSeconds + stats.elapsedSeconds,
      braveHits: runStats.braveHits + stats.braveHits,
      restarts: runStats.restarts + stats.restarts,
    };
    setRunStats(combinedStats);

    // After Level 1 (Station Platform), show the Email Step (skip only if this returning browser already unlocked it)
    if (completedLevelIndex === 0 && !hasCompletedEmailGate()) {
      soundEngine.stopAmbience();
      setScreen('EMAIL_GATE');
      return;
    }

    const nextLevel = completedLevelIndex + 1;
    if (nextLevel >= LEVELS.length) {
      soundEngine.stopAmbience();
      setProgress(recordVictoryProgress(combinedStats));
      setScreen('VICTORY');
      return;
    }

    setCurrentLevel(nextLevel);
  };

  const handleEmailContinue = () => {
    soundEngine.unlock();
    setCurrentLevel(1);
    setScreen('PLAYING');
  };

  const handleExitToTitle = () => {
    soundEngine.stopAmbience();
    setScreen('TITLE');
  };

  if (screen === 'TITLE') {
    return (
      <TitleScreen
        assetsReady={assets.ready}
        muted={muted}
        progress={progress}
        onToggleMute={handleToggleMute}
        onStart={() => handleStartGame(0)}
        onSelectCar={(idx) => handleStartGame(idx)}
      />
    );
  }

  if (screen === 'EMAIL_GATE') {
    return <EmailGateModal onContinue={handleEmailContinue} />;
  }

  if (screen === 'VICTORY') {
    return (
      <EndScreen
        stats={runStats}
        bestTimeSeconds={progress.bestTimeSeconds}
        onPlayAgain={() => handleStartGame(0)}
      />
    );
  }

  return (
    <GameCanvas
      key={currentLevel}
      assets={assets}
      startLevelIndex={currentLevel}
      muted={muted}
      onToggleMute={handleToggleMute}
      onLevelComplete={handleLevelComplete}
      onExitToTitle={handleExitToTitle}
    />
  );
}
