import React from 'react';
import { RotateCcw } from 'lucide-react';
import { RELEASE_CHECKLIST } from '../core/catalog';

interface ChecklistViewProps {
  checkedIds: Record<string, boolean>;
  onToggle: (id: string) => void;
  onReset: () => void;
}

export const ChecklistView: React.FC<ChecklistViewProps> = ({
  checkedIds,
  onToggle,
  onReset,
}) => {
  const total = RELEASE_CHECKLIST.length;
  const doneCount = RELEASE_CHECKLIST.filter((item) => checkedIds[item.id]).length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  const groups = Array.from(new Set(RELEASE_CHECKLIST.map((i) => i.group)));

  return (
    <div className="space-y-5 text-white">
      <div className="flex flex-col justify-between gap-3 border-b border-white/15 pb-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
            Kontrolní seznam před vydáním
          </h2>
          <p className="mt-1 max-w-[60ch] text-xs leading-relaxed text-white/75 sm:text-sm">
            Ověřte každý bod před zabalením Unity balíčku do projektu nebo Package Manageru.
            Stav se automaticky ukládá v prohlížeči.
          </p>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/20 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Vynulovat seznam
        </button>
      </div>

      <div className="rounded-xl border border-white/15 bg-white/[0.06] p-4">
        <div className="flex items-baseline justify-between gap-4">
          <span className="text-sm font-semibold text-white">Dokončeno kontrol</span>
          <span className="font-mono text-sm font-semibold tabular-nums text-[#fbbf24]">
            {doneCount} / {total} ({pct} %)
          </span>
        </div>
        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full origin-left bg-[#f59e0b] transition-transform duration-200"
            style={{ transform: `scaleX(${total > 0 ? doneCount / total : 0})` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {groups.map((group) => (
          <section key={group} className="rounded-xl border border-white/15 bg-white/[0.06] p-4">
            <h3 className="mb-2 text-sm font-semibold text-white">{group}</h3>
            <ul className="divide-y divide-white/10">
              {RELEASE_CHECKLIST.filter((item) => item.group === group).map((item) => {
                const checked = Boolean(checkedIds[item.id]);
                return (
                  <li key={item.id}>
                    <label className="flex cursor-pointer items-start gap-3 py-2.5 text-xs sm:text-sm">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggle(item.id)}
                        className="mt-0.5 h-4 w-4 rounded border-white/30 accent-[#f59e0b]"
                      />
                      <span className={checked ? 'text-white/45 line-through' : 'text-white/90'}>
                        {item.label}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
};
