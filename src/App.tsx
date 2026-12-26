import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  Download,
  GitBranch,
  Layers,
  Package,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AnimatorView } from './components/AnimatorView';
import { CatalogView } from './components/CatalogView';
import { PackageView } from './components/PackageView';
import { ChecklistView } from './components/ChecklistView';
import { SandboxViewport } from './scene/SandboxViewport';
import { proceduralAudio } from './scene/audio';
import {
  buildHudSnapshot,
  createInitialState,
  resetState,
  triggerClipPreview,
} from './core/locomotion';
import { downloadUnityPackageZip } from './core/unityPackage';
import {
  DEFAULT_CONFIG,
  type GameMode,
  type HudSnapshot,
  type LocomotionState,
  type MovementConfig,
  type StudioDrawer,
} from './core/types';

const CONFIG_KEY = 'maclone_config_v1';
const CHECKLIST_KEY = 'maclone_checklist_v1';

function loadConfig(): MovementConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return DEFAULT_CONFIG;
    return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function loadChecklist(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(CHECKLIST_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function getInitialGameMode(): GameMode {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return 'playing';
  }
  return 'title';
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

const DRAWER_TABS: Array<{ id: Exclude<StudioDrawer, 'none'>; label: string; keyHint: string; icon: typeof Layers }> = [
  { id: 'animator', label: 'Animator', keyHint: '1', icon: GitBranch },
  { id: 'catalog', label: 'Animace', keyHint: '2', icon: Layers },
  { id: 'package', label: 'Balíček', keyHint: '3', icon: Package },
  { id: 'checklist', label: 'Checklist', keyHint: '4', icon: CheckSquare },
];

export default function App() {
  const [gameMode, setGameMode] = useState<GameMode>(getInitialGameMode);
  const [studioDrawer, setStudioDrawer] = useState<StudioDrawer>('none');
  const [config, setConfig] = useState<MovementConfig>(loadConfig);
  const [checklist, setChecklist] = useState<Record<string, boolean>>(loadChecklist);
  const [downloading, setDownloading] = useState(false);
  const [muted, setMuted] = useState(false);
  const [resetToken, setResetToken] = useState(0);

  const simRef = useRef<LocomotionState>(createInitialState());
  const configRef = useRef<MovementConfig>(config);
  const [hud, setHud] = useState<HudSnapshot>(() => buildHudSnapshot(simRef.current));

  // Mirror state machine to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = gameMode === 'victory' ? 'gameover' : gameMode;
  }, [gameMode]);

  useEffect(() => {
    configRef.current = config;
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    } catch {
      // ignore storage quota errors
    }
  }, [config]);

  useEffect(() => {
    try {
      localStorage.setItem(CHECKLIST_KEY, JSON.stringify(checklist));
    } catch {
      // ignore storage quota errors
    }
  }, [checklist]);

  const handleStartGame = useCallback(() => {
    proceduralAudio.unlock();
    if (gameMode === 'victory') {
      resetState(simRef.current);
      setResetToken((n) => n + 1);
      setHud(buildHudSnapshot(simRef.current));
    }
    setStudioDrawer('none');
    setGameMode('playing');
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, [gameMode]);

  const handleRestart = useCallback(() => {
    proceduralAudio.unlock();
    resetState(simRef.current);
    setResetToken((n) => n + 1);
    setStudioDrawer('none');
    setGameMode('playing');
    setHud(buildHudSnapshot(simRef.current));
  }, []);

  const handleTogglePause = useCallback(() => {
    setStudioDrawer('none');
    setGameMode((prev) => (prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev));
  }, []);

  const handleToggleMute = useCallback(() => {
    proceduralAudio.unlock();
    setMuted(proceduralAudio.toggleMute());
  }, []);

  const handleUpdateConfig = useCallback((patch: Partial<MovementConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleDownloadZip = useCallback(async () => {
    setDownloading(true);
    try {
      await downloadUnityPackageZip(configRef.current);
    } finally {
      setDownloading(false);
    }
  }, []);

  const handlePlayIn3D = useCallback((clipId: string) => {
    proceduralAudio.unlock();
    triggerClipPreview(simRef.current, clipId, configRef.current);
    setHud(buildHudSnapshot(simRef.current));
    setStudioDrawer('none');
    setGameMode('playing');
  }, []);

  const handleTriggerClip = useCallback((clipId: string) => {
    proceduralAudio.unlock();
    triggerClipPreview(simRef.current, clipId, configRef.current);
    setHud(buildHudSnapshot(simRef.current));
  }, []);

  const handleToggleChecklist = useCallback((id: string) => {
    setChecklist((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const handleResetChecklist = useCallback(() => {
    setChecklist({});
  }, []);

  const handleToggleDrawer = useCallback((drawer: Exclude<StudioDrawer, 'none'>) => {
    proceduralAudio.unlock();
    setStudioDrawer((prev) => (prev === drawer ? 'none' : drawer));
  }, []);

  const handleAllStationsCompleted = useCallback(() => {
    setStudioDrawer('none');
    setGameMode('victory');
    setHud(buildHudSnapshot(simRef.current));
  }, []);

  // Global keyboard shortcuts for Title / Pause / Drawers / Mute / Reset
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        if (e.key === 'Escape') {
          setStudioDrawer('none');
        }
        return;
      }

      if (gameMode === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStartGame();
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (studioDrawer !== 'none') {
          setStudioDrawer('none');
        } else if (gameMode === 'playing' || gameMode === 'paused') {
          handleTogglePause();
        }
        return;
      }

      if (e.key === 'p' || e.key === 'P') {
        if (studioDrawer !== 'none') {
          setStudioDrawer('none');
        }
        handleTogglePause();
        return;
      }

      if (e.key === 'm' || e.key === 'M') {
        handleToggleMute();
        return;
      }

      if (gameMode === 'playing') {
        if ((e.key === 'r' || e.key === 'R') && document.body.dataset.buildMode !== 'true') {
          handleRestart();
          return;
        }
        if (e.key === '1') handleToggleDrawer('animator');
        if (e.key === '2') handleToggleDrawer('catalog');
        if (e.key === '3') handleToggleDrawer('package');
        if (e.key === '4') handleToggleDrawer('checklist');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameMode, studioDrawer, handleStartGame, handleTogglePause, handleToggleMute, handleRestart, handleToggleDrawer]);

  const checklistDone = Object.values(checklist).filter(Boolean).length;

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-[#0b0f14] text-white"
      data-game-mode={gameMode}
      data-active-drawer={studioDrawer}
    >
      {/* Always-live full-bleed 3D gameplay canvas & HUD */}
      <SandboxViewport
        simRef={simRef}
        config={config}
        configRef={configRef}
        onUpdateConfig={handleUpdateConfig}
        hud={hud}
        onHudUpdate={setHud}
        gameMode={gameMode}
        studioDrawer={studioDrawer}
        onAllStationsCompleted={handleAllStationsCompleted}
        resetToken={resetToken}
      />

      {/* TITLE OVERLAY (Clean asymmetric lockup on 65% black bg over live 3D scene) */}
      {gameMode === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-6 sm:p-10">
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Zapnout zvuk' : 'Vypnout zvuk'}
              className="hud-surface pointer-events-auto inline-flex h-10 w-10 items-center justify-center rounded-lg text-white transition-colors hover:bg-black/80"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>

          <div className="flex flex-col items-start gap-6">
            <div className="hud-surface pointer-events-auto max-w-[440px] rounded-2xl p-6 shadow-2xl sm:p-7">
              {/* Custom inline SVG humanoid locomotion emblem */}
              <div className="mb-4 flex items-center gap-3">
                <svg viewBox="0 0 36 36" className="h-9 w-9 shrink-0" aria-hidden="true">
                  <rect width="36" height="36" rx="8" fill="rgba(245,158,11,0.18)" stroke="#f59e0b" strokeWidth="1.5" />
                  <circle cx="19" cy="8.5" r="3" fill="#ffffff" />
                  <path
                    d="M12 16.5 L18 13 L23 16 L26 14.5 M18 13 L16 21.5 L11.5 28.5 M16 21.5 L22.5 23 L25 29"
                    stroke="#ffffff"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                  <path d="M7 29 H29" stroke="#f59e0b" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
                <span className="font-mono text-xs font-medium tracking-wider text-[#fbbf24]">
                  Unity Humanoid Locomotion
                </span>
              </div>

              <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
                Movement Animset Clone
              </h1>

              <p className="mt-2.5 text-sm leading-relaxed text-white/80">
                Ucelený 3D sandbox s root-motion lokomocí, 8 interaktivními stanovišti,
                2D Blend Tree simulátorem a exportem Unity C# balíčku.
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  data-start="true"
                  onClick={handleStartGame}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#f59e0b] px-6 py-2.5 text-sm font-bold text-black transition-colors hover:bg-[#fbbf24]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Hrát</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadZip}
                  disabled={downloading}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/20 disabled:opacity-60"
                >
                  <Download className="h-4 w-4" />
                  <span>{downloading ? 'Balím...' : 'Stáhnout .zip'}</span>
                </button>
              </div>
            </div>

            <div className="hud-surface pointer-events-auto rounded-md px-3.5 py-1.5 text-xs font-medium text-white shadow-md">
              Enter / Space spustit · WASD pohyb · Shift běh · Space skok · E interakce · Z/X kamera 90°
            </div>
          </div>
        </div>
      )}

      {/* TOP-RIGHT UNIFIED UTILITY BAR (Active in Playing mode) */}
      {gameMode === 'playing' && (
        <div className="pointer-events-none fixed top-4 right-4 z-30 flex flex-wrap items-center justify-end gap-1.5">
          {/* Studio drawers right inside gameplay (hidden while drawer is open so tabs aren't duplicated) */}
          {studioDrawer === 'none' && (
            <div className="hud-surface pointer-events-auto flex items-center gap-0.5 rounded-lg p-1 shadow-lg">
              {DRAWER_TABS.map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      handleToggleDrawer(tab.id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-white/90 whitespace-nowrap shrink-0 transition-colors hover:bg-white/15 hover:text-white"
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Compact square utility icon buttons */}
          <div className="hud-surface pointer-events-auto flex items-center gap-0.5 rounded-lg p-1 shadow-lg">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                handleDownloadZip();
              }}
              disabled={downloading}
              title="Stáhnout Unity balíček (.zip)"
              aria-label="Stáhnout Unity balíček"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-white/90 transition-colors hover:bg-white/15 hover:text-white disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                handleToggleMute();
              }}
              title={muted ? 'Zapnout zvuk (M)' : 'Vypnout zvuk (M)'}
              aria-label={muted ? 'Zapnout zvuk' : 'Vypnout zvuk'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-white/90 transition-colors hover:bg-white/15 hover:text-white"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                handleRestart();
              }}
              title="Resetovat postavu (R)"
              aria-label="Resetovat hru"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-white/90 transition-colors hover:bg-white/15 hover:text-white"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                handleTogglePause();
              }}
              title="Pauza (P / Esc)"
              aria-label="Pauza"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-white/90 transition-colors hover:bg-white/15 hover:text-white"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* IN-GAME TRANSLUCENT STUDIO OVERLAY DRAWER (65% black bg, white text, 3D scene stays live!) */}
      {gameMode === 'playing' && studioDrawer !== 'none' && (
        <div
          className="fixed inset-x-0 top-[68px] bottom-4 z-40 mx-auto flex w-[min(1220px,95vw)] flex-col"
          role="dialog"
          aria-modal="true"
          aria-label="Panel nástrojů"
        >
          <div className="hud-surface flex h-full flex-col overflow-hidden rounded-2xl shadow-2xl">
            {/* Drawer Header */}
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-white/15 bg-white/[0.04] px-4 py-2.5 sm:px-6">
              <div className="flex items-center gap-1 overflow-x-auto">
                {DRAWER_TABS.map((tab) => {
                  const active = studioDrawer === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStudioDrawer(tab.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-[#f59e0b] text-black font-semibold'
                          : 'text-white/80 hover:bg-white/15 hover:text-white'
                      }`}
                    >
                      {tab.label}
                      <span className="ml-1.5 font-mono text-[10px] opacity-65">{tab.keyHint}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setStudioDrawer('none')}
                aria-label="Zavřít panel a vrátit se do hry"
                className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0 hover:bg-white/20"
              >
                <X className="h-3.5 w-3.5" />
                <span>Zpět do hry (Esc)</span>
              </button>
            </div>

            {/* Drawer Scrollable Content */}
            <div className="hud-scroll flex-1 overflow-y-auto p-4 sm:p-6">
              {studioDrawer === 'animator' && (
                <AnimatorView
                  hud={hud}
                  config={config}
                  onTriggerClip={handleTriggerClip}
                  onOpenSceneWithClip={handlePlayIn3D}
                />
              )}

              {studioDrawer === 'catalog' && (
                <CatalogView activeClipId={hud.activeClipId} onPlayIn3D={handlePlayIn3D} />
              )}

              {studioDrawer === 'package' && (
                <PackageView
                  config={config}
                  onUpdateConfig={handleUpdateConfig}
                  onDownloadZip={handleDownloadZip}
                  downloading={downloading}
                />
              )}

              {studioDrawer === 'checklist' && (
                <ChecklistView
                  checkedIds={checklist}
                  onToggle={handleToggleChecklist}
                  onReset={handleResetChecklist}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {gameMode === 'paused' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Pauza"
        >
          <div className="hud-surface w-full max-w-[380px] rounded-2xl p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-white">Pauza</h2>
            <p className="mt-1 text-xs text-white/70">Simulace je pozastavena.</p>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-white/15 bg-black/35 p-3 font-mono tabular-nums">
              <div>
                <div className="text-[10px] text-white/55">Úkoly</div>
                <div className="text-base font-bold text-[#fbbf24]">
                  {hud.completedCount}/{hud.totalStations}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-white/55">Čas</div>
                <div className="text-base font-bold text-white">{formatTime(hud.courseTimer)}</div>
              </div>
              <div>
                <div className="text-[10px] text-white/55">Checklist</div>
                <div className="text-base font-bold text-white">{checklistDone}/9</div>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleTogglePause}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#f59e0b] px-4 py-2.5 text-sm font-bold text-black hover:bg-[#fbbf24]"
              >
                <Play className="h-4 w-4 fill-current" />
                Pokračovat
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restartovat trasu
              </button>
              <button
                type="button"
                onClick={() => {
                  setStudioDrawer('none');
                  setGameMode('title');
                }}
                className="w-full rounded-lg px-4 py-2 text-xs font-medium text-white/75 hover:bg-white/10 hover:text-white"
              >
                Titulní obrazovka
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY MODAL (All 8/8 stations completed) */}
      {gameMode === 'victory' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Trasa dokončena"
        >
          <div className="hud-surface w-full max-w-[420px] rounded-2xl p-6 text-center shadow-2xl">
            <div className="font-mono text-xs font-semibold text-[#fbbf24]">
              8 / 8 stanovišť ověřeno
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold text-white">
              Demo trasa dokončena
            </h2>
            <p className="mt-1.5 text-xs text-white/75">
              Všechny interakce, terénní prvky i soubojový trenažér byly úspěšně otestovány.
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-white/15 bg-black/35 p-3 font-mono tabular-nums">
              <div>
                <div className="text-[10px] text-white/55">Čas</div>
                <div className="text-base font-bold text-white">{formatTime(hud.courseTimer)}</div>
              </div>
              <div>
                <div className="text-[10px] text-white/55">Stanoviště</div>
                <div className="text-base font-bold text-emerald-300">
                  {hud.completedCount}/{hud.totalStations}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-white/55">Údery</div>
                <div className="text-base font-bold text-[#fbbf24]">{hud.hitCount}</div>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                data-start="true"
                onClick={handleRestart}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#f59e0b] px-4 py-2.5 text-sm font-bold text-black hover:bg-[#fbbf24]"
              >
                <RotateCcw className="h-4 w-4" />
                Hrát znovu
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setGameMode('playing')}
                  className="rounded-lg border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
                >
                  Pokračovat volně
                </button>
                <button
                  type="button"
                  onClick={handleDownloadZip}
                  disabled={downloading}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-60"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Stáhnout .zip</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
