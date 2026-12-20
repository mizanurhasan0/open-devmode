import { NextRequest, NextResponse } from 'next/server';
import puppeteer, { type Browser } from 'puppeteer-core';
import { extractTokens } from '@/services/figmaNormalizer';
import type { DesignDocument, DesignNode } from '@/types/design';

const DEFAULT_CHROME_PATH =
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
} as const;

const PROTECTED_ERROR_MESSAGE =
  'This website is protected by login or anti-bot/CAPTCHA security and cannot be imported.';

interface ImportRequestBody {
  url?: unknown;
  viewport?: unknown;
}

interface ExtractedPageData {
  title: string;
  scrollHeight: number;
  bodyFills: DesignNode['fills'];
  children: DesignNode[];
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower === 'metadata' ||
    lower === 'metadata.google.internal' ||
    lower === '::1' ||
    lower === '0:0:0:0:0:0:0:1'
  ) {
    return true;
  }

  // IPv6 private/link-local/mapped ranges
  if (lower.includes(':')) {
    if (
      lower.startsWith('fe80:') ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('::ffff:127.') ||
      lower.startsWith('::ffff:10.') ||
      lower.startsWith('::ffff:169.254.') ||
      lower.startsWith('::ffff:192.168.')
    ) {
      return true;
    }
    return false;
  }

  // IPv4 dotted-quad checks
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4Match) return false;

  const octets = ipv4Match.slice(1).map((n) => Number(n));
  if (octets.some((n) => n < 0 || n > 255)) return true;

  const [a, b] = octets;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16

  return false;
}

function validatePublicHttpUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname || isPrivateOrLocalHostname(parsed.hostname)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  let body: ImportRequestBody;
  try {
    body = (await request.json()) as ImportRequestBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (typeof body.url !== 'string' || !body.url.trim()) {
    return NextResponse.json({ error: 'A valid website URL is required.' }, { status: 400 });
  }

  const targetUrl = validatePublicHttpUrl(body.url);
  if (!targetUrl) {
    return NextResponse.json(
      { error: 'Invalid or disallowed URL. Only public http/https URLs are supported.' },
      { status: 400 }
    );
  }

  const viewportKey = body.viewport === 'mobile' ? 'mobile' : 'desktop';
  const viewportSize = VIEWPORTS[viewportKey];

  let browser: Browser | null = null;
  try {
    browser = await puppeteer.launch({
      executablePath: process.env.CHROME_PATH || DEFAULT_CHROME_PATH,
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    const page = await browser.newPage();
    await page.setViewport(viewportSize);
    await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);

    const response = await page.goto(targetUrl.toString(), {
      waitUntil: 'networkidle2',
      timeout: 20000,
    });

    const status = response?.status();
    if (status === 401 || status === 403) {
      return NextResponse.json({ error: PROTECTED_ERROR_MESSAGE }, { status: 422 });
    }

    const isProtected = await page.evaluate(() => {
      const botSelectors = [
        '.cf-turnstile',
        '.g-recaptcha',
        '.h-captcha',
        'iframe[src*="recaptcha"]',
        'iframe[src*="hcaptcha"]',
        'iframe[src*="turnstile"]',
        '#challenge-form',
        '#cf-challenge-running',
      ];
      if (botSelectors.some((sel) => document.querySelector(sel) !== null)) {
        return true;
      }

      const bodyText = (document.body?.innerText || '').toLowerCase();
      const titleText = (document.title || '').toLowerCase();
      const combinedText = `${titleText}\n${bodyText}`;

      const gatePhrases = [
        'verify you are human',
        'cf-turnstile',
        'g-recaptcha',
        'h-captcha',
      ];
      if (gatePhrases.some((phrase) => combinedText.includes(phrase))) {
        return true;
      }

      if (/\bcaptcha\b/i.test(combinedText)) {
        return true;
      }

      // Detect full-screen password login form with very little other content
      const passwordInput = document.querySelector('input[type="password"]');
      if (passwordInput) {
        const trimmedLength = (document.body?.innerText || '').trim().length;
        const form = passwordInput.closest('form');
        const formTextLength = (form?.textContent || '').trim().length;
        const nonFormTextLength = Math.max(0, trimmedLength - formTextLength);
        if (trimmedLength < 600 && nonFormTextLength < 250) {
          return true;
        }
      }

      return false;
    });

    if (isProtected) {
      return NextResponse.json({ error: PROTECTED_ERROR_MESSAGE }, { status: 422 });
    }

    // Trigger lazy-loaded images and wait for webfonts to settle before extracting & capturing
    await page.evaluate(async () => {
      document.querySelectorAll('img[loading="lazy"]').forEach((img) => {
        img.setAttribute('loading', 'eager');
      });
      const step = Math.max(window.innerHeight, 600);
      const maxScroll = Math.min(document.documentElement.scrollHeight, 10000);
      for (let y = 0; y <= maxScroll; y += step) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 80));
      }
      window.scrollTo(0, 0);
      if (document.fonts?.ready) {
        await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
      }
      await new Promise((r) => setTimeout(r, 250));
    });

    const extracted: ExtractedPageData = await page.evaluate(() => {
      const MAX_ELEMENTS = 900;
      const MAX_DEPTH = 12;
      const SKIP_TAGS = new Set([
        'SCRIPT',
        'STYLE',
        'NOSCRIPT',
        'META',
        'LINK',
        'HEAD',
        'TITLE',
        'BR',
      ]);

      let count = 0;

      const parseColor = (raw: string): { hex: string; rgba: string; opacity: number } | null => {
        if (!raw || raw === 'transparent' || raw === 'none') return null;
        const match = raw.match(
          /rgba?\(\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)(?:\s*[,/]\s*(\d+(?:\.\d+)?))?\s*\)/i
        );
        if (!match) return null;

        const r = Math.min(255, Math.max(0, Math.round(Number(match[1]))));
        const g = Math.min(255, Math.max(0, Math.round(Number(match[2]))));
        const b = Math.min(255, Math.max(0, Math.round(Number(match[3]))));
        const a = match[4] !== undefined ? Math.min(1, Math.max(0, Number(match[4]))) : 1;

        if (a <= 0) return null;

        const toHex = (n: number) => n.toString(16).padStart(2, '0');
        const hex = `#${toHex(r)}${toHex(g)}${toHex(b)}`;
        const opacity = Number(a.toFixed(3));
        const rgba = `rgba(${r}, ${g}, ${b}, ${opacity})`;
        return { hex, rgba, opacity };
      };

      const mapAlign = (
        val: string
      ): 'MIN' | 'CENTER' | 'MAX' | 'STRETCH' | undefined => {
        if (val === 'flex-start' || val === 'start') return 'MIN';
        if (val === 'center') return 'CENTER';
        if (val === 'flex-end' || val === 'end') return 'MAX';
        if (val === 'stretch') return 'STRETCH';
        return undefined;
      };

      const mapJustify = (
        val: string
      ): 'MIN' | 'CENTER' | 'MAX' | 'SPACE_BETWEEN' | undefined => {
        if (val === 'flex-start' || val === 'start') return 'MIN';
        if (val === 'center') return 'CENTER';
        if (val === 'flex-end' || val === 'end') return 'MAX';
        if (val === 'space-between') return 'SPACE_BETWEEN';
        return undefined;
      };

      const mapTextAlign = (
        val: string
      ): 'LEFT' | 'CENTER' | 'RIGHT' | 'JUSTIFIED' | undefined => {
        if (val === 'left' || val === 'start') return 'LEFT';
        if (val === 'center') return 'CENTER';
        if (val === 'right' || val === 'end') return 'RIGHT';
        if (val === 'justify') return 'JUSTIFIED';
        return undefined;
      };

      const getElementName = (el: Element): string => {
        const aria = el.getAttribute('aria-label')?.trim();
        if (aria) return aria.slice(0, 40);
        const tag = el.tagName.toLowerCase();
        if (el.id) return `${tag}#${el.id}`.slice(0, 40);
        const cls =
          typeof el.className === 'string'
            ? el.className.trim().split(/\s+/)[0]
            : '';
        return cls ? `${tag}.${cls}`.slice(0, 40) : tag;
      };

      const extractCornerRadius = (
        style: CSSStyleDeclaration
      ): number | [number, number, number, number] | undefined => {
        const tl = Math.round(parseFloat(style.borderTopLeftRadius) || 0);
        const tr = Math.round(parseFloat(style.borderTopRightRadius) || 0);
        const br = Math.round(parseFloat(style.borderBottomRightRadius) || 0);
        const bl = Math.round(parseFloat(style.borderBottomLeftRadius) || 0);

        if (tl === 0 && tr === 0 && br === 0 && bl === 0) return undefined;
        if (tl === tr && tr === br && br === bl) return tl;
        return [tl, tr, br, bl];
      };

      const extractStrokes = (
        style: CSSStyleDeclaration
      ): { color: { hex: string; rgba: string; opacity: number }; width: number }[] => {
        const sides = [
          { w: style.borderTopWidth, s: style.borderTopStyle, c: style.borderTopColor },
          { w: style.borderRightWidth, s: style.borderRightStyle, c: style.borderRightColor },
          { w: style.borderBottomWidth, s: style.borderBottomStyle, c: style.borderBottomColor },
          { w: style.borderLeftWidth, s: style.borderLeftStyle, c: style.borderLeftColor },
        ];
        for (const side of sides) {
          if (side.s === 'none') continue;
          const width = parseFloat(side.w) || 0;
          if (width <= 0) continue;
          const color = parseColor(side.c);
          if (color) {
            return [{ color, width: Math.round(width * 10) / 10 }];
          }
        }
        return [];
      };

      const walkElement = (el: Element, depth: number): DesignNode | null => {
        if (count >= MAX_ELEMENTS || depth > MAX_DEPTH) return null;
        if (SKIP_TAGS.has(el.tagName)) return null;

        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') {
          return null;
        }

        const opacity = Math.min(1, Math.max(0, parseFloat(style.opacity) || 1));
        if (parseFloat(style.opacity) === 0) return null;

        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;

        count += 1;
        const id = `dom-${count}`;
        const bounds = {
          x: Math.round(rect.left + window.scrollX),
          y: Math.round(rect.top + window.scrollY),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        };

        const isImg = el.tagName === 'IMG';
        const isSvg = el.tagName === 'SVG' || el.tagName === 'svg';
        const textContent = el.children.length === 0 ? (el.textContent || '').trim() : '';
        const isLeafText = !isImg && !isSvg && el.children.length === 0 && textContent.length > 0;

        const fills: { hex: string; rgba: string; opacity: number }[] = [];
        const bgColor = parseColor(style.backgroundColor);
        if (bgColor && !isLeafText) {
          fills.push(bgColor);
        }
        if (isLeafText) {
          const textColor = parseColor(style.color);
          if (textColor) {
            fills.push(textColor);
          } else if (bgColor) {
            fills.push(bgColor);
          }
        }

        const strokes = extractStrokes(style);
        const cornerRadius = extractCornerRadius(style);

        let textStyle: DesignNode['textStyle'];
        if (isLeafText) {
          const rawLineHeight = parseFloat(style.lineHeight);
          textStyle = {
            fontFamily:
              style.fontFamily.split(',')[0]?.replace(/['"]/g, '').trim() || 'sans-serif',
            fontSize: Math.round(parseFloat(style.fontSize) || 16),
            fontWeight: parseInt(style.fontWeight, 10) || 400,
            lineHeight:
              style.lineHeight !== 'normal' && !Number.isNaN(rawLineHeight)
                ? Math.round(rawLineHeight)
                : undefined,
            textAlign: mapTextAlign(style.textAlign),
          };
        }

        let layout: DesignNode['layout'];
        if (style.display === 'flex' || style.display === 'inline-flex') {
          layout = {
            mode: style.flexDirection.startsWith('column') ? 'VERTICAL' : 'HORIZONTAL',
            gap: Math.round(
              parseFloat(style.gap) ||
                parseFloat(style.rowGap) ||
                parseFloat(style.columnGap) ||
                0
            ),
            paddingTop: Math.round(parseFloat(style.paddingTop) || 0),
            paddingRight: Math.round(parseFloat(style.paddingRight) || 0),
            paddingBottom: Math.round(parseFloat(style.paddingBottom) || 0),
            paddingLeft: Math.round(parseFloat(style.paddingLeft) || 0),
            alignItems: mapAlign(style.alignItems),
            justifyContent: mapJustify(style.justifyContent),
          };
        }

        const children: DesignNode[] = [];
        if (!isSvg && !isImg && depth < MAX_DEPTH) {
          for (const child of Array.from(el.children)) {
            if (count >= MAX_ELEMENTS) break;
            const childNode = walkElement(child, depth + 1);
            if (childNode) children.push(childNode);
          }
        }

        const type: DesignNode['type'] = isImg
          ? 'RECTANGLE'
          : isSvg
            ? 'VECTOR'
            : isLeafText
              ? 'TEXT'
              : 'FRAME';

        const node: DesignNode = {
          id,
          name: getElementName(el),
          type,
          visible: true,
          bounds,
          fills,
          strokes,
          opacity,
          children,
        };

        if (cornerRadius !== undefined) node.cornerRadius = cornerRadius;
        if (isLeafText) {
          node.characters = textContent;
          node.textStyle = textStyle;
        }
        if (layout) node.layout = layout;
        if (isImg) {
          const img = el as HTMLImageElement;
          const src = img.currentSrc || img.src;
          if (src) node.imageUrl = src;
        }

        return node;
      };

      const body = document.body;
      const bodyBg = body ? parseColor(window.getComputedStyle(body).backgroundColor) : null;
      const children: DesignNode[] = [];

      if (body) {
        for (const child of Array.from(body.children)) {
          if (count >= MAX_ELEMENTS) break;
          const node = walkElement(child, 1);
          if (node) children.push(node);
        }
      }

      const getMaxBottom = (nodes: DesignNode[]): number =>
        nodes.reduce(
          (max, n) => Math.max(max, n.bounds.y + n.bounds.height, getMaxBottom(n.children)),
          0
        );

      return {
        title: document.title || '',
        scrollHeight: Math.max(
          document.documentElement?.scrollHeight ?? 0,
          body?.scrollHeight ?? 0,
          Math.ceil(getMaxBottom(children)) + 32
        ),
        bodyFills: bodyBg
          ? [bodyBg]
          : [{ hex: '#FFFFFF', rgba: 'rgba(255, 255, 255, 1)', opacity: 1 }],
        children,
      };
    });

    const pageName = extracted.title.trim() || targetUrl.hostname;
    const captureHeight = Math.min(
      Math.max(viewportSize.height, extracted.scrollHeight),
      12000
    );

    let frameRenderUrl: string | undefined;
    try {
      const screenshotBase64 = (await page.screenshot({
        clip: { x: 0, y: 0, width: viewportSize.width, height: captureHeight },
        type: 'jpeg',
        quality: 88,
        encoding: 'base64',
      })) as string;
      if (screenshotBase64) {
        frameRenderUrl = `data:image/jpeg;base64,${screenshotBase64}`;
      }
    } catch {
      // Fallback to DOM-only rendering if full-page screenshot fails
    }

    const root: DesignNode = {
      id: 'website-root',
      name: pageName,
      type: 'FRAME',
      visible: true,
      bounds: {
        x: 0,
        y: 0,
        width: viewportSize.width,
        height: captureHeight,
      },
      fills: extracted.bodyFills,
      strokes: [],
      opacity: 1,
      frameRenderUrl,
      clipsContent: true,
      children: extracted.children,
    };

    const designDocument: DesignDocument = {
      id: `website-${Date.now()}`,
      name: pageName,
      source: 'website',
      lastModified: new Date().toISOString(),
      root,
      tokens: extractTokens(root),
    };

    return NextResponse.json({ document: designDocument });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Failed to import website.';
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}
