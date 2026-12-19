import { NextRequest, NextResponse } from 'next/server';
import type { DesignNode } from '@/types/design';

interface CodegenRequestBody {
  node?: unknown;
  apiKey?: unknown;
  provider?: unknown;
}

const MAX_CHILDREN_SUMMARY = 20;

function isDesignNode(value: unknown): value is DesignNode {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as DesignNode).id === 'string' &&
    typeof (value as DesignNode).name === 'string' &&
    typeof (value as DesignNode).type === 'string'
  );
}

function summarizeNode(node: DesignNode, depth = 0): Record<string, unknown> {
  const summary: Record<string, unknown> = {
    name: node.name,
    type: node.type,
    bounds: node.bounds,
    opacity: node.opacity,
  };

  if (node.layout && node.layout.mode !== 'NONE') {
    summary.layout = node.layout;
  }
  if (node.fills?.length) {
    summary.fills = node.fills.map((f) => ({ hex: f.hex, opacity: f.opacity }));
  }
  if (node.strokes?.length) {
    summary.strokes = node.strokes.map((s) => ({ hex: s.color.hex, width: s.width }));
  }
  if (node.cornerRadius !== undefined) {
    summary.cornerRadius = node.cornerRadius;
  }
  if (node.effects?.length) {
    summary.effects = node.effects;
  }
  if (node.characters) {
    summary.text = node.characters.slice(0, 200);
    if (node.textStyle) {
      summary.textStyle = node.textStyle;
    }
  }
  if (node.children?.length) {
    summary.childrenCount = node.children.length;
    if (depth < 2) {
      summary.children = node.children
        .slice(0, MAX_CHILDREN_SUMMARY)
        .map((child) => summarizeNode(child, depth + 1));
    }
  }

  return summary;
}

function buildCodegenPrompt(node: DesignNode): string {
  const spec = JSON.stringify(summarizeNode(node), null, 2);
  return [
    'Generate a clean, responsive React functional component using Tailwind CSS based on this Figma design node specification.',
    'Requirements:',
    '- Use semantic HTML and responsive Tailwind utility classes (flex/grid, gap, padding, colors, typography, border-radius, shadows).',
    '- Preserve text content, hierarchy, and visual proportions cleanly.',
    '- Output ONLY the TypeScript/JSX component code without markdown fences or explanations.',
    '',
    'Design node:',
    spec,
  ].join('\n');
}

function stripMarkdownFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```[a-zA-Z]*\n?/, '')
    .replace(/\n?```$/, '')
    .trim();
}

async function generateWithOpenAI(prompt: string, apiKey: string): Promise<NextResponse> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an expert frontend engineer converting Figma specs into clean React + Tailwind CSS.',
        },
        { role: 'user', content: prompt },
      ],
      temperature: 0.2,
    }),
  });

  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
    error?: { message?: string };
  };

  if (!res.ok) {
    return NextResponse.json(
      { error: data.error?.message ?? `OpenAI API error (${res.status}).` },
      { status: res.status }
    );
  }

  const code = stripMarkdownFences(data.choices?.[0]?.message?.content ?? '');
  return NextResponse.json({ code });
}

async function generateWithGemini(prompt: string, apiKey: string): Promise<NextResponse> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2 },
    }),
  });

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
    error?: { message?: string };
  };

  if (!res.ok) {
    return NextResponse.json(
      { error: data.error?.message ?? `Gemini API error (${res.status}).` },
      { status: res.status }
    );
  }

  const code = stripMarkdownFences(data.candidates?.[0]?.content?.parts?.[0]?.text ?? '');
  return NextResponse.json({ code });
}

export async function POST(req: NextRequest) {
  let body: CodegenRequestBody;
  try {
    body = (await req.json()) as CodegenRequestBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (!isDesignNode(body.node)) {
    return NextResponse.json({ error: 'Valid design node is required.' }, { status: 400 });
  }

  const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
  if (!apiKey) {
    return NextResponse.json({ error: 'API key is required.' }, { status: 400 });
  }

  const provider = body.provider === 'openai' ? 'openai' : 'gemini';
  const prompt = buildCodegenPrompt(body.node);

  try {
    return provider === 'openai'
      ? await generateWithOpenAI(prompt, apiKey)
      : await generateWithGemini(prompt, apiKey);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate code.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
