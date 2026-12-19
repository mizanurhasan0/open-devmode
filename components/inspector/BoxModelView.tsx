'use client';

import { formatUnit } from '@/services/codeGenerator';
import { DesignNode, UnitMode } from '@/types/design';

interface BoxModelViewProps {
  node: DesignNode;
  unit: UnitMode;
}

export function BoxModelView({ node, unit }: BoxModelViewProps) {
  const pt = node.layout?.paddingTop ?? 0;
  const pr = node.layout?.paddingRight ?? 0;
  const pb = node.layout?.paddingBottom ?? 0;
  const pl = node.layout?.paddingLeft ?? 0;
  const gap = node.layout?.gap ?? 0;

  return (
    <div className="space-y-1.5">
      <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 p-2 text-[10px] font-mono text-emerald-300">
        <div className="flex items-center justify-between mb-1">
          <span className="uppercase tracking-wider text-emerald-400/80 font-sans font-semibold">
            Padding
          </span>
          <span>{formatUnit(pt, unit)}</span>
          <span className="w-10" />
        </div>

        <div className="flex items-center gap-1.5">
          <span className="w-10 text-center shrink-0">{formatUnit(pl, unit)}</span>
          <div className="flex-1 rounded border border-indigo-500/40 bg-indigo-500/15 py-2 px-1.5 text-center">
            <div className="text-[9px] uppercase tracking-wider text-indigo-300/80 font-sans font-semibold">
              Content
            </div>
            <div className="text-[11px] text-indigo-200 font-medium">
              {formatUnit(node.bounds.width, unit)} × {formatUnit(node.bounds.height, unit)}
            </div>
          </div>
          <span className="w-10 text-center shrink-0">{formatUnit(pr, unit)}</span>
        </div>

        <div className="mt-1 text-center">{formatUnit(pb, unit)}</div>
      </div>

      {gap > 0 && (
        <div className="flex items-center justify-between rounded bg-slate-900 border border-slate-800 px-2.5 py-1 text-[11px]">
          <span className="text-slate-400">Gap</span>
          <span className="font-mono text-amber-300">{formatUnit(gap, unit)}</span>
        </div>
      )}
    </div>
  );
}
