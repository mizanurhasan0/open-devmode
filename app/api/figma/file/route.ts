import { NextRequest, NextResponse } from 'next/server';
import { normalizeFigmaResponse } from '@/services/figmaNormalizer';
import type { DesignDocument, DesignNode } from '@/types/design';

const MAX_VECTOR_SVG_NODES = 30;
const IMAGE_FETCH_TIMEOUT_MS = 8000;

interface FileRequestBody {
  url?: unknown;
  token?: unknown;
}

const FIGMA_ERROR_MESSAGES: Record<number, string> = {
  403: 'Invalid or unauthorized Figma token (403).',
  404: 'Figma file or node not found (404).',
  429: 'Figma API rate limit exceeded. Please try again later (429).',
};

function parseFigmaInput(input: string): { fileKey: string; nodeId?: string } | null {
  const match = input.match(/figma\.com\/(?:file|design|proto)\/([a-zA-Z0-9]+)/i);
  if (match) {
    let nodeId: string | undefined;
    try {
      const parsed = new URL(input.startsWith('http') ? input : `https://${input}`);
      const rawNodeId = parsed.searchParams.get('node-id');
      if (rawNodeId) {
        nodeId = rawNodeId.replace(/-/g, ':');
      }
    } catch {
      // Ignore URL parsing failure if fileKey regex already matched
    }
    return { fileKey: match[1], nodeId };
  }

  if (/^[a-zA-Z0-9]+$/.test(input)) {
    return { fileKey: input };
  }

  return null;
}

function walkNodes(node: DesignNode, visitor: (n: DesignNode) => void): void {
  visitor(node);
  for (const child of node.children) {
    walkNodes(child, visitor);
  }
}

function walkDocument(doc: DesignDocument, visitor: (n: DesignNode) => void): void {
  walkNodes(doc.root, visitor);
  if (doc.pages) {
    for (const page of doc.pages) {
      walkNodes(page.root, visitor);
    }
  }
}

/**
 * Best-effort enrichment: attaches Figma raster image URLs (by imageRef)
 * and SVG URLs for up to 30 VECTOR nodes without failing the main response.
 */
async function attachDocumentImages(
  document: DesignDocument,
  fileKey: string,
  token: string
): Promise<void> {
  try {
    const imagesRes = await fetch(`https://api.figma.com/v1/files/${fileKey}/images`, {
      headers: { 'X-Figma-Token': token },
      cache: 'no-store',
      signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS),
    });

    if (imagesRes.ok) {
      const imagesData = (await imagesRes.json()) as {
        meta?: { images?: Record<string, string> };
      };
      const imagesMap = imagesData.meta?.images ?? {};
      walkDocument(document, (node) => {
        if (node.imageRef && imagesMap[node.imageRef]) {
          node.imageUrl = imagesMap[node.imageRef];
        }
      });
    }

    const vectorNodesById = new Map<string, DesignNode[]>();
    walkDocument(document, (node) => {
      if (node.type !== 'VECTOR' || node.imageUrl) return;
      const existing = vectorNodesById.get(node.id);
      if (existing) {
        existing.push(node);
      } else if (vectorNodesById.size < MAX_VECTOR_SVG_NODES) {
        vectorNodesById.set(node.id, [node]);
      }
    });

    if (vectorNodesById.size === 0) return;

    const ids = Array.from(vectorNodesById.keys());
    const svgRes = await fetch(
      `https://api.figma.com/v1/images/${fileKey}?ids=${encodeURIComponent(ids.join(','))}&format=svg`,
      {
        headers: { 'X-Figma-Token': token },
        cache: 'no-store',
        signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS),
      }
    );

    if (svgRes.ok) {
      const svgData = (await svgRes.json()) as {
        images?: Record<string, string | null>;
      };
      const svgMap = svgData.images ?? {};
      for (const [id, nodes] of vectorNodesById) {
        const svgUrl = svgMap[id];
        if (svgUrl) {
          for (const node of nodes) {
            node.imageUrl = svgUrl;
          }
        }
      }
    }
  } catch {
    // Image enrichment is best-effort; return the normalized document cleanly on failure/timeout
  }
}

export async function POST(req: NextRequest) {
  let body: FileRequestBody;
  try {
    body = (await req.json()) as FileRequestBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const token = typeof body.token === 'string' ? body.token.trim() : '';
  const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';

  if (!token) {
    return NextResponse.json({ error: 'Figma personal access token is required.' }, { status: 400 });
  }
  if (!rawUrl) {
    return NextResponse.json({ error: 'Figma URL or file key is required.' }, { status: 400 });
  }

  const parsed = parseFigmaInput(rawUrl);
  if (!parsed) {
    return NextResponse.json(
      { error: 'Invalid Figma URL or file key. Expected figma.com/(file|design|proto)/<key>.' },
      { status: 400 }
    );
  }

  const { fileKey, nodeId } = parsed;
  const endpoint = nodeId
    ? `https://api.figma.com/v1/files/${fileKey}/nodes?ids=${encodeURIComponent(nodeId)}`
    : `https://api.figma.com/v1/files/${fileKey}?depth=4`;

  try {
    const res = await fetch(endpoint, {
      headers: { 'X-Figma-Token': token },
      cache: 'no-store',
    });

    if (!res.ok) {
      const message = FIGMA_ERROR_MESSAGES[res.status] ?? `Figma API error (${res.status}).`;
      return NextResponse.json({ error: message }, { status: res.status });
    }

    const data = await res.json();
    const payload = nodeId
      ? {
          name: data.name,
          lastModified: data.lastModified,
          document: data.nodes?.[nodeId]?.document,
        }
      : data;

    if (!payload.document) {
      return NextResponse.json(
        { error: nodeId ? `Node "${nodeId}" not found in Figma file.` : 'Figma file returned no document.' },
        { status: 404 }
      );
    }

    const document = normalizeFigmaResponse(payload, 'figma-api', fileKey);
    await attachDocumentImages(document, fileKey, token);
    return NextResponse.json({ document });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch Figma file.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
