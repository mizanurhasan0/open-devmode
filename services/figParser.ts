import { DesignDocument, DesignNode } from '@/types/design';
import { extractTokens } from './figmaNormalizer';

/**
 * Lightweight client-side parser for `.fig` files.
 * A `.fig` archive is a ZIP containing `meta.json`, `thumbnail.png`, and `canvas.fig` (Kiwi binary),
 * or in some exports JSON/SVG content. Extracts metadata & thumbnail cleanly without heavy WASM.
 */
export async function parseFigFile(file: File): Promise<DesignDocument> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // Check if plain JSON was saved with .fig extension
  if (bytes[0] === 0x7b) {
    const text = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(text);
    return {
      id: `fig-${Date.now()}`,
      name: parsed.name ?? file.name.replace(/\.fig$/i, ''),
      source: 'fig-file',
      root: parsed.document ?? parsed,
      tokens: extractTokens(parsed.document ?? parsed),
    };
  }

  // Verify ZIP signature (PK\x03\x04)
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error('Unsupported .fig file format. Expected a valid Figma .fig archive.');
  }

  // Scan ZIP local file headers for thumbnail.png and meta.json
  const entries = readZipEntries(bytes);
  let docName = file.name.replace(/\.fig$/i, '');
  let thumbnailUrl: string | undefined;
  let width = 800;
  let height = 600;

  if (entries['meta.json']) {
    try {
      const meta = JSON.parse(new TextDecoder().decode(entries['meta.json']));
      if (meta.file_name) docName = meta.file_name;
      if (meta.width) width = meta.width;
      if (meta.height) height = meta.height;
    } catch {
      // ignore malformed meta
    }
  }

  if (entries['thumbnail.png']) {
    const blob = new Blob([entries['thumbnail.png'].slice()], { type: 'image/png' });
    thumbnailUrl = URL.createObjectURL(blob);
  }

  const root: DesignNode = {
    id: 'fig-root',
    name: docName,
    type: 'FRAME',
    visible: true,
    bounds: { x: 0, y: 0, width, height },
    fills: [{ hex: '#1E293B', rgba: 'rgba(30, 41, 59, 1)', opacity: 1 }],
    strokes: [{ color: { hex: '#334155', rgba: 'rgba(51, 65, 85, 1)', opacity: 1 }, width: 1 }],
    cornerRadius: 12,
    opacity: 1,
    imageUrl: thumbnailUrl,
    children: [
      {
        id: 'fig-info-badge',
        name: '.fig Archive Loaded',
        type: 'TEXT',
        visible: true,
        bounds: { x: 24, y: 24, width: 320, height: 24 },
        fills: [{ hex: '#F8FAFC', rgba: 'rgba(248, 250, 252, 1)', opacity: 1 }],
        strokes: [],
        opacity: 1,
        characters: thumbnailUrl ? '' : `${docName} (.fig archive — use Figma URL for full layer tree)`,
        textStyle: { fontFamily: 'Inter', fontSize: 14, fontWeight: 600 },
        children: [],
      },
    ],
  };

  return {
    id: `fig-${Date.now()}`,
    name: docName,
    source: 'fig-file',
    root,
    tokens: extractTokens(root),
  };
}

function readZipEntries(bytes: Uint8Array): Record<string, Uint8Array> {
  const result: Record<string, Uint8Array> = {};
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;

  while (offset + 30 < bytes.length) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;

    const compression = view.getUint16(offset + 8, true);
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);

    const nameBytes = bytes.slice(offset + 30, offset + 30 + nameLen);
    const fileName = new TextDecoder().decode(nameBytes);
    const dataStart = offset + 30 + nameLen + extraLen;

    if (compression === 0 && compSize > 0 && dataStart + compSize <= bytes.length) {
      result[fileName] = bytes.slice(dataStart, dataStart + compSize);
    }

    offset = dataStart + compSize;
    if (compSize === 0) break;
  }

  return result;
}
