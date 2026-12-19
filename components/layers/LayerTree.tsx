'use client';

import React, { useMemo, useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronRight,
  Component,
  Frame,
  Layers,
  Search,
  Type,
  X,
} from 'lucide-react';
import { DesignNode, NodeType } from '@/types/design';

export interface LayerTreeProps {
  root: DesignNode;
  selectedId: string | null;
  hoveredId: string | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}

function NodeTypeIcon({ type, className }: { type: NodeType; className: string }) {
  switch (type) {
    case 'DOCUMENT':
    case 'CANVAS':
    case 'FRAME':
      return <Frame className={className} />;
    case 'COMPONENT':
    case 'INSTANCE':
      return <Component className={className} />;
    case 'TEXT':
      return <Type className={className} />;
    case 'GROUP':
      return <Layers className={className} />;
    default:
      return <Box className={className} />;
  }
}

function filterTree(node: DesignNode, query: string): DesignNode | null {
  const matchesSelf = node.name.toLowerCase().includes(query);
  const filteredChildren = node.children
    .map((child) => filterTree(child, query))
    .filter((child): child is DesignNode => child !== null);

  if (matchesSelf || filteredChildren.length > 0) {
    return {
      ...node,
      children: filteredChildren.length > 0 ? filteredChildren : matchesSelf ? node.children : [],
    };
  }
  return null;
}

interface LayerRowProps {
  node: DesignNode;
  depth: number;
  selectedId: string | null;
  hoveredId: string | null;
  isSearching: boolean;
  collapsedIds: Set<string>;
  onToggleCollapse: (id: string) => void;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}

function LayerRow({
  node,
  depth,
  selectedId,
  hoveredId,
  isSearching,
  collapsedIds,
  onToggleCollapse,
  onSelect,
  onHover,
}: LayerRowProps) {
  const hasChildren = node.children.length > 0;
  const isCollapsed = !isSearching && collapsedIds.has(node.id);
  const isSelected = node.id === selectedId;
  const isHovered = node.id === hoveredId;

  return (
    <div>
      <div
        role="treeitem"
        aria-selected={isSelected}
        aria-expanded={hasChildren ? !isCollapsed : undefined}
        onClick={() => onSelect(node.id)}
        onMouseEnter={() => onHover(node.id)}
        onMouseLeave={() => onHover(null)}
        style={{ paddingLeft: `${depth * 14 + 8}px` }}
        className={[
          'group flex h-7 cursor-pointer select-none items-center gap-1.5 pr-2 text-xs transition-colors',
          isSelected
            ? 'bg-blue-50 text-blue-700 dark:bg-blue-600/25 dark:text-blue-200'
            : isHovered
              ? 'bg-slate-100 text-slate-900 dark:bg-slate-800/80 dark:text-slate-100'
              : 'text-slate-700 hover:bg-slate-100/80 dark:text-slate-300 dark:hover:bg-slate-900/80',
          !node.visible ? 'opacity-45' : '',
        ].join(' ')}
      >
        <button
          type="button"
          aria-label={isCollapsed ? 'Expand layer' : 'Collapse layer'}
          onClick={(e) => {
            e.stopPropagation();
            if (hasChildren) onToggleCollapse(node.id);
          }}
          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 ${
            hasChildren ? 'visible' : 'invisible'
          }`}
        >
          {isCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>

        <NodeTypeIcon
          type={node.type}
          className={`h-3.5 w-3.5 shrink-0 ${
            isSelected
              ? 'text-blue-600 dark:text-blue-400'
              : node.type === 'COMPONENT' || node.type === 'INSTANCE'
                ? 'text-purple-600 dark:text-purple-400'
                : 'text-slate-400'
          }`}
        />

        <span className="truncate font-medium">{node.name}</span>
      </div>

      {hasChildren && !isCollapsed && (
        <div role="group">
          {node.children.map((child) => (
            <LayerRow
              key={child.id}
              node={child}
              depth={depth + 1}
              selectedId={selectedId}
              hoveredId={hoveredId}
              isSearching={isSearching}
              collapsedIds={collapsedIds}
              onToggleCollapse={onToggleCollapse}
              onSelect={onSelect}
              onHover={onHover}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function LayerTree({
  root,
  selectedId,
  hoveredId,
  searchQuery,
  onSearchChange,
  onSelect,
  onHover,
}: LayerTreeProps) {
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  const displayedRoot = useMemo(() => {
    if (!isSearching) return root;
    return filterTree(root, normalizedQuery);
  }, [root, isSearching, normalizedQuery]);

  const handleToggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <aside className="w-64 shrink-0 bg-white dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 flex flex-col select-none">
      <div className="border-b border-slate-200 dark:border-slate-800 p-2.5">
        <div className="mb-2 flex items-center justify-between px-0.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Layers
          </span>
          <span className="text-[10px] text-slate-400 dark:text-slate-500">{root.name}</span>
        </div>

        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search layers..."
            className="h-7 w-full rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 pl-8 pr-7 text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => onSearchChange('')}
              className="absolute right-2 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      <div role="tree" className="flex-1 overflow-y-auto py-1.5">
        {displayedRoot ? (
          <LayerRow
            node={displayedRoot}
            depth={0}
            selectedId={selectedId}
            hoveredId={hoveredId}
            isSearching={isSearching}
            collapsedIds={collapsedIds}
            onToggleCollapse={handleToggleCollapse}
            onSelect={onSelect}
            onHover={onHover}
          />
        ) : (
          <div className="px-4 py-8 text-center text-xs text-slate-400 dark:text-slate-500">
            No layers match &ldquo;{searchQuery}&rdquo;
          </div>
        )}
      </div>
    </aside>
  );
}
