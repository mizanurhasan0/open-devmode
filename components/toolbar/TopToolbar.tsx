'use client';

import { Link2, Maximize2, Minus, Plus, RotateCcw, Sparkles, Upload } from 'lucide-react';
import { DesignPage, UnitMode } from '@/types/design';

interface TopToolbarProps {
  docName: string;
  docSource: string;
  zoom: number;
  unit: UnitMode;
  pages?: DesignPage[];
  activePageId?: string;
  onPageChange?: (pageId: string) => void;
  onZoomChange: (z: number) => void;
  onResetView: () => void;
  onFitToScreen?: () => void;
  onUnitChange: (u: UnitMode) => void;
  onOpenImport: () => void;
  onLoadDemo: () => void;
}

export function TopToolbar({
  docName,
  docSource,
  zoom,
  unit,
  pages,
  activePageId,
  onPageChange,
  onZoomChange,
  onResetView,
  onFitToScreen,
  onUnitChange,
  onOpenImport,
  onLoadDemo,
}: TopToolbarProps) {
  const stepZoom = (delta: number) => {
    const next = Math.min(4, Math.max(0.1, Number((zoom + delta).toFixed(2))));
    onZoomChange(next);
  };

  return (
    <header className="h-12 bg-slate-950 border-b border-slate-800 px-4 flex items-center justify-between text-slate-200 select-none shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-indigo-500/15 border border-indigo-500/30 px-2 py-0.5 text-xs font-semibold text-indigo-300">
          OpenInspect
        </span>
        <span className="text-sm font-medium text-slate-100 truncate">{docName}</span>
        {pages && pages.length > 1 && (
          <select
            value={activePageId ?? pages[0]?.id ?? ''}
            onChange={(e) => onPageChange?.(e.target.value)}
            aria-label="Select page"
            className="rounded bg-slate-900 border border-slate-700 px-2 py-0.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer max-w-[160px] truncate"
          >
            {pages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        <span className="hidden sm:inline-block rounded bg-slate-900 border border-slate-800 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-slate-400">
          {docSource}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenImport}
          className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 px-2.5 py-1.5 text-xs font-medium text-white transition-colors cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          <Link2 className="w-3.5 h-3.5" />
          <span>Import</span>
        </button>

        <button
          type="button"
          onClick={onLoadDemo}
          className="inline-flex items-center gap-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>Demo</span>
        </button>

        <div className="h-5 w-px bg-slate-800 mx-1" />

        <div className="inline-flex rounded-md bg-slate-900 border border-slate-800 p-0.5">
          {(['px', 'rem'] as const).map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => onUnitChange(u)}
              className={`px-2 py-0.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                unit === u
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {u}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center rounded-md bg-slate-900 border border-slate-800">
          <button
            type="button"
            onClick={() => stepZoom(-0.1)}
            className="p-1.5 text-slate-400 hover:text-white transition-colors cursor-pointer"
            title="Zoom out"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="w-12 text-center text-xs font-mono text-slate-200">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => stepZoom(0.1)}
            className="p-1.5 text-slate-400 hover:text-white transition-colors cursor-pointer"
            title="Zoom in"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onResetView}
            className="border-l border-slate-800 px-2 py-1.5 text-xs text-slate-400 hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer"
            title="Reset view"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="hidden md:inline">Reset</span>
          </button>
          <button
            type="button"
            onClick={() => onFitToScreen?.()}
            className="border-l border-slate-800 px-2 py-1.5 text-xs text-slate-400 hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer"
            title="Fit to screen (Shift+1)"
          >
            <Maximize2 className="w-3 h-3" />
            <span className="hidden md:inline">Fit</span>
          </button>
        </div>
      </div>
    </header>
  );
}
