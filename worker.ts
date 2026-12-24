export interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

export interface Env {
  ASSETS?: AssetsBinding;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
}

interface GeminiCandidatePart {
  text?: string;
}

interface GeminiResponse {
  candidates?: Array<{
    finishReason?: string;
    content?: {
      parts?: GeminiCandidatePart[];
    };
  }>;
  promptFeedback?: {
    blockReason?: string;
  };
  error?: {
    message?: string;
  };
}

const MAX_PROMPT_LENGTH = 8000;
const MAX_REQUEST_BYTES = 32 * 1024;
const UPSTREAM_TIMEOUT_MS = 25_000;
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const SAFE_MODEL_NAME_RE = /^[a-zA-Z0-9._-]+$/;

const LATTICE_SYSTEM_INSTRUCTION = `You are an expert Lattice spreadsheet assistant.
If the user asks for data (e.g. "create a table of 5 planets"), respond ONLY with a JSON array of arrays (rows).
Example: [["Name", "Type"], ["Earth", "Planet"]]

If the user asks for a formula (e.g. "sum of column A"), respond ONLY with the formula string.
Example: =SUM(A:A)

If the user asks a question, just answer text.

Do not include markdown formatting (like \`\`\`json). Just raw content.`;

const buildApiHeaders = (
  request: Request,
  url: URL,
  extraHeaders?: Record<string, string>
): Headers => {
  const headers = new Headers({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
    ...extraHeaders,
  });

  const origin = request.headers.get('Origin');
  if (origin && origin === url.origin) {
    headers.set('Access-Control-Allow-Origin', origin);
  }

  return headers;
};

const jsonResponse = (
  request: Request,
  url: URL,
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): Response => {
  return Response.json(body, {
    status,
    headers: buildApiHeaders(request, url, extraHeaders),
  });
};

const withAssetSecurityHeaders = (response: Response): Response => {
  const headers = new Headers(response.headers);
  if (!headers.has('X-Content-Type-Options')) {
    headers.set('X-Content-Type-Options', 'nosniff');
  }
  if (!headers.has('Referrer-Policy')) {
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};

const fetchWithTimeout = async (
  input: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const normalizedPath =
      url.pathname.length > 1 && url.pathname.endsWith('/')
        ? url.pathname.slice(0, -1)
        : url.pathname;

    if (normalizedPath === '/api/health') {
      if (request.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: buildApiHeaders(request, url, {
            'Access-Control-Allow-Methods': 'GET, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
          }),
        });
      }
      if (request.method !== 'GET') {
        return jsonResponse(request, url, { error: 'Method not allowed' }, 405, {
          Allow: 'GET, OPTIONS',
        });
      }
      return jsonResponse(request, url, { ok: true, runtime: 'cloudflare-workers' });
    }

    if (normalizedPath === '/api/ai') {
      const origin = request.headers.get('Origin');
      if (origin && origin !== url.origin) {
        return jsonResponse(request, url, { error: 'Cross-origin requests are not allowed.' }, 403);
      }

      if (request.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: buildApiHeaders(request, url, {
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
          }),
        });
      }

      if (request.method !== 'POST') {
        return jsonResponse(request, url, { error: 'Method not allowed' }, 405, {
          Allow: 'POST, OPTIONS',
        });
      }

      try {
        const contentLengthHeader = request.headers.get('Content-Length');
        if (contentLengthHeader) {
          const contentLength = Number(contentLengthHeader);
          if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
            return jsonResponse(
              request,
              url,
              { error: `Request payload must be at most ${MAX_REQUEST_BYTES} bytes.` },
              413
            );
          }
        }

        const rawBody = await request.text();
        if (new TextEncoder().encode(rawBody).byteLength > MAX_REQUEST_BYTES) {
          return jsonResponse(
            request,
            url,
            { error: `Request payload must be at most ${MAX_REQUEST_BYTES} bytes.` },
            413
          );
        }

        let body: { prompt?: unknown } | null = null;
        try {
          body = rawBody ? (JSON.parse(rawBody) as { prompt?: unknown }) : null;
        } catch {
          return jsonResponse(request, url, { error: 'Invalid JSON request body.' }, 400);
        }

        const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
        if (!prompt) {
          return jsonResponse(request, url, { error: 'Prompt is required.' }, 400);
        }
        if (prompt.length > MAX_PROMPT_LENGTH) {
          return jsonResponse(
            request,
            url,
            { error: `Prompt must be at most ${MAX_PROMPT_LENGTH} characters.` },
            400
          );
        }

        const apiKey = env?.GEMINI_API_KEY?.trim();
        if (!apiKey) {
          return jsonResponse(
            request,
            url,
            { error: 'GEMINI_API_KEY is not configured on the Cloudflare Worker.' },
            503
          );
        }

        const requestedModel = (env?.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
        const model = SAFE_MODEL_NAME_RE.test(requestedModel)
          ? requestedModel
          : DEFAULT_GEMINI_MODEL;

        const upstream = await fetchWithTimeout(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
            },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{ text: LATTICE_SYSTEM_INSTRUCTION }],
              },
              contents: [
                {
                  role: 'user',
                  parts: [{ text: prompt }],
                },
              ],
            }),
          },
          UPSTREAM_TIMEOUT_MS
        );

        const data = (await upstream.json().catch(() => ({}))) as GeminiResponse;
        if (!upstream.ok) {
          const safeStatus =
            upstream.status >= 500 ? 502 : upstream.status === 429 ? 429 : 400;
          return jsonResponse(
            request,
            url,
            { error: 'Upstream AI request failed. Please try again.' },
            safeStatus
          );
        }

        if (data?.promptFeedback?.blockReason) {
          return jsonResponse(
            request,
            url,
            { error: 'Request was blocked by AI safety filters. Try rephrasing your prompt.' },
            422
          );
        }

        const firstCandidate = data?.candidates?.[0];
        const text = (firstCandidate?.content?.parts || [])
          .map((part) => part.text || '')
          .join('')
          .trim();

        if (!text && firstCandidate?.finishReason === 'SAFETY') {
          return jsonResponse(
            request,
            url,
            { error: 'Response was blocked by AI safety filters.' },
            422
          );
        }

        return jsonResponse(request, url, { text });
      } catch (err: unknown) {
        const isAbort =
          typeof err === 'object' &&
          err !== null &&
          ('name' in err && (err as { name?: string }).name === 'AbortError');
        if (isAbort) {
          return jsonResponse(
            request,
            url,
            { error: 'AI service timed out. Please try again.' },
            504
          );
        }
        return jsonResponse(request, url, { error: 'Failed to generate content.' }, 500);
      }
    }

    if (normalizedPath === '/api' || normalizedPath.startsWith('/api/')) {
      return jsonResponse(request, url, { error: 'API route not found.' }, 404);
    }

    if (!env?.ASSETS || typeof env.ASSETS.fetch !== 'function') {
      return jsonResponse(
        request,
        url,
        { error: 'Static assets binding is not configured.' },
        500
      );
    }

    const assetResponse = await env.ASSETS.fetch(request);
    return withAssetSecurityHeaders(assetResponse);
  },
};
