import {
  ColorValue,
  DesignDocument,
  DesignNode,
  DesignPage,
  DesignTokenSet,
  NodeType,
  ShadowEffect,
} from '@/types/design';

/* eslint-disable @typescript-eslint/no-explicit-any */

function figmaColorToValue(color: any, opacityOverride?: number): ColorValue {
  const r = Math.round((color?.r ?? 0) * 255);
  const g = Math.round((color?.g ?? 0) * 255);
  const b = Math.round((color?.b ?? 0) * 255);
  const a = Math.round(((opacityOverride ?? color?.a ?? 1) as number) * 100) / 100;
  const toHex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
  return {
    hex: `#${toHex(r)}${toHex(g)}${toHex(b)}`,
    rgba: `rgba(${r}, ${g}, ${b}, ${a})`,
    opacity: a,
  };
}

function mapNodeType(type: string): NodeType {
  const valid: NodeType[] = [
    'DOCUMENT', 'CANVAS', 'FRAME', 'GROUP', 'COMPONENT',
    'INSTANCE', 'RECTANGLE', 'ELLIPSE', 'TEXT', 'VECTOR', 'LINE',
  ];
  return valid.includes(type as NodeType) ? (type as NodeType) : 'FRAME';
}

export function normalizeFigmaNode(raw: any): DesignNode {
  const box = raw.absoluteBoundingBox ?? { x: 0, y: 0, width: 0, height: 0 };

  const fills: ColorValue[] = Array.isArray(raw.fills)
    ? raw.fills
        .filter((f: any) => f.visible !== false && f.type === 'SOLID' && f.color)
        .map((f: any) => figmaColorToValue(f.color, f.opacity))
    : [];

  const imageFill = Array.isArray(raw.fills)
    ? raw.fills.find((f: any) => f.visible !== false && f.type === 'IMAGE' && f.imageRef)
    : undefined;

  const strokes = Array.isArray(raw.strokes)
    ? raw.strokes
        .filter((s: any) => s.visible !== false && s.type === 'SOLID' && s.color)
        .map((s: any) => ({
          color: figmaColorToValue(s.color, s.opacity),
          width: raw.strokeWeight ?? 1,
        }))
    : [];

  const effects: ShadowEffect[] = Array.isArray(raw.effects)
    ? raw.effects
        .filter((e: any) => e.visible !== false && (e.type === 'DROP_SHADOW' || e.type === 'INNER_SHADOW'))
        .map((e: any) => ({
          type: e.type,
          x: e.offset?.x ?? 0,
          y: e.offset?.y ?? 4,
          blur: e.radius ?? 8,
          spread: e.spread ?? 0,
          color: figmaColorToValue(e.color).rgba,
        }))
    : [];

  const layout =
    raw.layoutMode && raw.layoutMode !== 'NONE'
      ? {
          mode: raw.layoutMode,
          gap: raw.itemSpacing ?? 0,
          paddingTop: raw.paddingTop ?? 0,
          paddingRight: raw.paddingRight ?? 0,
          paddingBottom: raw.paddingBottom ?? 0,
          paddingLeft: raw.paddingLeft ?? 0,
          alignItems: raw.counterAxisAlignItems,
          justifyContent: raw.primaryAxisAlignItems,
        }
      : undefined;

  const textStyle =
    raw.type === 'TEXT' && raw.style
      ? {
          fontFamily: raw.style.fontFamily ?? 'Inter',
          fontSize: raw.style.fontSize ?? 14,
          fontWeight: raw.style.fontWeight ?? 400,
          lineHeight: raw.style.lineHeightPx ? Math.round(raw.style.lineHeightPx) : undefined,
          letterSpacing: raw.style.letterSpacing ? Math.round(raw.style.letterSpacing * 100) / 100 : undefined,
          textAlign: raw.style.textAlignHorizontal,
        }
      : undefined;

  const children: DesignNode[] = Array.isArray(raw.children)
    ? raw.children.map(normalizeFigmaNode)
    : [];

  let bounds = {
    x: Math.round(box.x ?? 0),
    y: Math.round(box.y ?? 0),
    width: Math.round(box.width ?? 0),
    height: Math.round(box.height ?? 0),
  };

  // CANVAS / GROUP nodes may lack absoluteBoundingBox; compute union of visible children
  if ((bounds.width === 0 || bounds.height === 0) && children.length > 0) {
    const valid = children.filter((c) => c.visible && c.bounds.width > 0 && c.bounds.height > 0);
    if (valid.length > 0) {
      const minX = Math.min(...valid.map((c) => c.bounds.x));
      const minY = Math.min(...valid.map((c) => c.bounds.y));
      const maxX = Math.max(...valid.map((c) => c.bounds.x + c.bounds.width));
      const maxY = Math.max(...valid.map((c) => c.bounds.y + c.bounds.height));
      bounds = { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    }
  }

  return {
    id: String(raw.id ?? Math.random().toString(36).slice(2)),
    name: String(raw.name ?? 'Layer'),
    type: mapNodeType(raw.type),
    visible: raw.visible !== false,
    bounds,
    fills,
    strokes,
    cornerRadius: raw.rectangleCornerRadii ?? raw.cornerRadius,
    opacity: raw.opacity ?? 1,
    characters: raw.characters,
    textStyle,
    layout,
    effects: effects.length > 0 ? effects : undefined,
    exportable: ['COMPONENT', 'INSTANCE', 'VECTOR', 'FRAME'].includes(raw.type),
    imageRef: imageFill?.imageRef,
    clipsContent: Boolean(raw.clipsContent),
    rotation: typeof raw.rotation === 'number' && raw.rotation !== 0 ? Math.round((raw.rotation * 180) / Math.PI) : undefined,
    children,
  };
}

export function extractTokens(root: DesignNode): DesignTokenSet {
  const colorMap = new Map<string, { name: string; hex: string; rgba: string }>();
  const typoMap = new Map<string, { name: string; style: NonNullable<DesignNode['textStyle']> }>();
  const radiiSet = new Set<number>();

  const walk = (node: DesignNode) => {
    for (const f of node.fills) {
      if (!colorMap.has(f.hex)) {
        colorMap.set(f.hex, { name: node.name, hex: f.hex, rgba: f.rgba });
      }
    }
    if (node.textStyle) {
      const key = `${node.textStyle.fontFamily}-${node.textStyle.fontSize}-${node.textStyle.fontWeight}`;
      if (!typoMap.has(key)) {
        typoMap.set(key, { name: node.name, style: node.textStyle });
      }
    }
    if (typeof node.cornerRadius === 'number' && node.cornerRadius > 0) {
      radiiSet.add(node.cornerRadius);
    }
    node.children.forEach(walk);
  };

  walk(root);
  return {
    colors: Array.from(colorMap.values()),
    typography: Array.from(typoMap.values()),
    radii: Array.from(radiiSet).sort((a, b) => a - b),
  };
}

export function normalizeFigmaResponse(
  rawJson: any,
  source: DesignDocument['source'],
  fileKey?: string
): DesignDocument {
  // Supports full Figma API response { document: ... }, or a direct node object
  const docNode = rawJson.document ?? rawJson;
  const fullRoot = normalizeFigmaNode(docNode);

  const pages: DesignPage[] | undefined =
    fullRoot.type === 'DOCUMENT' && fullRoot.children.length > 0
      ? fullRoot.children.map((c) => ({ id: c.id, name: c.name, root: c }))
      : undefined;

  const activeRoot = pages ? pages[0].root : fullRoot;

  return {
    id: fileKey ?? activeRoot.id,
    name: rawJson.name ?? activeRoot.name ?? 'Imported Design',
    source,
    fileKey,
    lastModified: rawJson.lastModified,
    root: activeRoot,
    pages,
    activePageId: pages?.[0]?.id,
    tokens: extractTokens(activeRoot),
  };
}

export function createDemoDocument(): DesignDocument {
  const root: DesignNode = {
    id: 'demo-root',
    name: 'SaaS Pricing Screen',
    type: 'FRAME',
    visible: true,
    bounds: { x: 0, y: 0, width: 960, height: 640 },
    fills: [{ hex: '#0F172A', rgba: 'rgba(15, 23, 42, 1)', opacity: 1 }],
    strokes: [],
    cornerRadius: 16,
    opacity: 1,
    children: [
      {
        id: 'navbar',
        name: 'Top Navbar',
        type: 'FRAME',
        visible: true,
        bounds: { x: 32, y: 24, width: 896, height: 64 },
        fills: [{ hex: '#1E293B', rgba: 'rgba(30, 41, 59, 1)', opacity: 1 }],
        strokes: [{ color: { hex: '#334155', rgba: 'rgba(51, 65, 85, 1)', opacity: 1 }, width: 1 }],
        cornerRadius: 12,
        opacity: 1,
        layout: {
          mode: 'HORIZONTAL',
          gap: 16,
          paddingTop: 12,
          paddingRight: 24,
          paddingBottom: 12,
          paddingLeft: 24,
          alignItems: 'CENTER',
          justifyContent: 'SPACE_BETWEEN',
        },
        children: [
          {
            id: 'brand-title',
            name: 'Brand Logo Text',
            type: 'TEXT',
            visible: true,
            bounds: { x: 56, y: 42, width: 140, height: 28 },
            fills: [{ hex: '#F8FAFC', rgba: 'rgba(248, 250, 252, 1)', opacity: 1 }],
            strokes: [],
            opacity: 1,
            characters: 'OpenInspect',
            textStyle: { fontFamily: 'Inter', fontSize: 20, fontWeight: 700, lineHeight: 28 },
            children: [],
          },
          {
            id: 'nav-cta',
            name: 'Primary CTA Button',
            type: 'COMPONENT',
            visible: true,
            bounds: { x: 760, y: 36, width: 144, height: 40 },
            fills: [{ hex: '#6366F1', rgba: 'rgba(99, 102, 241, 1)', opacity: 1 }],
            strokes: [],
            cornerRadius: 8,
            opacity: 1,
            exportable: true,
            layout: {
              mode: 'HORIZONTAL',
              gap: 8,
              paddingTop: 10,
              paddingRight: 18,
              paddingBottom: 10,
              paddingLeft: 18,
              alignItems: 'CENTER',
              justifyContent: 'CENTER',
            },
            children: [
              {
                id: 'nav-cta-label',
                name: 'Button Label',
                type: 'TEXT',
                visible: true,
                bounds: { x: 786, y: 46, width: 92, height: 20 },
                fills: [{ hex: '#FFFFFF', rgba: 'rgba(255, 255, 255, 1)', opacity: 1 }],
                strokes: [],
                opacity: 1,
                characters: 'Get Started',
                textStyle: { fontFamily: 'Inter', fontSize: 14, fontWeight: 600, lineHeight: 20 },
                children: [],
              },
            ],
          },
        ],
      },
      {
        id: 'hero-heading',
        name: 'Hero Heading',
        type: 'TEXT',
        visible: true,
        bounds: { x: 220, y: 128, width: 520, height: 44 },
        fills: [{ hex: '#F8FAFC', rgba: 'rgba(248, 250, 252, 1)', opacity: 1 }],
        strokes: [],
        opacity: 1,
        characters: 'Simple, Transparent Pricing',
        textStyle: { fontFamily: 'Inter', fontSize: 36, fontWeight: 700, lineHeight: 44, textAlign: 'CENTER' },
        children: [],
      },
      {
        id: 'hero-subtitle',
        name: 'Hero Subtitle',
        type: 'TEXT',
        visible: true,
        bounds: { x: 260, y: 184, width: 440, height: 24 },
        fills: [{ hex: '#94A3B8', rgba: 'rgba(148, 163, 184, 1)', opacity: 1 }],
        strokes: [],
        opacity: 1,
        characters: 'Inspect designs, copy Tailwind & CSS tokens for free.',
        textStyle: { fontFamily: 'Inter', fontSize: 16, fontWeight: 400, lineHeight: 24, textAlign: 'CENTER' },
        children: [],
      },
      {
        id: 'card-pro',
        name: 'Pro Plan Card',
        type: 'FRAME',
        visible: true,
        bounds: { x: 100, y: 248, width: 360, height: 340 },
        fills: [{ hex: '#1E293B', rgba: 'rgba(30, 41, 59, 1)', opacity: 1 }],
        strokes: [{ color: { hex: '#6366F1', rgba: 'rgba(99, 102, 241, 1)', opacity: 1 }, width: 2 }],
        cornerRadius: 16,
        opacity: 1,
        effects: [{ type: 'DROP_SHADOW', x: 0, y: 12, blur: 24, spread: 0, color: 'rgba(99, 102, 241, 0.25)' }],
        layout: {
          mode: 'VERTICAL',
          gap: 16,
          paddingTop: 28,
          paddingRight: 28,
          paddingBottom: 28,
          paddingLeft: 28,
        },
        children: [
          {
            id: 'badge-popular',
            name: 'Popular Badge',
            type: 'FRAME',
            visible: true,
            bounds: { x: 128, y: 276, width: 108, height: 28 },
            fills: [{ hex: '#312E81', rgba: 'rgba(49, 46, 129, 1)', opacity: 1 }],
            strokes: [],
            cornerRadius: 99,
            opacity: 1,
            children: [
              {
                id: 'badge-text',
                name: 'Badge Text',
                type: 'TEXT',
                visible: true,
                bounds: { x: 142, y: 282, width: 80, height: 16 },
                fills: [{ hex: '#A5B4FC', rgba: 'rgba(165, 180, 252, 1)', opacity: 1 }],
                strokes: [],
                opacity: 1,
                characters: 'MOST POPULAR',
                textStyle: { fontFamily: 'Inter', fontSize: 11, fontWeight: 700, lineHeight: 16, letterSpacing: 0.6 },
                children: [],
              },
            ],
          },
          {
            id: 'price-text',
            name: 'Price Amount',
            type: 'TEXT',
            visible: true,
            bounds: { x: 128, y: 324, width: 160, height: 48 },
            fills: [{ hex: '#FFFFFF', rgba: 'rgba(255, 255, 255, 1)', opacity: 1 }],
            strokes: [],
            opacity: 1,
            characters: '$0 / mo',
            textStyle: { fontFamily: 'Inter', fontSize: 40, fontWeight: 700, lineHeight: 48 },
            children: [],
          },
          {
            id: 'card-desc',
            name: 'Plan Description',
            type: 'TEXT',
            visible: true,
            bounds: { x: 128, y: 388, width: 304, height: 44 },
            fills: [{ hex: '#CBD5E1', rgba: 'rgba(203, 213, 225, 1)', opacity: 1 }],
            strokes: [],
            opacity: 1,
            characters: 'Full Dev Mode inspection, spacing redlines, and CSS/Tailwind export.',
            textStyle: { fontFamily: 'Inter', fontSize: 14, fontWeight: 400, lineHeight: 22 },
            children: [],
          },
          {
            id: 'card-btn',
            name: 'Upgrade Button',
            type: 'INSTANCE',
            visible: true,
            bounds: { x: 128, y: 512, width: 304, height: 44 },
            fills: [{ hex: '#10B981', rgba: 'rgba(16, 185, 129, 1)', opacity: 1 }],
            strokes: [],
            cornerRadius: 10,
            opacity: 1,
            exportable: true,
            children: [
              {
                id: 'card-btn-text',
                name: 'Button Text',
                type: 'TEXT',
                visible: true,
                bounds: { x: 220, y: 524, width: 120, height: 20 },
                fills: [{ hex: '#022C22', rgba: 'rgba(2, 44, 34, 1)', opacity: 1 }],
                strokes: [],
                opacity: 1,
                characters: 'Start Inspecting',
                textStyle: { fontFamily: 'Inter', fontSize: 14, fontWeight: 700, lineHeight: 20, textAlign: 'CENTER' },
                children: [],
              },
            ],
          },
        ],
      },
      {
        id: 'card-team',
        name: 'Team Plan Card',
        type: 'FRAME',
        visible: true,
        bounds: { x: 500, y: 248, width: 360, height: 340 },
        fills: [{ hex: '#1E293B', rgba: 'rgba(30, 41, 59, 1)', opacity: 1 }],
        strokes: [{ color: { hex: '#334155', rgba: 'rgba(51, 65, 85, 1)', opacity: 1 }, width: 1 }],
        cornerRadius: 16,
        opacity: 1,
        children: [
          {
            id: 'team-title',
            name: 'Team Title',
            type: 'TEXT',
            visible: true,
            bounds: { x: 528, y: 280, width: 200, height: 28 },
            fills: [{ hex: '#F8FAFC', rgba: 'rgba(248, 250, 252, 1)', opacity: 1 }],
            strokes: [],
            opacity: 1,
            characters: 'Open Source Team',
            textStyle: { fontFamily: 'Inter', fontSize: 22, fontWeight: 600, lineHeight: 28 },
            children: [],
          },
          {
            id: 'team-desc',
            name: 'Team Description',
            type: 'TEXT',
            visible: true,
            bounds: { x: 528, y: 324, width: 304, height: 44 },
            fills: [{ hex: '#94A3B8', rgba: 'rgba(148, 163, 184, 1)', opacity: 1 }],
            strokes: [],
            opacity: 1,
            characters: 'Paste any Figma file URL + Personal Token to inspect live components.',
            textStyle: { fontFamily: 'Inter', fontSize: 14, fontWeight: 400, lineHeight: 22 },
            children: [],
          },
        ],
      },
    ],
  };

  return {
    id: 'demo-doc',
    name: 'SaaS Pricing Demo (Built-in)',
    source: 'demo',
    root,
    tokens: extractTokens(root),
  };
}
