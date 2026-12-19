import { CodeFormat, ContrastResult, DesignNode, DesignTokenSet, UnitMode } from '@/types/design';

export function formatUnit(px: number, unit: UnitMode): string {
  const rounded = Math.round(px * 100) / 100;
  if (unit === 'px') return `${rounded}px`;
  const rem = Math.round((rounded / 16) * 1000) / 1000;
  return `${rem}rem`;
}

function getCornerRadiusCss(node: DesignNode, unit: UnitMode): string | null {
  if (!node.cornerRadius) return null;
  if (typeof node.cornerRadius === 'number') {
    return node.cornerRadius > 0 ? formatUnit(node.cornerRadius, unit) : null;
  }
  return node.cornerRadius.map((r) => formatUnit(r, unit)).join(' ');
}

export function generateCss(node: DesignNode, unit: UnitMode): string {
  const lines: string[] = [];
  lines.push(`width: ${formatUnit(node.bounds.width, unit)};`);
  lines.push(`height: ${formatUnit(node.bounds.height, unit)};`);

  if (node.layout && node.layout.mode !== 'NONE') {
    lines.push('display: flex;');
    lines.push(`flex-direction: ${node.layout.mode === 'HORIZONTAL' ? 'row' : 'column'};`);
    if (node.layout.gap > 0) lines.push(`gap: ${formatUnit(node.layout.gap, unit)};`);
    const { paddingTop: pt, paddingRight: pr, paddingBottom: pb, paddingLeft: pl } = node.layout;
    if (pt || pr || pb || pl) {
      lines.push(`padding: ${formatUnit(pt, unit)} ${formatUnit(pr, unit)} ${formatUnit(pb, unit)} ${formatUnit(pl, unit)};`);
    }
    if (node.layout.alignItems === 'CENTER') lines.push('align-items: center;');
    if (node.layout.justifyContent === 'SPACE_BETWEEN') lines.push('justify-content: space-between;');
    else if (node.layout.justifyContent === 'CENTER') lines.push('justify-content: center;');
  }

  if (node.fills.length > 0) {
    const fill = node.fills[0];
    lines.push(node.type === 'TEXT' ? `color: ${fill.hex};` : `background: ${fill.opacity < 1 ? fill.rgba : fill.hex};`);
  }

  if (node.strokes.length > 0) {
    const s = node.strokes[0];
    lines.push(`border: ${formatUnit(s.width, unit)} solid ${s.color.hex};`);
  }

  const radius = getCornerRadiusCss(node, unit);
  if (radius) lines.push(`border-radius: ${radius};`);

  if (node.opacity < 1) lines.push(`opacity: ${Math.round(node.opacity * 100) / 100};`);

  if (node.textStyle) {
    const t = node.textStyle;
    lines.push(`font-family: '${t.fontFamily}', sans-serif;`);
    lines.push(`font-size: ${formatUnit(t.fontSize, unit)};`);
    lines.push(`font-weight: ${t.fontWeight};`);
    if (t.lineHeight) lines.push(`line-height: ${formatUnit(t.lineHeight, unit)};`);
    if (t.letterSpacing) lines.push(`letter-spacing: ${formatUnit(t.letterSpacing, unit)};`);
  }

  if (node.effects && node.effects.length > 0) {
    const shadows = node.effects.map(
      (e) => `${e.type === 'INNER_SHADOW' ? 'inset ' : ''}${e.x}px ${e.y}px ${e.blur}px ${e.spread}px ${e.color}`
    );
    lines.push(`box-shadow: ${shadows.join(', ')};`);
  }

  return lines.join('\n');
}

export function generateTailwind(node: DesignNode, unit: UnitMode): string {
  const classes: string[] = [];
  classes.push(`w-[${formatUnit(node.bounds.width, unit)}]`);
  classes.push(`h-[${formatUnit(node.bounds.height, unit)}]`);

  if (node.layout && node.layout.mode !== 'NONE') {
    classes.push('flex', node.layout.mode === 'HORIZONTAL' ? 'flex-row' : 'flex-col');
    if (node.layout.gap > 0) classes.push(`gap-[${formatUnit(node.layout.gap, unit)}]`);
    const { paddingTop: pt, paddingRight: pr, paddingBottom: pb, paddingLeft: pl } = node.layout;
    if (pt === pb && pl === pr && pt === pl && pt > 0) {
      classes.push(`p-[${formatUnit(pt, unit)}]`);
    } else {
      if (pt > 0) classes.push(`pt-[${formatUnit(pt, unit)}]`);
      if (pr > 0) classes.push(`pr-[${formatUnit(pr, unit)}]`);
      if (pb > 0) classes.push(`pb-[${formatUnit(pb, unit)}]`);
      if (pl > 0) classes.push(`pl-[${formatUnit(pl, unit)}]`);
    }
    if (node.layout.alignItems === 'CENTER') classes.push('items-center');
    if (node.layout.justifyContent === 'SPACE_BETWEEN') classes.push('justify-between');
    else if (node.layout.justifyContent === 'CENTER') classes.push('justify-center');
  }

  if (node.fills.length > 0) {
    const hex = node.fills[0].hex;
    classes.push(node.type === 'TEXT' ? `text-[${hex}]` : `bg-[${hex}]`);
  }

  if (node.strokes.length > 0) {
    classes.push('border', `border-[${node.strokes[0].color.hex}]`);
  }

  if (typeof node.cornerRadius === 'number' && node.cornerRadius > 0) {
    classes.push(`rounded-[${formatUnit(node.cornerRadius, unit)}]`);
  }

  if (node.textStyle) {
    classes.push(`text-[${formatUnit(node.textStyle.fontSize, unit)}]`);
    const weightMap: Record<number, string> = {
      400: 'font-normal',
      500: 'font-medium',
      600: 'font-semibold',
      700: 'font-bold',
    };
    classes.push(weightMap[node.textStyle.fontWeight] ?? `font-[${node.textStyle.fontWeight}]`);
  }

  if (node.effects && node.effects.length > 0) {
    classes.push('shadow-md');
  }

  return classes.join(' ');
}

export function generateFlutter(node: DesignNode): string {
  if (node.type === 'TEXT' && node.textStyle) {
    const hex = node.fills[0]?.hex.replace('#', '0xFF') ?? '0xFFFFFFFF';
    return `Text(\n  '${(node.characters ?? '').replace(/'/g, "\\'")}',\n  style: TextStyle(\n    fontFamily: '${node.textStyle.fontFamily}',\n    fontSize: ${node.textStyle.fontSize},\n    fontWeight: FontWeight.w${node.textStyle.fontWeight},\n    color: Color(${hex}),\n  ),\n)`;
  }
  const bg = node.fills[0]?.hex.replace('#', '0xFF');
  const radius = typeof node.cornerRadius === 'number' ? node.cornerRadius : 0;
  return `Container(\n  width: ${node.bounds.width},\n  height: ${node.bounds.height},\n  decoration: BoxDecoration(${bg ? `\n    color: Color(${bg}),` : ''}${radius > 0 ? `\n    borderRadius: BorderRadius.circular(${radius}),` : ''}\n  ),\n)`;
}

export function generateSwiftUI(node: DesignNode): string {
  if (node.type === 'TEXT' && node.textStyle) {
    return `Text("${(node.characters ?? '').replace(/"/g, '\\"')}")\n  .font(.system(size: ${node.textStyle.fontSize}, weight: .medium))`;
  }
  const radius = typeof node.cornerRadius === 'number' ? node.cornerRadius : 0;
  return `RoundedRectangle(cornerRadius: ${radius})\n  .frame(width: ${node.bounds.width}, height: ${node.bounds.height})`;
}

export function generateCode(node: DesignNode, format: CodeFormat, unit: UnitMode): string {
  if (format === 'css') return generateCss(node, unit);
  if (format === 'flutter') return generateFlutter(node);
  if (format === 'swiftui') return generateSwiftUI(node);
  const tw = generateTailwind(node, unit);
  if (format === 'tailwind') return tw;
  const tag = node.type === 'TEXT' ? 'p' : 'div';
  const content = node.characters ? `\n  ${node.characters}\n` : '';
  return `<${tag} className="${tw}">${content}</${tag}>`;
}

export function generateTokensCss(tokens: DesignTokenSet): string {
  const colorVars = tokens.colors
    .map((c, i) => `  --color-${c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${i + 1}: ${c.hex};`)
    .join('\n');
  const radiusVars = tokens.radii
    .map((r, i) => `  --radius-${i + 1}: ${r}px;`)
    .join('\n');
  return `:root {\n${colorVars}\n${radiusVars}\n}`;
}

export function generateTokensTailwind(tokens: DesignTokenSet): string {
  const colors = Object.fromEntries(
    tokens.colors.map((c, i) => [`${c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${i + 1}`, c.hex])
  );
  const borderRadius = Object.fromEntries(tokens.radii.map((r, i) => [`radius-${i + 1}`, `${r}px`]));
  return `export default {\n  theme: {\n    extend: ${JSON.stringify({ colors, borderRadius }, null, 6).replace(/\n/g, '\n    ')}\n  }\n};`;
}

export function generateTokensJson(tokens: DesignTokenSet): string {
  return JSON.stringify(tokens, null, 2);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

export function calculateContrast(fgHex: string, bgHex: string): ContrastResult {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const ratio = Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100;
  return { ratio, aa: ratio >= 4.5, aaa: ratio >= 7 };
}
