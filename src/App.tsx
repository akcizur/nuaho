import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  Download,
  GitBranch,
  Hammer,
  Layers,
  Package,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AnimatorView } from './components/AnimatorView';
import { CatalogView } from './components/CatalogView';
import { PackageView } from './components/PackageView';
import { ChecklistView } from './components/ChecklistView';
import { SettingsView } from './components/SettingsView';
import { SandboxViewport } from './scene/SandboxViewport';
import { proceduralAudio } from './scene/audio';
import {
  buildHudSnapshot,
  createInitialState,
  resetState,
  triggerClipPreview,
} from './core/locomotion';
import { DEFAULT_TRANSITION_CONFIG, type MotionBlurQuality } from './core/cameraTransition';
import { downloadUnityPackageZip } from './core/unityPackage';
import {
  DEFAULT_CAMERA_SETTINGS,
  DEFAULT_CONFIG,
  type GameMode,
  type HudSnapshot,
  type LocomotionState,
  type MovementConfig,
  type PlayMode,
  type StudioCameraSettings,
  type StudioDrawer,
} from './core/types';

const CONFIG_KEY = 'maclone_config_v2';
const CAMERA_SETTINGS_KEY = 'maclone_cam_settings_v1';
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

function loadCameraSettings(): StudioCameraSettings {
  try {
    const raw = localStorage.getItem(CAMERA_SETTINGS_KEY);
    if (!raw) return DEFAULT_CAMERA_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<StudioCameraSettings>;
    return {
      isoProjection: parsed.isoProjection === 'fake' ? 'fake' : 'true',
      showGizmos: typeof parsed.showGizmos === 'boolean' ? parsed.showGizmos : DEFAULT_CAMERA_SETTINGS.showGizmos,
      timeScale:
        typeof parsed.timeScale === 'number' && [0.25, 0.5, 1.0].includes(parsed.timeScale)
          ? parsed.timeScale
          : DEFAULT_CAMERA_SETTINGS.timeScale,
      transition: {
        ...DEFAULT_TRANSITION_CONFIG,
        ...(parsed.transition ?? {}),
      },
    };
  } catch {
    return DEFAULT_CAMERA_SETTINGS;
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

const MENU_DRAWER_TABS: Array<{
  id: Exclude<StudioDrawer, 'none'>;
  label: string;
  keyHint: string;
  icon: typeof Layers;
}> = [
  { id: 'settings', label: 'Nastavení', keyHint: '1', icon: Sliders },
  { id: 'animator', label: 'Animator', keyHint: '2', icon: GitBranch },
  { id: 'catalog', label: 'Animace', keyHint: '3', icon: Layers },
  { id: 'package', label: 'Balíček', keyHint: '4', icon: Package },
  { id: 'checklist', label: 'Checklist', keyHint: '5', icon: CheckSquare },
];

export default function App() {
  const [gameMode, setGameMode] = useState<GameMode>(getInitialGameMode);
  const [playMode, setPlayMode] = useState<PlayMode>('game');
  const [menuDrawer, setMenuDrawer] = useState<StudioDrawer>('none');
  const [config, setConfig] = useState<MovementConfig>(loadConfig);
  const [cameraSettings, setCameraSettings] = useState<StudioCameraSettings>(loadCameraSettings);
  const [blurTier, setBlurTier] = useState<MotionBlurQuality>('Full');
  const [checklist, setChecklist] = useState<Record<string, boolean>>(loadChecklist);
  const [downloading, setDownloading] = useState(false);
  const [muted, setMuted] = useState(false);
  const [resetToken, setResetToken] = useState(0);

  const simRef = useRef<LocomotionState>(createInitialState());
  const configRef = useRef<MovementConfig>(config);
  const cameraSettingsRef = useRef<StudioCameraSettings>(cameraSettings);
  const [hud, setHud] = useState<HudSnapshot>(() => buildHudSnapshot(simRef.current));

  // Mirror state machine to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = gameMode === 'victory' ? 'gameover' : gameMode;
    document.body.dataset.playMode = playMode;
  }, [gameMode, playMode]);

  useEffect(() => {
    configRef.current = config;
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    } catch {
      // ignore storage quota errors
    }
  }, [config]);

  useEffect(() => {
    cameraSettingsRef.current = cameraSettings;
    try {
      localStorage.setItem(CAMERA_SETTINGS_KEY, JSON.stringify(cameraSettings));
    } catch {
      // ignore storage quota errors
    }
  }, [cameraSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(CHECKLIST_KEY, JSON.stringify(checklist));
    } catch {
      // ignore storage quota errors
    }
  }, [checklist]);

  const handleStartMode = useCallback(
    (mode: PlayMode) => {
      proceduralAudio.unlock();
      if (gameMode === 'victory') {
        resetState(simRef.current);
        setResetToken((n) => n + 1);
        setHud(buildHudSnapshot(simRef.current));
      }
      setPlayMode(mode);
      setMenuDrawer('none');
      setGameMode('playing');
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    },
    [gameMode]
  );

  const handleReturnToMenu = useCallback(() => {
    setMenuDrawer('none');
    setGameMode('title');
  }, []);

  const handleRestart = useCallback(() => {
    proceduralAudio.unlock();
    resetState(simRef.current);
    setResetToken((n) => n + 1);
    setMenuDrawer('none');
    setGameMode('playing');
    setHud(buildHudSnapshot(simRef.current));
  }, []);

  const handleTogglePause = useCallback(() => {
    setMenuDrawer('none');
    setGameMode((prev) => (prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev));
  }, []);

  const handleToggleMute = useCallback(() => {
    proceduralAudio.unlock();
    setMuted(proceduralAudio.toggleMute());
  }, []);

  const handleUpdateConfig = useCallback((patch: Partial<MovementConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdateCameraSettings = useCallback((patch: Partial<StudioCameraSettings>) => {
    setCameraSettings((prev) => ({
      ...prev,
      ...patch,
      transition: patch.transition ? { ...prev.transition, ...patch.transition } : prev.transition,
    }));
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
    setPlayMode('game');
    setMenuDrawer('none');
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

  const handleOpenMenuDrawer = useCallback((drawer: Exclude<StudioDrawer, 'none'>) => {
    proceduralAudio.unlock();
    setMenuDrawer((prev) => (prev === drawer ? 'none' : drawer));
  }, []);

  const handleAllStationsCompleted = useCallback(() => {
    setMenuDrawer('none');
    setGameMode('victory');
    setHud(buildHudSnapshot(simRef.current));
  }, []);

  // Global keyboard shortcuts (editing drawers strictly scoped to Main Menu!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        if (e.key === 'Escape' && gameMode === 'title') {
          setMenuDrawer('none');
        }
        return;
      }

      if (gameMode === 'title') {
        if (e.key === 'Escape' && menuDrawer !== 'none') {
          e.preventDefault();
          setMenuDrawer('none');
          return;
        }
        if (menuDrawer === 'none' && (e.code === 'Enter' || e.code === 'Space')) {
          e.preventDefault();
          handleStartMode('game');
          return;
        }
        if (e.key === '1') handleOpenMenuDrawer('settings');
        if (e.key === '2') handleOpenMenuDrawer('animator');
        if (e.key === '3') handleOpenMenuDrawer('catalog');
        if (e.key === '4') handleOpenMenuDrawer('package');
        if (e.key === '5') handleOpenMenuDrawer('checklist');
        if (e.key === 'm' || e.key === 'M') handleToggleMute();
        return;
      }

      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (gameMode === 'playing' || gameMode === 'paused') {
          e.preventDefault();
          handleTogglePause();
        }
        return;
      }

      if (e.key === 'm' || e.key === 'M') {
        handleToggleMute();
        return;
      }

      if (gameMode === 'playing' && playMode === 'game' && (e.key === 'r' || e.key === 'R')) {
        handleRestart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    gameMode,
    playMode,
    menuDrawer,
    handleStartMode,
    handleOpenMenuDrawer,
    handleTogglePause,
    handleToggleMute,
    handleRestart,
  ]);

  const checklistDone = Object.values(checklist).filter(Boolean).length;
  const activeDrawer = gameMode === 'title' ? menuDrawer : 'none';

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-[#141b24] text-white"
      data-game-mode={gameMode}
      data-play-mode={playMode}
      data-active-drawer={activeDrawer}
    >
      {/* Always-live full-bleed 3D gameplay canvas & read-only HUD */}
      <SandboxViewport
        simRef={simRef}
        configRef={configRef}
        cameraSettings={cameraSettings}
        cameraSettingsRef={cameraSettingsRef}
        hud={hud}
        onHudUpdate={setHud}
        gameMode={gameMode}
        playMode={playMode}
        studioDrawer={activeDrawer}
        onBlurTierChange={setBlurTier}
        onAllStationsCompleted={handleAllStationsCompleted}
        resetToken={resetToken}
      />

      {/* MAIN MENU OVERLAY (hosts Start, Build Mode, Settings, Animator, Catalog, Package, Checklist) */}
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

          {menuDrawer === 'none' && (
            <div className="flex flex-col items-start gap-5">
              <div className="hud-surface pointer-events-auto w-full max-w-[568px] rounded-2xl border-l-[3px] border-l-[#f59e0b] p-6 shadow-2xl sm:p-7">
                {/* Custom geometric SVG isometric proving-ground emblem */}
                <div className="mb-4 flex items-center gap-3.5">
                  <svg viewBox="0 0 40 40" className="h-10 w-10 shrink-0" aria-hidden="true">
                    <rect
                      width="40"
                      height="40"
                      rx="9"
                      fill="rgba(15,23,42,0.85)"
                      stroke="rgba(245,158,11,0.75)"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M20 29 L31 23.5 L20 18 L9 23.5 Z"
                      fill="rgba(56,189,248,0.16)"
                      stroke="#38bdf8"
                      strokeWidth="1.2"
                      strokeLinejoin="round"
                    />
                    <circle cx="20" cy="9.5" r="2.8" fill="#e2e8f0" />
                    <circle cx="20.6" cy="9.4" r="1.1" fill="#38bdf8" />
                    <path
                      d="M14.5 16.5 L20 13.5 L25 16.5 M20 13.5 L18.5 21.5 L14.5 26 M18.5 21.5 L23.5 22.8 L25.5 26.5"
                      stroke="#ffffff"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  </svg>
                  <div className="flex flex-col leading-tight">
                    <span className="font-mono text-[10px] font-semibold tracking-[0.18em] text-[#7dd3fc] uppercase">
                      Proving Ground // ISO 35.3°
                    </span>
                    <span className="mt-0.5 font-mono text-xs font-medium tracking-wider text-[#fbbf24]">
                      Unity Humanoid Locomotion
                    </span>
                  </div>
                </div>

                <h1 className="font-display text-3xl font-bold leading-[1.08] tracking-tight text-white sm:text-4xl">
                  Movement Animset Clone
                </h1>

                <p className="mt-3 text-sm leading-relaxed text-white/78">
                  Izometrická 3D testovací aréna s root-motion lokomocí, 8 interaktivními stanovišti
                  a plynulou Slerp kamerou. Nastavení, animator i export balíčku najdete níže.
                </p>

                <div className="mt-5 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    data-start="true"
                    onClick={() => handleStartMode('game')}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#f59e0b] px-6 py-2.5 text-sm font-bold text-black transition-colors hover:bg-[#fbbf24]"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Hrát</span>
                  </button>
                  <button
                    type="button"
                    data-start-build="true"
                    onClick={() => handleStartMode('build')}
                    className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                  >
                    <Hammer className="h-4 w-4" />
                    <span>Stavba gridu</span>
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

                {/* Main Menu tools & configuration navigation */}
                <div className="mt-5 border-t border-white/15 pt-4">
                  <div className="flex flex-wrap items-center gap-1.5" aria-label="Nástroje a nastavení hlavního menu">
                    {MENU_DRAWER_TABS.map((tab) => {
                      const Icon = tab.icon;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          data-menu-tab={tab.id}
                          onClick={() => handleOpenMenuDrawer(tab.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.08] px-2.5 py-2 text-xs font-medium text-white/90 whitespace-nowrap transition-colors hover:border-[#f59e0b]/70 hover:bg-white/15 hover:text-white"
                        >
                          <Icon className="h-3.5 w-3.5 text-[#fbbf24]" />
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="hud-surface pointer-events-auto rounded-md px-3.5 py-1.5 text-xs font-medium text-white shadow-md">
                Enter / Space spustit · 1–5 menu nástroje · WASD pohyb · Z/X kamera 90°
              </div>
            </div>
          )}
        </div>
      )}

      {/* MAIN MENU TRANSLUCENT MODAL DRAWER (Settings, Animator, Catalog, Package, Checklist) */}
      {gameMode === 'title' && menuDrawer !== 'none' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Nastavení a nástroje hlavního menu"
        >
          <div className="hud-surface flex max-h-[calc(100vh-48px)] w-[min(1220px,95vw)] flex-col overflow-hidden rounded-2xl shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-white/15 bg-white/[0.04] px-4 py-2.5 sm:px-6">
              <div className="flex items-center gap-1 overflow-x-auto">
                {MENU_DRAWER_TABS.map((tab) => {
                  const active = menuDrawer === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setMenuDrawer(tab.id)}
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
                onClick={() => setMenuDrawer('none')}
                aria-label="Zavřít panel a vrátit se do hlavního menu"
                className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0 hover:bg-white/20"
              >
                <X className="h-3.5 w-3.5" />
                <span>Zpět do menu (Esc)</span>
              </button>
            </div>

            <div className="hud-scroll flex-1 overflow-y-auto p-4 sm:p-6">
              {menuDrawer === 'settings' && (
                <SettingsView
                  config={config}
                  onUpdateConfig={handleUpdateConfig}
                  cameraSettings={cameraSettings}
                  onUpdateCameraSettings={handleUpdateCameraSettings}
                  blurTier={blurTier}
                />
              )}

              {menuDrawer === 'animator' && (
                <AnimatorView
                  hud={hud}
                  config={config}
                  onTriggerClip={handleTriggerClip}
                  onOpenSceneWithClip={handlePlayIn3D}
                />
              )}

              {menuDrawer === 'catalog' && (
                <CatalogView activeClipId={hud.activeClipId} onPlayIn3D={handlePlayIn3D} />
              )}

              {menuDrawer === 'package' && (
                <PackageView
                  config={config}
                  onUpdateConfig={handleUpdateConfig}
                  onDownloadZip={handleDownloadZip}
                  downloading={downloading}
                />
              )}

              {menuDrawer === 'checklist' && (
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

      {/* IN-GAME MINIMAL NON-EDITABLE UTILITY ICONS (Active in Playing mode only) */}
      {gameMode === 'playing' && (
        <div className="pointer-events-none fixed top-4 right-4 z-30 flex items-center gap-1.5">
          <div className="hud-surface pointer-events-auto flex items-center gap-0.5 rounded-lg p-1 shadow-lg">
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
            {playMode === 'game' && (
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
            )}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                handleTogglePause();
              }}
              title="Pauza / Hlavní menu (P / Esc)"
              aria-label="Pauza"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-white/90 transition-colors hover:bg-white/15 hover:text-white"
            >
              <Pause className="h-4 w-4" />
            </button>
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
          <div className="hud-surface w-full max-w-[380px] rounded-2xl border-t-2 border-t-[#f59e0b] p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-white">Pauza</h2>
            <p className="mt-1 text-xs text-white/70">
              {playMode === 'build'
                ? 'Režim stavby gridu je pozastaven.'
                : 'Nastavení a nástroje najdete v hlavním menu.'}
            </p>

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
              {playMode === 'game' && (
                <button
                  type="button"
                  onClick={handleRestart}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restartovat trasu
                </button>
              )}
              <button
                type="button"
                onClick={handleReturnToMenu}
                className="w-full rounded-lg border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-white/90 hover:bg-white/15 hover:text-white"
              >
                Hlavní menu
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
          <div className="hud-surface w-full max-w-[420px] rounded-2xl border-t-2 border-t-[#38bdf8] p-6 text-center shadow-2xl">
            <div className="font-mono text-xs font-semibold tracking-wider text-[#7dd3fc] uppercase">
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
                  onClick={handleReturnToMenu}
                  className="rounded-lg border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
                >
                  Hlavní menu
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
