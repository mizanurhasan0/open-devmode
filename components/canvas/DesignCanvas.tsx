'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatUnit } from '@/services/codeGenerator';
import { measureDistance } from '@/services/measurement';
import { DesignNode, UnitMode } from '@/types/design';

export interface DesignCanvasProps {
  root: DesignNode;
  selectedNode: DesignNode | null;
  hoveredNode: DesignNode | null;
  zoom: number;
  pan: { x: number; y: number };
  unit: UnitMode;
  onZoomChange: (z: number) => void;
  onPanChange: (p: { x: number; y: number }) => void;
  onSelect: (id: string | null) => void;
  onHover: (id: string | null) => void;
  onFitToScreen?: () => void;
}

const MIN_ZOOM = 0.08;
const MAX_ZOOM = 3;

function getBorderRadius(node: DesignNode): string | undefined {
  if (typeof node.cornerRadius === 'number' && node.cornerRadius > 0) {
    return `${node.cornerRadius}px`;
  }
  if (Array.isArray(node.cornerRadius)) {
    return node.cornerRadius.map((r) => `${r}px`).join(' ');
  }
  if (node.type === 'ELLIPSE') {
    return '9999px';
  }
  return undefined;
}

function getBoxShadow(node: DesignNode): string | undefined {
  const shadows: string[] = [];

  if (node.strokes.length > 0) {
    for (const s of node.strokes) {
      const color = s.color.opacity < 1 ? s.color.rgba : s.color.hex;
      shadows.push(`inset 0 0 0 ${s.width}px ${color}`);
    }
  }

  if (node.effects && node.effects.length > 0) {
    for (const e of node.effects) {
      shadows.push(
        `${e.type === 'INNER_SHADOW' ? 'inset ' : ''}${e.x}px ${e.y}px ${e.blur}px ${e.spread}px ${e.color}`
      );
    }
  }

  return shadows.length > 0 ? shadows.join(', ') : undefined;
}

const TEXT_ALIGN_MAP = {
  LEFT: 'left',
  CENTER: 'center',
  RIGHT: 'right',
  JUSTIFIED: 'justify',
} as const;

interface CanvasNodeProps {
  node: DesignNode;
  parentBounds: { x: number; y: number };
  isHitboxOnly?: boolean;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}

function CanvasNode({ node, parentBounds, isHitboxOnly = false, onSelect, onHover }: CanvasNodeProps) {
  if (!node.visible) return null;

  const left = node.bounds.x - parentBounds.x;
  const top = node.bounds.y - parentBounds.y;
  const fill = node.fills[0];
  const fillColor = fill ? (fill.opacity < 1 ? fill.rgba : fill.hex) : undefined;
  const isText = node.type === 'TEXT';
  const hasFrameRender = Boolean(node.frameRenderUrl);

  const style: React.CSSProperties = {
    position: 'absolute',
    left,
    top,
    width: node.bounds.width,
    height: node.bounds.height,
    opacity: isHitboxOnly ? 1 : node.opacity,
    borderRadius: getBorderRadius(node),
    boxShadow: isHitboxOnly ? undefined : getBoxShadow(node),
    backgroundColor: !isHitboxOnly && !hasFrameRender && !isText ? fillColor : undefined,
    color: !isHitboxOnly && isText ? fillColor : undefined,
    overflow: node.clipsContent || hasFrameRender ? 'hidden' : undefined,
    transform: !isHitboxOnly && node.rotation ? `rotate(${node.rotation}deg)` : undefined,
    boxSizing: 'border-box',
  };

  if (isText && node.textStyle) {
    const t = node.textStyle;
    style.fontFamily = `'${t.fontFamily}', sans-serif`;
    style.fontSize = `${t.fontSize}px`;
    style.fontWeight = t.fontWeight;
    if (t.lineHeight) style.lineHeight = `${t.lineHeight}px`;
    if (t.letterSpacing) style.letterSpacing = `${t.letterSpacing}px`;
    if (t.textAlign) style.textAlign = TEXT_ALIGN_MAP[t.textAlign];
    style.whiteSpace = 'pre-wrap';
    style.overflowWrap = 'break-word';
  }

  return (
    <div
      style={style}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(node.id);
      }}
      onMouseOver={(e) => {
        e.stopPropagation();
        onHover(node.id);
      }}
    >
      {(node.frameRenderUrl || (!isHitboxOnly && node.imageUrl)) && (
        <img
          src={node.frameRenderUrl ?? node.imageUrl}
          alt={node.name}
          className={`w-full h-full pointer-events-none select-none ${
            node.frameRenderUrl ? 'object-contain' : 'object-cover'
          }`}
        />
      )}
      {node.readyForDev && (
        <span className="pointer-events-none absolute left-0 -top-5 z-10 rounded-full bg-emerald-500 px-1.5 py-0.5 text-[9px] font-semibold leading-none text-slate-950 shadow-sm">
          Ready
        </span>
      )}
      {!isHitboxOnly && !hasFrameRender && isText ? node.characters : null}
      {node.children.map((child) => (
        <CanvasNode
          key={child.id}
          node={child}
          parentBounds={node.bounds}
          isHitboxOnly={isHitboxOnly || hasFrameRender}
          onSelect={onSelect}
          onHover={onHover}
        />
      ))}
    </div>
  );
}

export function DesignCanvas({
  root,
  selectedNode,
  hoveredNode,
  zoom,
  pan,
  unit,
  onZoomChange,
  onPanChange,
  onSelect,
  onHover,
  onFitToScreen,
}: DesignCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const didDragRef = useRef(false);

  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  useEffect(() => {
    zoomRef.current = zoom;
    panRef.current = pan;
  }, [zoom, pan]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }
      if (e.shiftKey && (e.code === 'Digit1' || e.key === '!')) {
        e.preventDefault();
        onFitToScreen?.();
        return;
      }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        onZoomChange(Math.min(MAX_ZOOM, Number((zoomRef.current + 0.1).toFixed(2))));
        return;
      }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key === '-') {
        e.preventDefault();
        onZoomChange(Math.max(MIN_ZOOM, Number((zoomRef.current - 0.1).toFixed(2))));
        return;
      }
      if (e.key === 'Escape') {
        onSelect(null);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [onFitToScreen, onZoomChange, onSelect]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const currentZoom = zoomRef.current;
      const currentPan = panRef.current;
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;

      const factor = Math.exp(-e.deltaY * 0.0015);
      const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, currentZoom * factor));
      const ratio = nextZoom / currentZoom;

      onZoomChange(nextZoom);
      onPanChange({
        x: cursorX - (cursorX - currentPan.x) * ratio,
        y: cursorY - (cursorY - currentPan.y) * ratio,
      });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [onZoomChange, onPanChange]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const isMiddle = e.button === 1;
    const isBackground = e.target === e.currentTarget;
    if (!isMiddle && !spacePressed && !isBackground) return;

    if (isMiddle) e.preventDefault();
    didDragRef.current = false;
    setIsPanning(true);
    panStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isPanning || !panStartRef.current) return;
    const dx = e.clientX - panStartRef.current.x;
    const dy = e.clientY - panStartRef.current.y;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
      didDragRef.current = true;
    }
    onPanChange({
      x: panStartRef.current.panX + dx,
      y: panStartRef.current.panY + dy,
    });
  };

  const stopPanning = () => {
    setIsPanning(false);
    panStartRef.current = null;
  };

  const measurement = useMemo(() => {
    if (!selectedNode || !hoveredNode || selectedNode.id === hoveredNode.id) {
      return null;
    }
    return measureDistance(selectedNode.bounds, hoveredNode.bounds);
  }, [selectedNode, hoveredNode]);

  const originX = root.bounds.x;
  const originY = root.bounds.y;

  return (
    <div
      ref={containerRef}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={stopPanning}
      onMouseLeave={() => {
        stopPanning();
        onHover(null);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !didDragRef.current) {
          onSelect(null);
        }
      }}
      style={{
        backgroundSize: `${20 * zoom}px ${20 * zoom}px`,
        backgroundPosition: `${pan.x}px ${pan.y}px`,
      }}
      className={[
        'relative flex-1 overflow-hidden bg-slate-100 dark:bg-[#0B0F19] bg-[radial-gradient(rgba(100,116,139,0.24)_1px,transparent_1px)] dark:bg-[radial-gradient(rgba(148,163,184,0.16)_1px,transparent_1px)] select-none',
        isPanning ? 'cursor-grabbing' : spacePressed ? 'cursor-grab' : 'cursor-default',
      ].join(' ')}
    >
      <div
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: '0 0',
        }}
        className="absolute left-0 top-0"
      >
        <CanvasNode
          node={root}
          parentBounds={root.bounds}
          onSelect={(id) => {
            if (!spacePressed) onSelect(id);
          }}
          onHover={onHover}
        />

        {/* Hover outline */}
        {hoveredNode && hoveredNode.id !== selectedNode?.id && (
          <div
            className="pointer-events-none absolute border border-sky-400/80"
            style={{
              left: hoveredNode.bounds.x - originX,
              top: hoveredNode.bounds.y - originY,
              width: hoveredNode.bounds.width,
              height: hoveredNode.bounds.height,
            }}
          />
        )}

        {/* Selected outline & dimension badge */}
        {selectedNode && (
          <div
            className="pointer-events-none absolute border-[1.5px] border-blue-500"
            style={{
              left: selectedNode.bounds.x - originX,
              top: selectedNode.bounds.y - originY,
              width: selectedNode.bounds.width,
              height: selectedNode.bounds.height,
            }}
          >
            <div
              style={{
                transform: `translateX(-50%) scale(${1 / zoom})`,
                transformOrigin: 'top center',
              }}
              className="absolute -bottom-6 left-1/2 whitespace-nowrap rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-medium text-white shadow"
            >
              {formatUnit(selectedNode.bounds.width, unit)} ×{' '}
              {formatUnit(selectedNode.bounds.height, unit)}
            </div>
          </div>
        )}

        {/* Redline distance measurements */}
        {measurement && measurement.lines.length > 0 && (
          <div className="pointer-events-none absolute left-0 top-0">
            <svg className="overflow-visible" width={1} height={1}>
              {measurement.lines.map((line, idx) => (
                <line
                  key={idx}
                  x1={line.x1 - originX}
                  y1={line.y1 - originY}
                  x2={line.x2 - originX}
                  y2={line.y2 - originY}
                  stroke="#F43F5E"
                  strokeWidth={1.5 / zoom}
                />
              ))}
            </svg>

            {measurement.lines.map((line, idx) => (
              <div
                key={idx}
                style={{
                  left: (line.x1 + line.x2) / 2 - originX,
                  top: (line.y1 + line.y2) / 2 - originY,
                  transform: `translate(-50%, -50%) scale(${1 / zoom})`,
                }}
                className="absolute whitespace-nowrap rounded bg-[#F43F5E] px-1.5 py-0.5 text-[10px] font-semibold text-white shadow"
              >
                {formatUnit(line.distance, unit)}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
