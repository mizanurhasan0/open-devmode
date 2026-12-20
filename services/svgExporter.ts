import { DesignNode } from '@/types/design';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderNodeToSvg(node: DesignNode, offsetX: number, offsetY: number): string {
  if (!node.visible || node.bounds.width <= 0 || node.bounds.height <= 0) return '';

  const x = Math.round(node.bounds.x - offsetX);
  const y = Math.round(node.bounds.y - offsetY);
  const w = Math.round(node.bounds.width);
  const h = Math.round(node.bounds.height);
  const rx = typeof node.cornerRadius === 'number' ? node.cornerRadius : 0;
  const fill = node.fills[0]?.hex ?? 'none';
  const fillOpacity = node.fills[0]?.opacity ?? 1;
  const stroke = node.strokes[0]?.color.hex;
  const strokeWidth = node.strokes[0]?.width ?? 0;

  const parts: string[] = [];
  parts.push(`<g id="${escapeXml(node.name)}" opacity="${node.opacity}">`);

  if (node.frameRenderUrl) {
    parts.push(`<image href="${escapeXml(node.frameRenderUrl)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none" />`);
  } else if (node.type === 'TEXT' && node.characters) {
    const fontSize = node.textStyle?.fontSize ?? 14;
    const fontWeight = node.textStyle?.fontWeight ?? 400;
    const fontFamily = escapeXml(node.textStyle?.fontFamily ?? 'Inter, sans-serif');
    const textColor = node.fills[0]?.hex ?? '#000000';
    parts.push(
      `<text x="${x}" y="${y + fontSize}" fill="${textColor}" font-family="${fontFamily}" font-size="${fontSize}" font-weight="${fontWeight}">${escapeXml(node.characters)}</text>`
    );
  } else if (node.imageUrl) {
    parts.push(`<image href="${escapeXml(node.imageUrl)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" />`);
  } else if (fill !== 'none' || stroke) {
    parts.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}"${rx > 0 ? ` rx="${rx}"` : ''} fill="${fill}" fill-opacity="${fillOpacity}"${stroke ? ` stroke="${stroke}" stroke-width="${strokeWidth}"` : ''} />`
    );
  }

  for (const child of node.children) {
    const childSvg = renderNodeToSvg(child, offsetX, offsetY);
    if (childSvg) parts.push(childSvg);
  }

  parts.push('</g>');
  return parts.join('\n');
}

/**
 * Generates a clean layered SVG that can be pasted or dropped directly into Figma
 * to create editable frames, shapes, and text layers.
 */
export function designNodeToSvg(root: DesignNode): string {
  const w = Math.max(Math.round(root.bounds.width), 1);
  const h = Math.max(Math.round(root.bounds.height), 1);
  const body = renderNodeToSvg(root, root.bounds.x, root.bounds.y);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none">\n${body}\n</svg>`;
}
