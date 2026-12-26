import React from 'react';
import { Camera, Gauge, RotateCcw, Sliders } from 'lucide-react';
import { DEFAULT_TRANSITION_CONFIG, type MotionBlurQuality } from '../core/cameraTransition';
import {
  DEFAULT_CAMERA_SETTINGS,
  DEFAULT_CONFIG,
  type MovementConfig,
  type StudioCameraSettings,
} from '../core/types';

interface SettingsViewProps {
  config: MovementConfig;
  onUpdateConfig: (patch: Partial<MovementConfig>) => void;
  cameraSettings: StudioCameraSettings;
  onUpdateCameraSettings: (patch: Partial<StudioCameraSettings>) => void;
  blurTier: MotionBlurQuality;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  config,
  onUpdateConfig,
  cameraSettings,
  onUpdateCameraSettings,
  blurTier,
}) => {
  const handleResetAll = () => {
    onUpdateConfig({
      applyRootMotion: DEFAULT_CONFIG.applyRootMotion,
      walkSpeed: DEFAULT_CONFIG.walkSpeed,
      runSpeed: DEFAULT_CONFIG.runSpeed,
      crouchSpeed: DEFAULT_CONFIG.crouchSpeed,
      jumpHeight: DEFAULT_CONFIG.jumpHeight,
      rotationSpeed: DEFAULT_CONFIG.rotationSpeed,
      gravity: DEFAULT_CONFIG.gravity,
    });
    onUpdateCameraSettings({
      ...DEFAULT_CAMERA_SETTINGS,
      transition: { ...DEFAULT_TRANSITION_CONFIG },
    });
  };

  return (
    <div className="flex flex-col gap-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-3">
        <div>
          <h2 className="font-display text-lg font-bold tracking-tight text-white">
            Nastavení simulace a kamery
          </h2>
          <p className="mt-0.5 text-xs text-white/70">
            Všechny úpravy parametrů se provádějí zde v hlavním menu. Během samotné hry je prostředí pevně uzamčené.
          </p>
        </div>
        <button
          type="button"
          onClick={handleResetAll}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Obnovit výchozí</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Movement & Physics */}
        <section className="rounded-xl border border-white/15 bg-white/[0.06] p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
            <Sliders className="h-4 w-4 text-[#fbbf24]" />
            <span>Pohyb a fyzika</span>
          </div>

          <div className="flex flex-col gap-3.5">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-white/75">Režim pohybu</span>
              <div className="flex rounded-lg border border-white/20 bg-black/35 p-0.5">
                <button
                  type="button"
                  onClick={() => onUpdateConfig({ applyRootMotion: true })}
                  className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                    config.applyRootMotion
                      ? 'bg-[#f59e0b] text-black font-semibold'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  Root Motion
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateConfig({ applyRootMotion: false })}
                  className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                    !config.applyRootMotion
                      ? 'bg-[#f59e0b] text-black font-semibold'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  In-Place
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="flex justify-between text-xs text-white/75">
                  <span>walkSpeed</span>
                  <span className="font-mono tabular-nums text-white">{config.walkSpeed.toFixed(1)} m/s</span>
                </span>
                <input
                  type="range"
                  min={0.8}
                  max={4.0}
                  step={0.1}
                  value={config.walkSpeed}
                  onChange={(e) => onUpdateConfig({ walkSpeed: parseFloat(e.target.value) })}
                  className="studio-slider"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="flex justify-between text-xs text-white/75">
                  <span>runSpeed</span>
                  <span className="font-mono tabular-nums text-white">{config.runSpeed.toFixed(1)} m/s</span>
                </span>
                <input
                  type="range"
                  min={3.0}
                  max={8.5}
                  step={0.1}
                  value={config.runSpeed}
                  onChange={(e) => onUpdateConfig({ runSpeed: parseFloat(e.target.value) })}
                  className="studio-slider"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="flex justify-between text-xs text-white/75">
                  <span>crouchSpeed</span>
                  <span className="font-mono tabular-nums text-white">{config.crouchSpeed.toFixed(1)} m/s</span>
                </span>
                <input
                  type="range"
                  min={0.6}
                  max={2.5}
                  step={0.1}
                  value={config.crouchSpeed}
                  onChange={(e) => onUpdateConfig({ crouchSpeed: parseFloat(e.target.value) })}
                  className="studio-slider"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="flex justify-between text-xs text-white/75">
                  <span>jumpHeight</span>
                  <span className="font-mono tabular-nums text-white">{config.jumpHeight.toFixed(2)} m</span>
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={2.6}
                  step={0.05}
                  value={config.jumpHeight}
                  onChange={(e) => onUpdateConfig({ jumpHeight: parseFloat(e.target.value) })}
                  className="studio-slider"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="flex justify-between text-xs text-white/75">
                  <span>rotationSpeed</span>
                  <span className="font-mono tabular-nums text-white">{config.rotationSpeed.toFixed(1)}</span>
                </span>
                <input
                  type="range"
                  min={4}
                  max={24}
                  step={0.5}
                  value={config.rotationSpeed}
                  onChange={(e) => onUpdateConfig({ rotationSpeed: parseFloat(e.target.value) })}
                  className="studio-slider"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="flex justify-between text-xs text-white/75">
                  <span>gravity</span>
                  <span className="font-mono tabular-nums text-white">{config.gravity.toFixed(1)} m/s²</span>
                </span>
                <input
                  type="range"
                  min={-35}
                  max={-8}
                  step={0.5}
                  value={config.gravity}
                  onChange={(e) => onUpdateConfig({ gravity: parseFloat(e.target.value) })}
                  className="studio-slider"
                />
              </label>
            </div>
          </div>
        </section>

        {/* Isometric Camera & Slerp */}
        <section className="rounded-xl border border-white/15 bg-white/[0.06] p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
            <Camera className="h-4 w-4 text-[#fbbf24]" />
            <span>Izometrická kamera a Slerp</span>
          </div>

          <div className="flex flex-col gap-3.5">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-white/75">Sklon projekce</span>
              <div className="flex rounded-lg border border-white/20 bg-black/35 p-0.5">
                {(['true', 'fake'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onUpdateCameraSettings({ isoProjection: mode })}
                    className={`flex-1 rounded-md py-1.5 font-mono text-xs font-medium transition-colors ${
                      cameraSettings.isoProjection === mode
                        ? 'bg-[#f59e0b] text-black font-semibold'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    {mode === 'true' ? '35.3° True Iso' : '30° Fake Iso'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="flex items-center gap-1.5 text-xs font-medium text-white/75">
                <Gauge className="h-3.5 w-3.5 text-white/55" />
                <span>Rychlost simulace animací</span>
              </span>
              <div className="flex rounded-lg border border-white/20 bg-black/35 p-0.5">
                {[0.25, 0.5, 1.0].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => onUpdateCameraSettings({ timeScale: s })}
                    className={`flex-1 rounded-md py-1.5 font-mono text-xs font-medium transition-colors ${
                      cameraSettings.timeScale === s
                        ? 'bg-[#f59e0b] text-black font-semibold'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    {s}×
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="flex justify-between text-xs text-white/75">
                  <span>Slerp délka</span>
                  <span className="font-mono tabular-nums text-white">
                    {cameraSettings.transition.duration.toFixed(2)} s
                  </span>
                </span>
                <input
                  type="range"
                  min={0.05}
                  max={1.0}
                  step={0.05}
                  value={cameraSettings.transition.duration}
                  onChange={(e) =>
                    onUpdateCameraSettings({
                      transition: {
                        ...cameraSettings.transition,
                        duration: parseFloat(e.target.value),
                      },
                    })
                  }
                  className="studio-slider"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="flex justify-between text-xs text-white/75">
                  <span>blurMax</span>
                  <span className="font-mono tabular-nums text-white">
                    {cameraSettings.transition.blurMax.toFixed(2)}
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={cameraSettings.transition.blurMax}
                  onChange={(e) =>
                    onUpdateCameraSettings({
                      transition: {
                        ...cameraSettings.transition,
                        blurMax: parseFloat(e.target.value),
                      },
                    })
                  }
                  className="studio-slider"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
              <div className="flex flex-wrap items-center gap-5">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-white">
                  <input
                    type="checkbox"
                    checked={cameraSettings.transition.blurEnabled}
                    onChange={(e) =>
                      onUpdateCameraSettings({
                        transition: {
                          ...cameraSettings.transition,
                          blurEnabled: e.target.checked,
                        },
                      })
                    }
                    className="h-4 w-4 rounded border-white/30 accent-[#f59e0b]"
                  />
                  Motion Blur
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-white">
                  <input
                    type="checkbox"
                    checked={cameraSettings.showGizmos}
                    onChange={(e) => onUpdateCameraSettings({ showGizmos: e.target.checked })}
                    className="h-4 w-4 rounded border-white/30 accent-[#f59e0b]"
                  />
                  Zobrazit gizmo
                </label>
              </div>

              <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                <span className="text-white/60">Blur tier</span>
                <span
                  className={`rounded px-2 py-0.5 font-semibold ${
                    blurTier === 'Full'
                      ? 'bg-emerald-500/80 text-black'
                      : blurTier === 'HalfRes'
                        ? 'bg-amber-400/90 text-black'
                        : 'bg-white/20 text-white'
                  }`}
                >
                  {blurTier}
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>

      <div className="rounded-xl border border-white/15 bg-black/35 px-4 py-3 text-xs text-white/75">
        <span className="font-semibold text-white">Ovládání ve hře:</span>{' '}
        WASD pohyb · Shift běh · Space skok · C podřep · E interakce · F úder · Q kryt · Z/X otočení kamery 90° ·
        Kolečko zoom k myši · MMB/RMB posun · Dvojklik zaměření · Home reset kamery · Alt+1..4 záložka kamery · P / Esc pauza.
      </div>
    </div>
  );
};
