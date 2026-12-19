'use client';

import { useState } from 'react';
import { designNodeToSvg } from '@/services/svgExporter';
import { DesignCanvas } from '@/components/canvas/DesignCanvas';
import { ImportModal } from '@/components/import/ImportModal';
import { InspectorPanel } from '@/components/inspector/InspectorPanel';
import { LayerTree } from '@/components/layers/LayerTree';
import { TopToolbar } from '@/components/toolbar/TopToolbar';
import { useDesignInspector } from '@/hooks/useDesignInspector';

export default function HomePage() {
  const [importOpen, setImportOpen] = useState(false);
  const {
    doc,
    selectedId,
    setSelectedId,
    hoveredId,
    setHoveredId,
    selectedNode,
    hoveredNode,
    unit,
    setUnit,
    codeFormat,
    setCodeFormat,
    zoom,
    setZoom,
    pan,
    setPan,
    resetView,
    fitToScreen,
    switchPage,
    toggleReadyForDev,
    searchQuery,
    setSearchQuery,
    figmaToken,
    theme,
    toggleTheme,
    loading,
    error,
    setError,
    loadDemo,
    importFromFigmaUrl,
    importFromJson,
    importFromFigFile,
    importFromWebsiteUrl,
  } = useDesignInspector();

  const handleExportFigmaSvg = () => {
    const svg = designNodeToSvg(doc.root);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'design'}-figma.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyFigmaSvg = async () => {
    const svg = designNodeToSvg(doc.root);
    try {
      await navigator.clipboard.writeText(svg);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col select-none">
      <TopToolbar
        docName={doc.name}
        docSource={doc.source}
        pages={doc.pages}
        activePageId={doc.activePageId}
        onPageChange={switchPage}
        zoom={zoom}
        unit={unit}
        onZoomChange={setZoom}
        onResetView={resetView}
        onFitToScreen={() => fitToScreen()}
        onUnitChange={setUnit}
        onOpenImport={() => {
          setError(null);
          setImportOpen(true);
        }}
        onLoadDemo={loadDemo}
        onExportFigmaSvg={handleExportFigmaSvg}
        onCopyFigmaSvg={handleCopyFigmaSvg}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <main className="flex-1 flex min-h-0 overflow-hidden">
        <LayerTree
          root={doc.root}
          selectedId={selectedId}
          hoveredId={hoveredId}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSelect={setSelectedId}
          onHover={setHoveredId}
        />

        <DesignCanvas
          root={doc.root}
          selectedNode={selectedNode}
          hoveredNode={hoveredNode}
          zoom={zoom}
          pan={pan}
          unit={unit}
          onZoomChange={setZoom}
          onPanChange={setPan}
          onFitToScreen={() => fitToScreen()}
          onSelect={setSelectedId}
          onHover={setHoveredId}
        />

        <InspectorPanel
          doc={doc}
          selectedNode={selectedNode}
          unit={unit}
          codeFormat={codeFormat}
          figmaToken={figmaToken}
          onCodeFormatChange={setCodeFormat}
          onToggleReadyForDev={toggleReadyForDev}
          onSelectNode={setSelectedId}
        />
      </main>

      <ImportModal
        isOpen={importOpen}
        loading={loading}
        error={error}
        onClose={() => setImportOpen(false)}
        onImportUrl={importFromFigmaUrl}
        onImportJson={importFromJson}
        onImportFigFile={importFromFigFile}
        onImportWebsite={importFromWebsiteUrl}
      />
    </div>
  );
}
