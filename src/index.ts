import { createAgent } from '@lucid-agents/core';
import { createAgentApp } from '@lucid-agents/hono';
import { http } from '@lucid-agents/http';
import { payments, paymentsFromEnv } from '@lucid-agents/payments';
import { z } from 'zod';
import { captureScreenshot } from './capture';

const agent = await createAgent({
  name: 'screenshot-api',
  version: '1.0.0',
  description: 'Screenshot API. Capture screenshots of web pages.',
})
  .use(http())
  .use(payments({ config: paymentsFromEnv() }))
  .build();

const { app, addEntrypoint } = await createAgentApp(agent);

addEntrypoint({
  key: 'screenshot',
  description: 'Capture a screenshot of a web page. Provide a URL and optional viewport dimensions.',
  price: '0.005',
  input: z.object({
    url: z.string().url().describe('The URL of the web page to capture'),
    width: z.number().int().min(320).max(3840).default(1280).describe('Viewport width in pixels'),
    height: z.number().int().min(240).max(2160).default(720).describe('Viewport height in pixels'),
    fullPage: z.boolean().default(false).describe('Capture the full scrollable page'),
  }),
  output: z.object({
    url: z.string().describe('The URL that was captured'),
    screenshot: z.string().describe('Base64-encoded PNG screenshot'),
    mimeType: z.string().describe('MIME type of the screenshot'),
    width: z.number().describe('Viewport width used'),
    height: z.number().describe('Viewport height used'),
    capturedAt: z.string().describe('ISO 8601 timestamp of capture'),
    durationMs: z.number().describe('Time taken to capture in milliseconds'),
  }),
  handler: async (ctx) => {
    const { url, width, height, fullPage } = ctx.input;

    const result = await captureScreenshot(url, { width, height, fullPage });

    return { output: result };
  },
});

const port = Number(process.env.PORT ?? 3000);
const server = Bun.serve({ port, fetch: app.fetch });
console.log(`Screenshot API running at http://${server.hostname}:${server.port}`);
