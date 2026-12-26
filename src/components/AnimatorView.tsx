import React, { useMemo, useRef, useState } from 'react';
import { computeBlendWeights } from '../core/locomotion';
import type { AnimatorStateId, HudSnapshot, MovementConfig } from '../core/types';

interface AnimatorViewProps {
  hud: HudSnapshot;
  config: MovementConfig;
  onTriggerClip: (clipId: string) => void;
  onOpenSceneWithClip: (clipId: string) => void;
}

const BLEND_NODES: Array<{ key: keyof ReturnType<typeof computeBlendWeights>; label: string; x: number; y: number }> = [
  { key: 'idle', label: 'Idle', x: 0, y: 0 },
  { key: 'walkFwd', label: 'Walk F', x: 0, y: 0.4 },
  { key: 'walkBack', label: 'Walk B', x: 0, y: -0.4 },
  { key: 'walkLeft', label: 'Walk L', x: -0.4, y: 0 },
  { key: 'walkRight', label: 'Walk R', x: 0.4, y: 0 },
  { key: 'runFwd', label: 'Run F', x: 0, y: 1.0 },
  { key: 'runBack', label: 'Run B', x: 0, y: -1.0 },
  { key: 'runLeft', label: 'Run L', x: -1.0, y: 0 },
  { key: 'runRight', label: 'Run R', x: 1.0, y: 0 },
];

const GRAPH_STATES: Array<{ id: AnimatorStateId; title: string; subtitle: string; x: number; y: number }> = [
  { id: 'Jump', title: 'Jump', subtitle: 'trigger Jump', x: 105, y: 60 },
  { id: 'Fall', title: 'Fall', subtitle: 'IsGrounded = false', x: 105, y: 160 },
  { id: 'Land', title: 'Land', subtitle: 'IsGrounded = true', x: 105, y: 260 },
  { id: 'Locomotion', title: 'Locomotion', subtitle: '2D Blend Tree', x: 350, y: 160 },
  { id: 'CrouchBlend', title: 'Crouch Blend', subtitle: 'IsCrouching = true', x: 595, y: 60 },
  { id: 'Interact', title: 'Interact', subtitle: 'trigger Interact', x: 595, y: 160 },
  { id: 'Attack', title: 'Attack', subtitle: 'trigger Attack', x: 595, y: 260 },
];

export const AnimatorView: React.FC<AnimatorViewProps> = ({
  hud,
  config,
  onTriggerClip,
  onOpenSceneWithClip,
}) => {
  const [padPos, setPadPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const padRef = useRef<SVGSVGElement | null>(null);

  const weights = useMemo(() => computeBlendWeights(padPos.x, padPos.y), [padPos]);
  const speed = Math.min(1, Math.hypot(padPos.x, padPos.y));

  const updateFromPointer = (clientX: number, clientY: number) => {
    const svg = padRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2.4 - 1.2;
    const ny = -(((clientY - rect.top) / rect.height) * 2.4 - 1.2);
    const clampedX = Math.max(-1, Math.min(1, nx));
    const clampedY = Math.max(-1, Math.min(1, ny));
    setPadPos({ x: clampedX, y: clampedY });
  };

  return (
    <div className="space-y-6 text-white">
      <div className="flex flex-col justify-between gap-3 border-b border-white/15 pb-4 md:flex-row md:items-end">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
            Animator Controller a 2D Blend Tree
          </h2>
          <p className="mt-1 max-w-[64ch] text-xs leading-relaxed text-white/75 sm:text-sm">
            Interaktivní náhled <span className="font-mono text-white">HumanoidLocomotion.controller</span>.
            Táhněte bodem pro váhy směrového míchání nebo kliknutím na stav přejděte rovnou do hry.
          </p>
        </div>
        <div className="text-xs text-white/65 whitespace-nowrap">
          <span>Transition Duration: {config.transitionDuration.toFixed(2)} s</span>
          <span aria-hidden="true" className="mx-2 text-white/30">·</span>
          <span>Has Exit Time: false</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Interactive 2D Freeform Directional Blend Tree */}
        <section className="rounded-xl border border-white/15 bg-white/[0.06] p-4 lg:col-span-6">
          <div className="mb-3 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-white">
                2D Freeform Directional Blend Tree
              </h3>
              <p className="text-xs text-white/60">
                Osa X: Direction · Osa Y: vpřed / vzad rychlost
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPadPos({ x: 0, y: 0 })}
              className="rounded border border-white/25 bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/20 whitespace-nowrap"
            >
              Vynulovat
            </button>
          </div>

          <div className="relative mx-auto aspect-square w-full max-w-[340px] select-none touch-none">
            <svg
              ref={padRef}
              viewBox="-1.25 -1.25 2.5 2.5"
              className="h-full w-full cursor-crosshair rounded-lg border border-white/20 bg-black/25"
              role="application"
              aria-label="2D Blend Tree ovladač"
              onPointerDown={(e) => {
                setDragging(true);
                e.currentTarget.setPointerCapture(e.pointerId);
                updateFromPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (dragging) updateFromPointer(e.clientX, e.clientY);
              }}
              onPointerUp={() => setDragging(false)}
              onPointerLeave={() => setDragging(false)}
            >
              <circle cx="0" cy="0" r="0.4" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="0.01" strokeDasharray="0.03 0.03" />
              <circle cx="0" cy="0" r="1.0" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="0.012" />
              <line x1="-1.15" y1="0" x2="1.15" y2="0" stroke="rgba(255,255,255,0.16)" strokeWidth="0.01" />
              <line x1="0" y1="-1.15" x2="0" y2="1.15" stroke="rgba(255,255,255,0.16)" strokeWidth="0.01" />

              {BLEND_NODES.map((node) => {
                const w = weights[node.key];
                const svgX = node.x;
                const svgY = -node.y;
                const r = 0.045 + w * 0.065;
                return (
                  <g key={node.key}>
                    {w > 0.02 && (
                      <line
                        x1={padPos.x}
                        y1={-padPos.y}
                        x2={svgX}
                        y2={svgY}
                        stroke="#f59e0b"
                        strokeOpacity={0.3 + w * 0.65}
                        strokeWidth={0.014}
                      />
                    )}
                    <circle
                      cx={svgX}
                      cy={svgY}
                      r={r}
                      fill={w > 0.05 ? '#f59e0b' : 'rgba(255,255,255,0.25)'}
                      fillOpacity={0.3 + w * 0.7}
                      stroke={w > 0.05 ? '#fbbf24' : 'rgba(255,255,255,0.4)'}
                      strokeWidth="0.012"
                    />
                    <text
                      x={svgX}
                      y={svgY + (node.y < -0.5 ? 0.16 : -0.11)}
                      textAnchor="middle"
                      fontSize="0.095"
                      fill="#ffffff"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {node.label}
                    </text>
                  </g>
                );
              })}

              <circle
                cx={padPos.x}
                cy={-padPos.y}
                r="0.065"
                fill="#ffffff"
                stroke="#f59e0b"
                strokeWidth="0.024"
              />
            </svg>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
            {[
              ['Idle', 0, 0],
              ['Walk Fwd', 0, 0.4],
              ['Run Fwd', 0, 1.0],
              ['Walk L', -0.4, 0],
              ['Run R', 1.0, 0],
              ['Diag F/R', 0.7, 0.7],
              ['Walk Back', 0, -0.4],
            ].map(([label, x, y]) => (
              <button
                key={label as string}
                type="button"
                onClick={() => setPadPos({ x: x as number, y: y as number })}
                className="rounded border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/20 whitespace-nowrap"
              >
                {label}
              </button>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-x-4 gap-y-2 border-t border-white/15 pt-3 text-[11px] font-mono tabular-nums">
            {BLEND_NODES.map((node) => {
              const pct = Math.round(weights[node.key] * 100);
              return (
                <div key={node.key}>
                  <div className="flex justify-between text-white/75">
                    <span>{node.label}</span>
                    <span className="text-white">{pct}%</span>
                  </div>
                  <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full origin-left bg-[#f59e0b] transition-transform duration-100"
                      style={{ transform: `scaleX(${weights[node.key]})` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: State Machine Graph + Live Parameters */}
        <section className="flex flex-col gap-5 lg:col-span-6">
          <div className="rounded-xl border border-white/15 bg-white/[0.06] p-4">
            <h3 className="text-sm font-semibold text-white">
              Stavy a přechody Animatoru
            </h3>
            <p className="mb-3 text-xs text-white/60">
              Kliknutím na stav se vrátíte do 3D scény s vybranou akcí.
            </p>

            <svg viewBox="0 0 700 320" className="w-full rounded-lg border border-white/15 bg-black/25">
              <defs>
                <marker id="sm-arrow-dark" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="rgba(255,255,255,0.55)" />
                </marker>
              </defs>

              <g stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" fill="none" markerEnd="url(#sm-arrow-dark)">
                <path d="M 272 145 L 185 68" />
                <path d="M 105 89 L 105 129" />
                <path d="M 105 189 L 105 229" />
                <path d="M 183 252 L 270 175" />
                <path d="M 428 145 L 515 68" />
                <path d="M 428 160 L 515 160" />
                <path d="M 428 175 L 515 252" />
              </g>

              {GRAPH_STATES.map((st) => {
                const isActive = hud.activeState === st.id;
                const w = 156;
                const h = 58;
                const clipMap: Record<string, string> = {
                  Locomotion: 'walk_fwd',
                  CrouchBlend: 'crouch_walk',
                  Jump: 'jump_start',
                  Fall: 'fall_loop',
                  Land: 'jump_land',
                  Interact: 'open_door',
                  Attack: 'punch_r',
                };
                return (
                  <g
                    key={st.id}
                    transform={`translate(${st.x - w / 2}, ${st.y - h / 2})`}
                    className="cursor-pointer"
                    onClick={() => onOpenSceneWithClip(clipMap[st.id] ?? 'idle')}
                  >
                    <rect
                      width={w}
                      height={h}
                      rx={8}
                      fill={isActive ? 'rgba(245,158,11,0.28)' : 'rgba(255,255,255,0.08)'}
                      stroke={isActive ? '#f59e0b' : 'rgba(255,255,255,0.28)'}
                      strokeWidth={isActive ? 2.5 : 1.2}
                    />
                    <text
                      x={12}
                      y={24}
                      fontSize="13"
                      fontWeight="600"
                      fill="#ffffff"
                      fontFamily="Manrope, sans-serif"
                    >
                      {st.title}
                    </text>
                    <text
                      x={12}
                      y={43}
                      fontSize="10.5"
                      fill="rgba(255,255,255,0.72)"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {st.subtitle}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="rounded-xl border border-white/15 bg-white/[0.06] p-4">
            <h3 className="text-sm font-semibold text-white">Parametry Animatoru</h3>
            <div className="mt-2 divide-y divide-white/10 text-xs font-mono tabular-nums">
              {[
                ['float', 'Speed', speed.toFixed(2), '0–1 normalizovaná rychlost'],
                ['float', 'Direction', padPos.x.toFixed(2), '-1..1 boční složka'],
                ['bool', 'IsGrounded', String(hud.isGrounded), 'GroundDetector.SphereCast'],
                ['bool', 'IsCrouching', String(hud.isCrouching), 'toggle klávesou C'],
              ].map(([type, name, val, desc]) => (
                <div key={name} className="grid grid-cols-12 items-center gap-2 py-2">
                  <span className="col-span-2 text-white/55">{type}</span>
                  <span className="col-span-4 font-semibold text-white">{name}</span>
                  <span className="col-span-2 font-semibold text-[#fbbf24]">{val}</span>
                  <span className="col-span-4 font-sans text-white/65">{desc}</span>
                </div>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap gap-2 border-t border-white/15 pt-3">
              {[
                ['Trigger Jump', 'jump_start'],
                ['Trigger Interact', 'open_door'],
                ['Trigger Attack', 'punch_l'],
              ].map(([label, clipId]) => (
                <button
                  key={clipId}
                  type="button"
                  onClick={() => onTriggerClip(clipId)}
                  className="rounded-md bg-[#f59e0b] px-3 py-1.5 text-xs font-semibold text-black hover:bg-[#fbbf24] whitespace-nowrap"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
