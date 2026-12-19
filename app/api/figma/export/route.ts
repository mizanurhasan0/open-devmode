import { NextRequest, NextResponse } from 'next/server';

type ExportFormat = 'svg' | 'png';

interface ExportRequestBody {
  fileKey?: unknown;
  nodeId?: unknown;
  token?: unknown;
  format?: unknown;
  scale?: unknown;
}

const FIGMA_ERROR_MESSAGES: Record<number, string> = {
  403: 'Invalid or unauthorized Figma token (403).',
  404: 'Figma file or node not found (404).',
  429: 'Figma API rate limit exceeded. Please try again later (429).',
};

export async function POST(req: NextRequest) {
  let body: ExportRequestBody;
  try {
    body = (await req.json()) as ExportRequestBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const fileKey = typeof body.fileKey === 'string' ? body.fileKey.trim() : '';
  const nodeId = typeof body.nodeId === 'string' ? body.nodeId.trim() : '';
  const token = typeof body.token === 'string' ? body.token.trim() : '';

  if (!fileKey || !/^[a-zA-Z0-9]+$/.test(fileKey)) {
    return NextResponse.json({ error: 'Valid Figma fileKey is required.' }, { status: 400 });
  }
  if (!nodeId) {
    return NextResponse.json({ error: 'Valid nodeId is required.' }, { status: 400 });
  }
  if (!token) {
    return NextResponse.json({ error: 'Figma personal access token is required.' }, { status: 400 });
  }

  const format: ExportFormat = body.format === 'svg' || body.format === 'png' ? body.format : 'png';
  const scale =
    typeof body.scale === 'number' && Number.isFinite(body.scale) && body.scale > 0
      ? Math.min(Math.max(body.scale, 0.01), 4)
      : 2;

  const endpoint = `https://api.figma.com/v1/images/${encodeURIComponent(fileKey)}?ids=${encodeURIComponent(
    nodeId
  )}&format=${format}&scale=${scale}`;

  try {
    const res = await fetch(endpoint, {
      headers: { 'X-Figma-Token': token },
      cache: 'no-store',
    });

    if (!res.ok) {
      const message = FIGMA_ERROR_MESSAGES[res.status] ?? `Figma API error (${res.status}).`;
      return NextResponse.json({ error: message }, { status: res.status });
    }

    const data = (await res.json()) as {
      err?: string | null;
      images?: Record<string, string | null>;
    };

    if (data.err) {
      return NextResponse.json({ error: data.err }, { status: 400 });
    }

    const imageUrl = data.images?.[nodeId] ?? null;
    if (!imageUrl) {
      return NextResponse.json({ error: `No exported image returned for node "${nodeId}".` }, { status: 404 });
    }

    return NextResponse.json({ imageUrl });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to export Figma node.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
