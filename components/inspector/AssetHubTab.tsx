'use client';

import { useMemo, useState } from 'react';
import { Crosshair, Download, FileJson, Loader2 } from 'lucide-react';
import { DesignDocument, DesignNode } from '@/types/design';

interface AssetHubTabProps {
  doc: DesignDocument;
  figmaToken: string;
  onSelectNode: (id: string) => void;
}

function isExportableNode(node: DesignNode): boolean {
  return Boolean(
    node.exportable ||
      node.imageUrl ||
      node.type === 'COMPONENT' ||
      node.type === 'INSTANCE' ||
      node.type === 'VECTOR'
  );
}

function collectExportableNodes(node: DesignNode, acc: DesignNode[] = []): DesignNode[] {
  if (isExportableNode(node)) {
    acc.push(node);
  }
  for (const child of node.children) {
    collectExportableNodes(child, acc);
  }
  return acc;
}

export function AssetHubTab({ doc, figmaToken, onSelectNode }: AssetHubTabProps) {
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const assets = useMemo(() => collectExportableNodes(doc.root), [doc.root]);
  const canExport = doc.source === 'figma-api' && Boolean(doc.fileKey) && Boolean(figmaToken);

  const handleExport = async (nodeId: string, format: 'svg' | 'png') => {
    if (!doc.fileKey || !figmaToken) return;
    const key = `${nodeId}:${format}`;
    setExportingKey(key);
    setExportError(null);
    try {
      const res = await fetch('/api/figma/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileKey: doc.fileKey,
          nodeId,
          token: figmaToken,
          format,
          scale: format === 'png' ? 2 : 1,
        }),
      });
      const data = (await res.json()) as { imageUrl?: string; error?: string };
      if (!res.ok || !data.imageUrl) {
        throw new Error(data.error || 'Export failed');
      }
      window.open(data.imageUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExportingKey(null);
    }
  };

  const handleDownloadManifest = () => {
    const manifest = {
      document: doc.name,
      source: doc.source,
      fileKey: doc.fileKey ?? null,
      count: assets.length,
      assets: assets.map((n) => ({
        id: n.id,
        name: n.name,
        type: n.type,
        width: Math.round(n.bounds.width),
        height: Math.round(n.bounds.height),
        exportable: Boolean(n.exportable),
        imageUrl: n.imageUrl ?? null,
      })),
    };
    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'design'}-assets.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Assets ({assets.length})
        </span>
        <button
          type="button"
          onClick={handleDownloadManifest}
          disabled={assets.length === 0}
          className="inline-flex items-center gap-1.5 rounded bg-slate-100 hover:bg-slate-200 border border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
        >
          <FileJson className="w-3.5 h-3.5" />
          Download Manifest (.json)
        </button>
      </div>

      {exportError && <p className="text-[11px] text-rose-600 dark:text-rose-400">{exportError}</p>}

      {assets.length === 0 ? (
        <p className="text-xs text-slate-500 text-center py-8">
          No exportable assets or components found.
        </p>
      ) : (
        <div className="space-y-2">
          {assets.map((asset) => {
            const svgKey = `${asset.id}:svg`;
            const pngKey = `${asset.id}:png`;
            return (
              <div
                key={asset.id}
                className="rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                      {asset.name}
                    </p>
                    <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      {asset.type} · {Math.round(asset.bounds.width)}×{Math.round(asset.bounds.height)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectNode(asset.id)}
                    className="inline-flex items-center gap-1 rounded bg-slate-100 hover:bg-slate-200 border border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 shrink-0 cursor-pointer"
                    title="Focus layer"
                  >
                    <Crosshair className="w-3 h-3" />
                    Focus
                  </button>
                </div>

                {canExport && (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={exportingKey !== null}
                      onClick={() => handleExport(asset.id, 'svg')}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded bg-slate-100 hover:bg-slate-200 border border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
                    >
                      {exportingKey === svgKey ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3" />
                      )}
                      SVG
                    </button>
                    <button
                      type="button"
                      disabled={exportingKey !== null}
                      onClick={() => handleExport(asset.id, 'png')}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded bg-slate-100 hover:bg-slate-200 border border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
                    >
                      {exportingKey === pngKey ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3" />
                      )}
                      PNG 2x
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
