import React, { useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import { ANIMATION_CLIPS } from '../core/catalog';
import type { AnimationCategory } from '../core/types';

interface CatalogViewProps {
  activeClipId: string | null;
  onPlayIn3D: (clipId: string) => void;
}

const CATEGORIES: Array<'Vše' | AnimationCategory> = [
  'Vše',
  'Lokomoce',
  'Terén',
  'Interakce',
  'Souboj',
];

export const CatalogView: React.FC<CatalogViewProps> = ({ activeClipId, onPlayIn3D }) => {
  const [filter, setFilter] = useState<'Vše' | AnimationCategory>('Vše');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ANIMATION_CLIPS.filter((clip) => {
      if (filter !== 'Vše' && clip.category !== filter) return false;
      if (!q) return true;
      return (
        clip.name.toLowerCase().includes(q) ||
        clip.czechLabel.toLowerCase().includes(q) ||
        clip.description.toLowerCase().includes(q)
      );
    });
  }, [filter, query]);

  return (
    <div className="space-y-5 text-white">
      <div className="flex flex-col justify-between gap-3 border-b border-white/15 pb-4 md:flex-row md:items-end">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
            Knihovna humanoidních animací
          </h2>
          <p className="mt-1 max-w-[65ch] text-xs leading-relaxed text-white/75 sm:text-sm">
            Kompletní sada {ANIMATION_CLIPS.length} klipů rozdělených do 4 kategorií. Rig: Humanoid,
            Bake Into Pose pro root-motion klipy a Loop Time pro cyklické pohyby.
          </p>
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Hledat klip..."
          aria-label="Hledat klip animace"
          className="w-full rounded-md border border-white/25 bg-black/50 px-3.5 py-2 text-sm text-white placeholder:text-white/45 focus:border-[#f59e0b] focus:outline-none md:w-64"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/15 bg-white/[0.06] p-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                filter === cat
                  ? 'bg-[#f59e0b] text-black font-semibold'
                  : 'text-white/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <span className="font-mono text-xs tabular-nums text-white/70">
          Zobrazeno {filtered.length} z {ANIMATION_CLIPS.length} klipů
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-white/15 bg-white/[0.06] p-10 text-center">
          <p className="text-sm font-medium text-white">Žádný klip neodpovídá filtru.</p>
          <button
            type="button"
            onClick={() => {
              setFilter('Vše');
              setQuery('');
            }}
            className="mt-3 text-xs font-medium text-[#fbbf24] hover:underline"
          >
            Zobrazit všechny klipy
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((clip) => {
            const isCurrent = activeClipId === clip.id;
            return (
              <article
                key={clip.id}
                className={`flex flex-col justify-between rounded-xl border bg-white/[0.06] p-4 transition-colors ${
                  isCurrent ? 'border-[#f59e0b]' : 'border-white/15 hover:border-white/35'
                }`}
              >
                <div>
                  <div className="text-[11px] text-white/60">
                    <span>{clip.category}</span>
                    <span aria-hidden="true" className="mx-1.5 text-white/30">·</span>
                    <span className="font-mono tabular-nums">{clip.duration.toFixed(2)} s</span>
                    <span aria-hidden="true" className="mx-1.5 text-white/30">·</span>
                    <span>{clip.loopTime ? 'Loop' : 'Jednorázový'}</span>
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-white">{clip.name}</h3>
                  <p className="text-xs font-medium text-white/80">{clip.czechLabel}</p>
                  <p className="mt-2 text-xs leading-relaxed text-white/65">{clip.description}</p>
                </div>

                <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/12 pt-3">
                  <div className="font-mono text-[11px] text-white/60">
                    <span>Humanoid</span>
                    <span aria-hidden="true" className="mx-1.5 text-white/30">·</span>
                    <span>Bake: {clip.bakeIntoPosePosition ? 'ON' : 'OFF'}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPlayIn3D(clip.id)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#f59e0b] px-3 py-1.5 text-xs font-semibold text-black whitespace-nowrap shrink-0 transition-colors hover:bg-[#fbbf24]"
                  >
                    <Play className="h-3 w-3" />
                    Přehrát v 3D
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
