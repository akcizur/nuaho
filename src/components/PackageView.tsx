import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, Folder } from 'lucide-react';
import { ROOT_MOTION_DECISIONS } from '../core/catalog';
import { generateUnityPackageFiles } from '../core/unityPackage';
import type { MovementConfig } from '../core/types';

interface PackageViewProps {
  config: MovementConfig;
  onUpdateConfig: (patch: Partial<MovementConfig>) => void;
  onDownloadZip: () => void;
  downloading: boolean;
}

export const PackageView: React.FC<PackageViewProps> = ({
  config,
  onUpdateConfig,
  onDownloadZip,
  downloading,
}) => {
  const files = useMemo(() => generateUnityPackageFiles(config), [config]);
  const [selectedPath, setSelectedPath] = useState<string>(files[0].path);
  const [copied, setCopied] = useState(false);

  const selectedFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(selectedFile.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6 text-white">
      <div className="flex flex-col justify-between gap-3 border-b border-white/15 pb-4 md:flex-row md:items-end">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
            Unity balíček a generátor C# skriptů
          </h2>
          <p className="mt-1 max-w-[66ch] text-xs leading-relaxed text-white/75 sm:text-sm">
            Změny parametrů okamžitě upraví chování postavy ve hře i vygenerované C# skripty,
            Editor wizard a <span className="font-mono text-white">package.json</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={onDownloadZip}
          disabled={downloading}
          className="inline-flex items-center gap-2 rounded-md bg-[#f59e0b] px-4 py-2 text-xs font-semibold text-black whitespace-nowrap shrink-0 hover:bg-[#fbbf24] disabled:opacity-60"
        >
          <Download className="h-4 w-4" />
          <span>{downloading ? 'Připravuji ZIP...' : 'Stáhnout balíček (.zip)'}</span>
        </button>
      </div>

      {/* Live Inspector / Package configuration */}
      <section className="rounded-xl border border-white/15 bg-white/[0.06] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-white">Konfigurace Inspectoru a manifestu</h3>
          <div className="flex rounded-md border border-white/20 bg-white/10 p-0.5">
            <button
              type="button"
              onClick={() => onUpdateConfig({ applyRootMotion: true })}
              className={`rounded px-3 py-1 text-xs font-medium whitespace-nowrap ${
                config.applyRootMotion ? 'bg-[#f59e0b] text-black font-semibold' : 'text-white/80'
              }`}
            >
              Root Motion
            </button>
            <button
              type="button"
              onClick={() => onUpdateConfig({ applyRootMotion: false })}
              className={`rounded px-3 py-1 text-xs font-medium whitespace-nowrap ${
                !config.applyRootMotion ? 'bg-[#f59e0b] text-black font-semibold' : 'text-white/80'
              }`}
            >
              In-Place
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium text-white/70">Název balíčku (UPM)</span>
            <input
              type="text"
              value={config.packageName}
              onChange={(e) => onUpdateConfig({ packageName: e.target.value })}
              className="rounded border border-white/25 bg-black/50 px-2.5 py-1.5 font-mono text-xs text-white focus:border-[#f59e0b] focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium text-white/70">Autor</span>
            <input
              type="text"
              value={config.authorName}
              onChange={(e) => onUpdateConfig({ authorName: e.target.value })}
              className="rounded border border-white/25 bg-black/50 px-2.5 py-1.5 text-xs text-white focus:border-[#f59e0b] focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium text-white/70">Verze</span>
            <input
              type="text"
              value={config.packageVersion}
              onChange={(e) => onUpdateConfig({ packageVersion: e.target.value })}
              className="rounded border border-white/25 bg-black/50 px-2.5 py-1.5 font-mono text-xs text-white focus:border-[#f59e0b] focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium text-white/70">Unity verze</span>
            <select
              value={config.unityVersion}
              onChange={(e) => onUpdateConfig({ unityVersion: e.target.value })}
              className="rounded border border-white/25 bg-black/70 px-2.5 py-1.5 font-mono text-xs text-white focus:border-[#f59e0b] focus:outline-none"
            >
              <option value="2021.3">2021.3 LTS</option>
              <option value="2022.3">2022.3 LTS</option>
              <option value="6000.0">Unity 6 (6000.0)</option>
            </select>
          </label>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-white/15 pt-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ['walkSpeed', 0.8, 4.0, 0.1, 'm/s'],
            ['runSpeed', 3.0, 8.5, 0.1, 'm/s'],
            ['crouchSpeed', 0.5, 2.5, 0.1, 'm/s'],
            ['jumpHeight', 0.5, 2.6, 0.05, 'm'],
            ['gravity', -32, -9.8, 0.5, 'm/s²'],
          ].map(([key, min, max, step, unit]) => {
            const k = key as keyof MovementConfig;
            const val = config[k] as number;
            return (
              <label key={key as string} className="flex flex-col gap-1.5 text-xs">
                <span className="flex justify-between">
                  <span className="font-mono text-white/75">{key as string}</span>
                  <span className="font-mono tabular-nums font-medium text-white">
                    {val.toFixed(1)} {unit as string}
                  </span>
                </span>
                <input
                  type="range"
                  min={min as number}
                  max={max as number}
                  step={step as number}
                  value={val}
                  onChange={(e) => onUpdateConfig({ [k]: parseFloat(e.target.value) })}
                  className="studio-slider"
                />
              </label>
            );
          })}
        </div>
      </section>

      {/* File explorer + Code preview */}
      <section className="grid grid-cols-1 overflow-hidden rounded-xl border border-white/15 bg-white/[0.06] lg:grid-cols-12">
        <aside className="border-b border-white/15 bg-black/35 p-3 lg:col-span-4 lg:border-r lg:border-b-0">
          <div className="mb-2 flex items-center gap-1.5 px-2 text-xs font-semibold text-white">
            <Folder className="h-3.5 w-3.5 text-[#f59e0b]" />
            <span className="truncate font-mono">{config.packageName}/</span>
          </div>
          <div className="flex flex-col gap-0.5">
            {files.map((file) => {
              const active = file.path === selectedFile.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                    active
                      ? 'bg-[#f59e0b] text-black font-semibold'
                      : 'text-white/80 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-80" />
                  <span className="truncate font-mono">{file.path}</span>
                </button>
              );
            })}
          </div>
        </aside>

        <div className="flex flex-col lg:col-span-8">
          <div className="flex items-center justify-between gap-4 border-b border-white/15 bg-white/[0.06] px-4 py-2.5">
            <div className="min-w-0">
              <div className="truncate font-mono text-xs font-semibold text-white">
                {selectedFile.path}
              </div>
              <div className="truncate text-xs text-white/60">{selectedFile.description}</div>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0 hover:bg-white/20"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Zkopírováno' : 'Kopírovat'}</span>
            </button>
          </div>
          <pre className="hud-scroll max-h-[380px] overflow-auto bg-black/70 p-4 font-mono text-xs leading-relaxed text-white/95">
            <code>{selectedFile.content}</code>
          </pre>
        </div>
      </section>

      {/* Root Motion vs In-Place Decision Table */}
      <section className="rounded-xl border border-white/15 bg-white/[0.06] p-4">
        <h3 className="text-sm font-semibold text-white">
          Root Motion vs. In-Place — rozhodovací tabulka
        </h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-white/20 text-xs font-semibold text-white/75">
                <th className="py-2 pr-4">Situace</th>
                <th className="py-2 pr-4">Doporučení</th>
                <th className="py-2">Poznámka</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10 text-xs">
              {ROOT_MOTION_DECISIONS.map((row) => (
                <tr key={row.situation}>
                  <td className="py-2.5 pr-4 font-medium text-white">{row.situation}</td>
                  <td className="py-2.5 pr-4 font-mono text-[#fbbf24]">{row.recommendation}</td>
                  <td className="py-2.5 text-white/70">{row.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
