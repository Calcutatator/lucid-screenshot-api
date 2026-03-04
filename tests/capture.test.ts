import { describe, it, expect, mock, beforeEach } from 'bun:test';
import {
  validateUrl,
  resolveViewport,
  captureScreenshot,
  CaptureValidationError,
  CaptureTimeoutError,
} from '../src/capture';

// ─── URL Validation Tests ────────────────────────────────────────────────────

describe('validateUrl', () => {
  it('should accept a valid http URL', () => {
    expect(() => validateUrl('http://example.com')).not.toThrow();
  });

  it('should accept a valid https URL', () => {
    expect(() => validateUrl('https://example.com')).not.toThrow();
  });

  it('should accept a URL with path and query params', () => {
    expect(() => validateUrl('https://example.com/path?q=1&b=2')).not.toThrow();
  });

  it('should reject an empty string', () => {
    expect(() => validateUrl('')).toThrow(CaptureValidationError);
  });

  it('should reject a non-URL string', () => {
    expect(() => validateUrl('not-a-url')).toThrow(CaptureValidationError);
    expect(() => validateUrl('not-a-url')).toThrow('Invalid URL');
  });

  it('should reject ftp protocol', () => {
    expect(() => validateUrl('ftp://files.example.com/data.txt')).toThrow(CaptureValidationError);
    expect(() => validateUrl('ftp://files.example.com/data.txt')).toThrow('only http and https are allowed');
  });

  it('should reject file protocol', () => {
    expect(() => validateUrl('file:///etc/passwd')).toThrow(CaptureValidationError);
    expect(() => validateUrl('file:///etc/passwd')).toThrow('only http and https are allowed');
  });

  it('should reject javascript protocol', () => {
    expect(() => validateUrl('javascript:alert(1)')).toThrow(CaptureValidationError);
  });

  it('should reject data protocol', () => {
    expect(() => validateUrl('data:text/html,<h1>hello</h1>')).toThrow(CaptureValidationError);
    expect(() => validateUrl('data:text/html,<h1>hello</h1>')).toThrow('only http and https are allowed');
  });
});

// ─── Viewport Resolution Tests ───────────────────────────────────────────────

describe('resolveViewport', () => {
  it('should return defaults when no options are provided', () => {
    const result = resolveViewport();
    expect(result).toEqual({ width: 1280, height: 720, fullPage: false });
  });

  it('should return defaults when an empty object is provided', () => {
    const result = resolveViewport({});
    expect(result).toEqual({ width: 1280, height: 720, fullPage: false });
  });

  it('should use provided width and height', () => {
    const result = resolveViewport({ width: 1920, height: 1080 });
    expect(result.width).toBe(1920);
    expect(result.height).toBe(1080);
  });

  it('should use provided fullPage option', () => {
    const result = resolveViewport({ fullPage: true });
    expect(result.fullPage).toBe(true);
  });

  it('should accept minimum viewport dimensions (320x240)', () => {
    const result = resolveViewport({ width: 320, height: 240 });
    expect(result.width).toBe(320);
    expect(result.height).toBe(240);
  });

  it('should accept maximum viewport dimensions (3840x2160)', () => {
    const result = resolveViewport({ width: 3840, height: 2160 });
    expect(result.width).toBe(3840);
    expect(result.height).toBe(2160);
  });

  it('should reject width below minimum (319)', () => {
    expect(() => resolveViewport({ width: 319 })).toThrow(CaptureValidationError);
    expect(() => resolveViewport({ width: 319 })).toThrow('Width must be between 320 and 3840');
  });

  it('should reject height below minimum (239)', () => {
    expect(() => resolveViewport({ height: 239 })).toThrow(CaptureValidationError);
    expect(() => resolveViewport({ height: 239 })).toThrow('Height must be between 240 and 2160');
  });

  it('should reject width above maximum (3841)', () => {
    expect(() => resolveViewport({ width: 3841 })).toThrow(CaptureValidationError);
    expect(() => resolveViewport({ width: 3841 })).toThrow('Width must be between 320 and 3840');
  });

  it('should reject height above maximum (2161)', () => {
    expect(() => resolveViewport({ height: 2161 })).toThrow(CaptureValidationError);
    expect(() => resolveViewport({ height: 2161 })).toThrow('Height must be between 240 and 2160');
  });

  it('should reject NaN width', () => {
    expect(() => resolveViewport({ width: NaN })).toThrow(CaptureValidationError);
    expect(() => resolveViewport({ width: NaN })).toThrow('Width must be a finite number');
  });

  it('should reject Infinity height', () => {
    expect(() => resolveViewport({ height: Infinity })).toThrow(CaptureValidationError);
    expect(() => resolveViewport({ height: Infinity })).toThrow('Height must be a finite number');
  });

  it('should round fractional dimensions', () => {
    const result = resolveViewport({ width: 1280.7, height: 720.3 });
    expect(result.width).toBe(1281);
    expect(result.height).toBe(720);
  });
});

// ─── captureScreenshot Integration Tests (Mocked) ───────────────────────────

describe('captureScreenshot', () => {
  const fakeScreenshotBuffer = Buffer.from('fake-png-data');
  let mockPage: any;
  let mockBrowser: any;

  beforeEach(() => {
    mockPage = {
      setViewport: mock(() => Promise.resolve()),
      goto: mock(() => Promise.resolve()),
      screenshot: mock(() => Promise.resolve(fakeScreenshotBuffer)),
    };
    mockBrowser = {
      newPage: mock(() => Promise.resolve(mockPage)),
      close: mock(() => Promise.resolve()),
    };
  });

  it('should reject invalid URLs before launching the browser', async () => {
    await expect(captureScreenshot('not-a-url')).rejects.toThrow(CaptureValidationError);
  });

  it('should reject non-http URLs before launching the browser', async () => {
    await expect(captureScreenshot('ftp://example.com')).rejects.toThrow(CaptureValidationError);
  });

  it('should reject invalid viewport dimensions before launching the browser', async () => {
    await expect(
      captureScreenshot('https://example.com', { width: 100 })
    ).rejects.toThrow(CaptureValidationError);
  });

  it('should call puppeteer with correct viewport and URL when mocked', async () => {
    // We mock the puppeteer module to avoid launching a real browser
    const puppeteerModule = await import('puppeteer');
    const originalLaunch = puppeteerModule.default.launch;

    puppeteerModule.default.launch = mock(() => Promise.resolve(mockBrowser)) as any;

    try {
      const result = await captureScreenshot('https://example.com', {
        width: 1920,
        height: 1080,
        fullPage: true,
      });

      expect(mockBrowser.newPage).toHaveBeenCalledTimes(1);
      expect(mockPage.setViewport).toHaveBeenCalledWith({ width: 1920, height: 1080 });
      expect(mockPage.goto).toHaveBeenCalledWith('https://example.com', {
        waitUntil: 'networkidle2',
        timeout: 30_000,
      });
      expect(mockPage.screenshot).toHaveBeenCalledWith({ type: 'png', fullPage: true });
      expect(mockBrowser.close).toHaveBeenCalledTimes(1);

      expect(result.url).toBe('https://example.com');
      expect(result.mimeType).toBe('image/png');
      expect(result.width).toBe(1920);
      expect(result.height).toBe(1080);
      expect(result.screenshot).toBe(fakeScreenshotBuffer.toString('base64'));
      expect(result.capturedAt).toBeTruthy();
      expect(result.durationMs).toBeGreaterThanOrEqual(0);
    } finally {
      puppeteerModule.default.launch = originalLaunch;
    }
  });

  it('should use default viewport when no options provided (mocked)', async () => {
    const puppeteerModule = await import('puppeteer');
    const originalLaunch = puppeteerModule.default.launch;

    puppeteerModule.default.launch = mock(() => Promise.resolve(mockBrowser)) as any;

    try {
      const result = await captureScreenshot('https://example.com');

      expect(mockPage.setViewport).toHaveBeenCalledWith({ width: 1280, height: 720 });
      expect(mockPage.screenshot).toHaveBeenCalledWith({ type: 'png', fullPage: false });
      expect(result.width).toBe(1280);
      expect(result.height).toBe(720);
    } finally {
      puppeteerModule.default.launch = originalLaunch;
    }
  });

  it('should close browser even when page.goto fails (mocked)', async () => {
    mockPage.goto = mock(() => Promise.reject(new Error('Navigation failed')));

    const puppeteerModule = await import('puppeteer');
    const originalLaunch = puppeteerModule.default.launch;

    puppeteerModule.default.launch = mock(() => Promise.resolve(mockBrowser)) as any;

    try {
      await expect(captureScreenshot('https://example.com')).rejects.toThrow(
        'Screenshot capture failed: Navigation failed'
      );
      expect(mockBrowser.close).toHaveBeenCalledTimes(1);
    } finally {
      puppeteerModule.default.launch = originalLaunch;
    }
  });

  it('should throw CaptureTimeoutError on timeout (mocked)', async () => {
    mockPage.goto = mock(() =>
      Promise.reject(new Error('Navigation timeout of 30000 ms exceeded'))
    );

    const puppeteerModule = await import('puppeteer');
    const originalLaunch = puppeteerModule.default.launch;

    puppeteerModule.default.launch = mock(() => Promise.resolve(mockBrowser)) as any;

    try {
      await expect(captureScreenshot('https://example.com')).rejects.toThrow(CaptureTimeoutError);
      expect(mockBrowser.close).toHaveBeenCalledTimes(1);
    } finally {
      puppeteerModule.default.launch = originalLaunch;
    }
  });

  it('should return a valid ISO 8601 capturedAt timestamp (mocked)', async () => {
    const puppeteerModule = await import('puppeteer');
    const originalLaunch = puppeteerModule.default.launch;

    puppeteerModule.default.launch = mock(() => Promise.resolve(mockBrowser)) as any;

    try {
      const result = await captureScreenshot('https://example.com');
      const parsed = new Date(result.capturedAt);
      expect(parsed.toISOString()).toBe(result.capturedAt);
    } finally {
      puppeteerModule.default.launch = originalLaunch;
    }
  });
});
