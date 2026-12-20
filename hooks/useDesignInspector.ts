'use client';

import { useCallback, useMemo, useState } from 'react';
import { createDemoDocument, extractTokens, normalizeFigmaResponse } from '@/services/figmaNormalizer';
import { parseFigFile } from '@/services/figParser';
import { CodeFormat, DesignDocument, DesignNode, UnitMode } from '@/types/design';

function findNodeById(node: DesignNode, id: string | null): DesignNode | null {
  if (!id) return null;
  if (node.id === id) return node;
  for (const child of node.children) {
    const found = findNodeById(child, id);
    if (found) return found;
  }
  return null;
}

function toggleNodeReady(node: DesignNode, targetId: string): DesignNode {
  if (node.id === targetId) return { ...node, readyForDev: !node.readyForDev };
  return { ...node, children: node.children.map((c) => toggleNodeReady(c, targetId)) };
}

export function useDesignInspector() {
  const [doc, setDoc] = useState<DesignDocument>(() => createDemoDocument());
  const [selectedId, setSelectedId] = useState<string | null>('card-pro');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [unit, setUnit] = useState<UnitMode>('px');
  const [codeFormat, setCodeFormat] = useState<CodeFormat>('tailwind');
  const [zoom, setZoom] = useState<number>(0.85);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 80, y: 48 });
  const [searchQuery, setSearchQuery] = useState('');
  const [figmaToken, setFigmaToken] = useState('');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedNode = useMemo(() => findNodeById(doc.root, selectedId), [doc.root, selectedId]);
  const hoveredNode = useMemo(() => findNodeById(doc.root, hoveredId), [doc.root, hoveredId]);

  const fitToScreen = useCallback((rootNode?: DesignNode) => {
    const target = rootNode ?? doc.root;
    const w = Math.max(target.bounds.width, 320);
    const h = Math.max(target.bounds.height, 240);
    const availW = typeof window !== 'undefined' ? Math.max(window.innerWidth - 576, 400) : 720;
    const availH = typeof window !== 'undefined' ? Math.max(window.innerHeight - 112, 300) : 580;
    const nextZoom = Math.min(Math.max(Math.min(availW / w, availH / h) * 0.9, 0.08), 1.25);
    setZoom(Math.round(nextZoom * 100) / 100);
    setPan({
      x: Math.round((availW - w * nextZoom) / 2),
      y: Math.round(Math.max((availH - h * nextZoom) / 2, 24)),
    });
  }, [doc.root]);

  const resetView = useCallback(() => fitToScreen(doc.root), [doc.root, fitToScreen]);

  const loadDemo = useCallback(() => {
    const demo = createDemoDocument();
    setDoc(demo);
    setSelectedId('card-pro');
    setError(null);
    fitToScreen(demo.root);
  }, [fitToScreen]);

  const switchPage = useCallback((pageId: string) => {
    setDoc((prev) => {
      const page = prev.pages?.find((p) => p.id === pageId);
      if (!page) return prev;
      setSelectedId(page.root.children[0]?.id ?? page.root.id);
      fitToScreen(page.root);
      return { ...prev, root: page.root, activePageId: page.id, tokens: extractTokens(page.root) };
    });
  }, [fitToScreen]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next === 'dark');
      }
      try {
        localStorage.setItem('openinspect_theme', next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const toggleReadyForDev = useCallback((nodeId: string) => {
    setDoc((prev) => ({ ...prev, root: toggleNodeReady(prev.root, nodeId) }));
  }, []);

  const importFromFigmaUrl = useCallback(
    async (url: string, token: string) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/figma/file', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, token }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to fetch Figma file');
        setFigmaToken(token);
        setDoc(data.document);
        setSelectedId(data.document.root.children[0]?.id ?? data.document.root.id);
        fitToScreen(data.document.root);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error');
        return false;
      } finally {
        setLoading(false);
      }
    },
    [fitToScreen]
  );

  const importFromJson = useCallback(
    (jsonText: string) => {
      setError(null);
      try {
        const parsed = JSON.parse(jsonText);
        const normalized = normalizeFigmaResponse(parsed, 'json');
        setDoc(normalized);
        setSelectedId(normalized.root.children[0]?.id ?? normalized.root.id);
        fitToScreen(normalized.root);
        return true;
      } catch {
        setError('Invalid JSON format. Paste valid Figma JSON.');
        return false;
      }
    },
    [fitToScreen]
  );

  const importFromFigFile = useCallback(
    async (file: File) => {
      setLoading(true);
      setError(null);
      try {
        const parsed = await parseFigFile(file);
        setDoc(parsed);
        setSelectedId(parsed.root.id);
        fitToScreen(parsed.root);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to parse .fig file');
        return false;
      } finally {
        setLoading(false);
      }
    },
    [fitToScreen]
  );

  const importFromWebsiteUrl = useCallback(
    async (url: string, viewport: 'desktop' | 'mobile' = 'desktop') => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/website/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, viewport }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to convert website');
        setDoc(data.document);
        setSelectedId(data.document.root.children[0]?.id ?? data.document.root.id);
        fitToScreen(data.document.root);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error');
        return false;
      } finally {
        setLoading(false);
      }
    },
    [fitToScreen]
  );

  return {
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
  };
}
