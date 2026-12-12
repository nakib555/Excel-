import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { Env } from '../worker';

const makeEnv = (overrides: Partial<Env> = {}): Env => ({
  ASSETS: {
    fetch: async () =>
      new Response('<!doctype html><html><body>OK</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      }),
  },
  ...overrides,
});

test('worker /api/health returns JSON ok on GET and 405 on POST', async () => {
  const env = makeEnv();
  const getRes = await worker.fetch(new Request('https://app.example/api/health'), env);
  assert.equal(getRes.status, 200);
  const data = (await getRes.json()) as { ok: boolean; runtime: string };
  assert.equal(data.ok, true);
  assert.equal(data.runtime, 'cloudflare-workers');
  assert.equal(getRes.headers.get('X-Content-Type-Options'), 'nosniff');

  const postRes = await worker.fetch(
    new Request('https://app.example/api/health', { method: 'POST' }),
    env
  );
  assert.equal(postRes.status, 405);
});

test('worker returns JSON 404 for unknown /api/* routes instead of falling through to SPA HTML', async () => {
  const env = makeEnv();
  const res = await worker.fetch(new Request('https://app.example/api/does-not-exist'), env);
  assert.equal(res.status, 404);
  const body = (await res.json()) as { error: string };
  assert.match(body.error, /not found/i);
});

test('worker rejects cross-origin /api/ai requests and allows same-origin', async () => {
  const env = makeEnv();
  const crossRes = await worker.fetch(
    new Request('https://app.example/api/ai', {
      method: 'POST',
      headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Hello' }),
    }),
    env
  );
  assert.equal(crossRes.status, 403);
  assert.equal(crossRes.headers.get('Access-Control-Allow-Origin'), null);

  const sameOriginOpts = await worker.fetch(
    new Request('https://app.example/api/ai', {
      method: 'OPTIONS',
      headers: { Origin: 'https://app.example' },
    }),
    env
  );
  assert.equal(sameOriginOpts.status, 204);
  assert.equal(sameOriginOpts.headers.get('Access-Control-Allow-Origin'), 'https://app.example');
  assert.equal(sameOriginOpts.headers.get('X-Content-Type-Options'), 'nosniff');
});

test('worker /api/ai validates method, JSON, prompt length, payload size, and missing API key', async () => {
  const env = makeEnv();

  const getRes = await worker.fetch(new Request('https://app.example/api/ai'), env);
  assert.equal(getRes.status, 405);

  const badJsonRes = await worker.fetch(
    new Request('https://app.example/api/ai', { method: 'POST', body: '{bad json' }),
    env
  );
  assert.equal(badJsonRes.status, 400);

  const emptyRes = await worker.fetch(
    new Request('https://app.example/api/ai', {
      method: 'POST',
      body: JSON.stringify({ prompt: '   ' }),
    }),
    env
  );
  assert.equal(emptyRes.status, 400);

  const longRes = await worker.fetch(
    new Request('https://app.example/api/ai', {
      method: 'POST',
      body: JSON.stringify({ prompt: 'a'.repeat(8001) }),
    }),
    env
  );
  assert.equal(longRes.status, 400);

  const oversizedRes = await worker.fetch(
    new Request('https://app.example/api/ai', {
      method: 'POST',
      body: JSON.stringify({ prompt: 'x'.repeat(33 * 1024) }),
    }),
    env
  );
  assert.equal(oversizedRes.status, 413);

  const noKeyRes = await worker.fetch(
    new Request('https://app.example/api/ai', {
      method: 'POST',
      body: JSON.stringify({ prompt: 'Sum A1:A5' }),
    }),
    env
  );
  assert.equal(noKeyRes.status, 503);
});

test('worker /api/ai sends Gemini key via header (not URL) and separates systemInstruction from user prompt', async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedInit: RequestInit | undefined;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedInit = init;
    return Response.json({
      candidates: [{ content: { parts: [{ text: '=SUM(A1:A5)' }] }, finishReason: 'STOP' }],
    });
  }) as typeof fetch;

  try {
    const env = makeEnv({ GEMINI_API_KEY: 'test-secret-key-123', GEMINI_MODEL: 'gemini-2.5-flash' });
    const res = await worker.fetch(
      new Request('https://app.example/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Sum A1 to A5' }),
      }),
      env
    );

    assert.equal(res.status, 200);
    const data = (await res.json()) as { text: string };
    assert.equal(data.text, '=SUM(A1:A5)');

    assert.equal(capturedUrl.includes('test-secret-key-123'), false);
    assert.equal(capturedUrl.includes('?key='), false);
    assert.equal(
      (capturedInit?.headers as Record<string, string>)['x-goog-api-key'],
      'test-secret-key-123'
    );

    const payload = JSON.parse(String(capturedInit?.body));
    assert.ok(payload.systemInstruction?.parts?.[0]?.text);
    assert.equal(payload.contents?.[0]?.role, 'user');
    assert.equal(payload.contents?.[0]?.parts?.[0]?.text, 'Sum A1 to A5');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('worker /api/ai handles safety blocks and ASSETS fallback cleanly', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    Response.json({
      promptFeedback: { blockReason: 'SAFETY' },
    })) as typeof fetch;

  try {
    const env = makeEnv({ GEMINI_API_KEY: 'test-key' });
    const blockedRes = await worker.fetch(
      new Request('https://app.example/api/ai', {
        method: 'POST',
        body: JSON.stringify({ prompt: 'test' }),
      }),
      env
    );
    assert.equal(blockedRes.status, 422);

    const pageRes = await worker.fetch(new Request('https://app.example/'), env);
    assert.equal(pageRes.status, 200);
    assert.equal(pageRes.headers.get('X-Content-Type-Options'), 'nosniff');

    const missingAssetsRes = await worker.fetch(new Request('https://app.example/'), {});
    assert.equal(missingAssetsRes.status, 500);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
