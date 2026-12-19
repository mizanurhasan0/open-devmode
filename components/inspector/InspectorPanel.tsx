'use client';

import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, Download, Loader2, Sparkles } from 'lucide-react';
import { AssetHubTab } from '@/components/inspector/AssetHubTab';
import { BoxModelView } from '@/components/inspector/BoxModelView';
import { CopyButton } from '@/components/shared/CopyButton';
import {
  calculateContrast,
  formatUnit,
  generateCode,
  generateTokensCss,
  generateTokensJson,
  generateTokensTailwind,
} from '@/services/codeGenerator';
import { CodeFormat, DesignDocument, DesignNode, UnitMode } from '@/types/design';

interface InspectorPanelProps {
  doc: DesignDocument;
  selectedNode: DesignNode | null;
  unit: UnitMode;
  codeFormat: CodeFormat;
  figmaToken: string;
  onCodeFormatChange: (f: CodeFormat) => void;
  onToggleReadyForDev?: (id: string) => void;
  onSelectNode?: (id: string) => void;
}

const CODE_FORMAT_TABS: { id: CodeFormat; label: string }[] = [
  { id: 'css', label: 'CSS' },
  { id: 'tailwind', label: 'Tailwind' },
  { id: 'jsx', label: 'JSX' },
  { id: 'flutter', label: 'Flutter' },
  { id: 'swiftui', label: 'SwiftUI' },
];

export function InspectorPanel({
  doc,
  selectedNode,
  unit,
  codeFormat,
  figmaToken,
  onCodeFormatChange,
  onToggleReadyForDev,
  onSelectNode,
}: InspectorPanelProps) {
  const [tab, setTab] = useState<'inspect' | 'assets' | 'tokens'>('inspect');
  const [exporting, setExporting] = useState<'svg' | 'png' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiProvider, setAiProvider] = useState<'gemini' | 'openai'>('gemini');
  const [aiApiKey, setAiApiKey] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiCode, setAiCode] = useState('');
  const [aiError, setAiError] = useState<string | null>(null);

  const handleExport = async (format: 'svg' | 'png') => {
    if (!selectedNode || !doc.fileKey || !figmaToken) return;
    setExporting(format);
    setExportError(null);
    try {
      const res = await fetch('/api/figma/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileKey: doc.fileKey,
          nodeId: selectedNode.id,
          token: figmaToken,
          format,
          scale: format === 'png' ? 2 : 1,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.imageUrl) {
        throw new Error(data.error || 'Export failed');
      }
      window.open(data.imageUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(null);
    }
  };

  const handleGenerateAiCode = async () => {
    if (!selectedNode || !aiApiKey.trim()) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/codegen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: aiProvider,
          apiKey: aiApiKey.trim(),
          node: selectedNode,
        }),
      });
      const data = (await res.json()) as { code?: string; error?: string };
      if (!res.ok || !data.code) {
        throw new Error(data.error || 'AI code generation failed');
      }
      setAiCode(data.code);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI code generation failed');
    } finally {
      setAiLoading(false);
    }
  };

  const canExport = doc.source === 'figma-api' && Boolean(doc.fileKey) && Boolean(figmaToken);
  const codeSnippet = selectedNode ? generateCode(selectedNode, codeFormat, unit) : '';
  const textContrast =
    selectedNode?.type === 'TEXT' && selectedNode.fills[0]
      ? calculateContrast(selectedNode.fills[0].hex, doc.root.fills[0]?.hex ?? '#0F172A')
      : null;

  return (
    <aside className="w-80 bg-white dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 flex flex-col text-slate-800 dark:text-slate-200 h-full overflow-hidden shrink-0">
      <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 shrink-0">
        {(['inspect', 'assets', 'tokens'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`flex-1 py-2.5 text-xs font-medium capitalize border-b-2 transition-colors cursor-pointer ${
              tab === t
                ? 'border-indigo-600 dark:border-indigo-500 text-indigo-600 dark:text-indigo-300 bg-white dark:bg-slate-900'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {tab === 'inspect' ? (
          selectedNode ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {selectedNode.name}
                </h3>
                <div className="flex items-center gap-1.5 shrink-0">
                  {onToggleReadyForDev && (
                    <button
                      type="button"
                      onClick={() => onToggleReadyForDev(selectedNode.id)}
                      aria-pressed={Boolean(selectedNode.readyForDev)}
                      title="Ready for Dev"
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium border transition-colors cursor-pointer ${
                        selectedNode.readyForDev
                          ? 'bg-emerald-500/15 dark:bg-emerald-500/20 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Ready for Dev</span>
                    </button>
                  )}
                  <span className="rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-1.5 py-0.5 text-[10px] font-mono text-indigo-600 dark:text-indigo-300">
                    {selectedNode.type}
                  </span>
                </div>
              </div>

              <section className="space-y-2">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Layout &amp; Bounds
                </h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {[
                    ['X', selectedNode.bounds.x],
                    ['Y', selectedNode.bounds.y],
                    ['W', selectedNode.bounds.width],
                    ['H', selectedNode.bounds.height],
                  ].map(([label, val]) => (
                    <div
                      key={String(label)}
                      className="flex items-center justify-between rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5"
                    >
                      <span className="text-slate-500 font-medium">{label}</span>
                      <span className="font-mono text-slate-800 dark:text-slate-200">
                        {formatUnit(Number(val), unit)}
                      </span>
                    </div>
                  ))}
                </div>

                <BoxModelView node={selectedNode} unit={unit} />

                {selectedNode.layout && selectedNode.layout.mode !== 'NONE' && (
                  <div className="rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Auto-Layout</span>
                      <span className="font-mono text-slate-800 dark:text-slate-200">
                        {selectedNode.layout.mode}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Gap</span>
                      <span className="font-mono text-slate-800 dark:text-slate-200">
                        {formatUnit(selectedNode.layout.gap, unit)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Padding</span>
                      <span className="font-mono text-slate-800 dark:text-slate-200">
                        {[
                          selectedNode.layout.paddingTop,
                          selectedNode.layout.paddingRight,
                          selectedNode.layout.paddingBottom,
                          selectedNode.layout.paddingLeft,
                        ]
                          .map((p) => formatUnit(p, unit))
                          .join(' ')}
                      </span>
                    </div>
                  </div>
                )}
              </section>

              {(selectedNode.fills.length > 0 ||
                selectedNode.strokes.length > 0 ||
                selectedNode.textStyle) && (
                <section className="space-y-2">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Colors &amp; Typography
                  </h4>

                  {selectedNode.fills.map((fill, idx) => (
                    <div
                      key={`${fill.hex}-${idx}`}
                      className="flex items-center justify-between rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-4 h-4 rounded border border-slate-300 dark:border-slate-700 shrink-0"
                          style={{ backgroundColor: fill.rgba }}
                        />
                        <span className="text-xs font-mono text-slate-800 dark:text-slate-200 truncate">
                          {fill.hex}
                        </span>
                      </div>
                      <CopyButton text={fill.hex} />
                    </div>
                  ))}

                  {selectedNode.strokes.map((stroke, idx) => (
                    <div
                      key={`${stroke.color.hex}-${idx}`}
                      className="flex items-center justify-between rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-4 h-4 rounded border-2 shrink-0"
                          style={{ borderColor: stroke.color.hex }}
                        />
                        <span className="text-xs font-mono text-slate-800 dark:text-slate-200 truncate">
                          {stroke.color.hex} ({formatUnit(stroke.width, unit)})
                        </span>
                      </div>
                      <CopyButton text={stroke.color.hex} />
                    </div>
                  ))}

                  {selectedNode.textStyle && (
                    <div className="rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 text-xs space-y-1">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">Font</span>
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {selectedNode.textStyle.fontFamily}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Size / Weight</span>
                        <span className="font-mono text-slate-800 dark:text-slate-200">
                          {formatUnit(selectedNode.textStyle.fontSize, unit)} /{' '}
                          {selectedNode.textStyle.fontWeight}
                        </span>
                      </div>
                    </div>
                  )}

                  {textContrast && (
                    <div className="flex items-center justify-between rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs">
                      <span className="text-slate-500 dark:text-slate-400">Contrast</span>
                      <div className="flex items-center gap-1.5 font-mono text-[11px]">
                        <span className="text-slate-800 dark:text-slate-200">
                          {textContrast.ratio}:1
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            textContrast.aa
                              ? 'bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/15 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          AA {textContrast.aa ? 'Pass' : 'Fail'}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            textContrast.aaa
                              ? 'bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/15 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          AAA {textContrast.aaa ? 'Pass' : 'Fail'}
                        </span>
                      </div>
                    </div>
                  )}
                </section>
              )}

              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Code
                  </h4>
                  <CopyButton text={codeSnippet} label="Copy" />
                </div>

                <div className="inline-flex w-full rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-0.5">
                  {CODE_FORMAT_TABS.map(({ id, label }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onCodeFormatChange(id)}
                      className={`flex-1 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                        codeFormat === id
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs dark:shadow-none'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <pre className="rounded-md bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 text-[11px] font-mono text-slate-800 dark:text-slate-200 overflow-x-auto whitespace-pre-wrap break-all">
                  {codeSnippet}
                </pre>
              </section>

              {canExport && (
                <section className="space-y-2">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Asset Export
                  </h4>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={exporting !== null}
                      onClick={() => handleExport('svg')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
                    >
                      {exporting === 'svg' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      SVG
                    </button>
                    <button
                      type="button"
                      disabled={exporting !== null}
                      onClick={() => handleExport('png')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
                    >
                      {exporting === 'png' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      PNG 2x
                    </button>
                  </div>
                  {exportError && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400">{exportError}</p>
                  )}
                </section>
              )}

              <section className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
                <button
                  type="button"
                  onClick={() => setAiOpen((prev) => !prev)}
                  className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
                    AI Component Export (BYOK)
                  </span>
                  {aiOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </button>

                {aiOpen && (
                  <div className="px-3 pb-3 pt-1 space-y-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex gap-2">
                      <select
                        value={aiProvider}
                        onChange={(e) => setAiProvider(e.target.value as 'gemini' | 'openai')}
                        className="rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2 py-1 text-xs text-slate-900 dark:text-slate-200"
                      >
                        <option value="gemini">Gemini</option>
                        <option value="openai">OpenAI</option>
                      </select>
                      <input
                        type="password"
                        value={aiApiKey}
                        onChange={(e) => setAiApiKey(e.target.value)}
                        placeholder="Enter API key..."
                        className="flex-1 min-w-0 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2 py-1 text-xs text-slate-900 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={aiLoading || !aiApiKey.trim()}
                      onClick={handleGenerateAiCode}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 py-1.5 text-xs font-medium text-white cursor-pointer"
                    >
                      {aiLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      Generate React Code
                    </button>

                    {aiError && <p className="text-[11px] text-rose-600 dark:text-rose-400">{aiError}</p>}

                    {aiCode && (
                      <div className="space-y-1.5">
                        <div className="flex justify-end">
                          <CopyButton text={aiCode} label="Copy" />
                        </div>
                        <pre className="rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-2.5 text-[11px] font-mono text-slate-800 dark:text-slate-200 overflow-x-auto whitespace-pre-wrap break-all max-h-48">
                          {aiCode}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </section>
            </>
          ) : (
            <p className="text-xs text-slate-500 text-center py-8">
              Select a layer to inspect its properties and code.
            </p>
          )
        ) : tab === 'assets' ? (
          <AssetHubTab
            doc={doc}
            figmaToken={figmaToken}
            onSelectNode={(id) => {
              onSelectNode?.(id);
              setTab('inspect');
            }}
          />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-1.5">
              <CopyButton
                text={generateTokensCss(doc.tokens)}
                label="Copy CSS"
                className="justify-center py-1.5 text-[11px]"
              />
              <CopyButton
                text={generateTokensTailwind(doc.tokens)}
                label="Tailwind Config"
                className="justify-center py-1.5 text-[11px]"
              />
              <CopyButton
                text={generateTokensJson(doc.tokens)}
                label="JSON"
                className="justify-center py-1.5 text-[11px]"
              />
            </div>

            <section className="space-y-2">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Colors ({doc.tokens.colors.length})
              </h4>
              <div className="space-y-1.5">
                {doc.tokens.colors.map((c, idx) => (
                  <div
                    key={`${c.hex}-${idx}`}
                    className="flex items-center justify-between rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-4 h-4 rounded border border-slate-300 dark:border-slate-700 shrink-0"
                        style={{ backgroundColor: c.rgba }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs text-slate-800 dark:text-slate-200 truncate">
                          {c.name}
                        </p>
                        <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                          {c.hex}
                        </p>
                      </div>
                    </div>
                    <CopyButton text={c.hex} />
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-2">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Typography ({doc.tokens.typography.length})
              </h4>
              <div className="space-y-1.5">
                {doc.tokens.typography.map((t, idx) => (
                  <div
                    key={`${t.name}-${idx}`}
                    className="rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs"
                  >
                    <p className="text-slate-800 dark:text-slate-200 font-medium truncate">
                      {t.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      {t.style.fontFamily} · {formatUnit(t.style.fontSize, unit)} ·{' '}
                      {t.style.fontWeight}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-2">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Border Radii ({doc.tokens.radii.length})
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {doc.tokens.radii.map((r, idx) => (
                  <span
                    key={`${r}-${idx}`}
                    className="rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2 py-1 text-xs font-mono text-slate-800 dark:text-slate-200"
                  >
                    {formatUnit(r, unit)}
                  </span>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </aside>
  );
}
