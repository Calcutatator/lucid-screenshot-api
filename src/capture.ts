import puppeteer, { type Browser } from 'puppeteer';

export interface CaptureOptions {
  width?: number;
  height?: number;
  fullPage?: boolean;
}

export interface CaptureResult {
  url: string;
  screenshot: string;
  mimeType: string;
  width: number;
  height: number;
  capturedAt: string;
  durationMs: number;
}

const MIN_WIDTH = 320;
const MIN_HEIGHT = 240;
const MAX_WIDTH = 3840;
const MAX_HEIGHT = 2160;
const DEFAULT_WIDTH = 1280;
const DEFAULT_HEIGHT = 720;
const TIMEOUT_MS = 30_000;

export class CaptureValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CaptureValidationError';
  }
}

export class CaptureTimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CaptureTimeoutError';
  }
}

/**
 * Validate that a URL is well-formed and uses http or https protocol.
 */
export function validateUrl(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new CaptureValidationError(`Invalid URL: ${url}`);
  }

  const protocol = parsed.protocol.toLowerCase();
  if (protocol !== 'http:' && protocol !== 'https:') {
    throw new CaptureValidationError(
      `Invalid URL protocol "${parsed.protocol}" - only http and https are allowed`
    );
  }
}

/**
 * Validate and resolve viewport dimensions, applying defaults and clamping to bounds.
 */
export function resolveViewport(options?: CaptureOptions): {
  width: number;
  height: number;
  fullPage: boolean;
} {
  const width = options?.width ?? DEFAULT_WIDTH;
  const height = options?.height ?? DEFAULT_HEIGHT;
  const fullPage = options?.fullPage ?? false;

  if (typeof width !== 'number' || !Number.isFinite(width)) {
    throw new CaptureValidationError('Width must be a finite number');
  }
  if (typeof height !== 'number' || !Number.isFinite(height)) {
    throw new CaptureValidationError('Height must be a finite number');
  }

  if (width < MIN_WIDTH || width > MAX_WIDTH) {
    throw new CaptureValidationError(
      `Width must be between ${MIN_WIDTH} and ${MAX_WIDTH}, got ${width}`
    );
  }
  if (height < MIN_HEIGHT || height > MAX_HEIGHT) {
    throw new CaptureValidationError(
      `Height must be between ${MIN_HEIGHT} and ${MAX_HEIGHT}, got ${height}`
    );
  }

  return { width: Math.round(width), height: Math.round(height), fullPage };
}

/**
 * Capture a screenshot of a web page.
 */
export async function captureScreenshot(
  url: string,
  options?: CaptureOptions
): Promise<CaptureResult> {
  validateUrl(url);
  const viewport = resolveViewport(options);

  const startTime = Date.now();
  let browser: Browser | null = null;

  try {
    browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    const page = await browser.newPage();
    await page.setViewport({ width: viewport.width, height: viewport.height });

    await page.goto(url, {
      waitUntil: 'networkidle2',
      timeout: TIMEOUT_MS,
    });

    const screenshotBuffer = await page.screenshot({
      type: 'png',
      fullPage: viewport.fullPage,
    });

    const screenshot = Buffer.from(screenshotBuffer).toString('base64');
    const durationMs = Date.now() - startTime;

    return {
      url,
      screenshot,
      mimeType: 'image/png',
      width: viewport.width,
      height: viewport.height,
      capturedAt: new Date().toISOString(),
      durationMs,
    };
  } catch (error: unknown) {
    if (error instanceof CaptureValidationError) {
      throw error;
    }

    const message = error instanceof Error ? error.message : String(error);

    if (message.includes('timeout') || message.includes('Timeout')) {
      throw new CaptureTimeoutError(
        `Screenshot timed out after ${TIMEOUT_MS}ms for URL: ${url}`
      );
    }

    throw new Error(`Screenshot capture failed: ${message}`);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}
