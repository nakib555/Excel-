interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

interface Env {
  ASSETS: AssetsBinding;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
}

interface GeminiCandidatePart {
  text?: string;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiCandidatePart[];
    };
  }>;
  error?: {
    message?: string;
  };
}

const MAX_PROMPT_LENGTH = 8000;

const API_SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store',
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/ai') {
      if (request.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
          },
        });
      }

      if (request.method !== 'POST') {
        return Response.json({ error: 'Method not allowed' }, { status: 405, headers: API_SECURITY_HEADERS });
      }

      try {
        const body = (await request.json().catch(() => null)) as { prompt?: unknown } | null;
        const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
        if (!prompt) {
          return Response.json({ error: 'Prompt is required.' }, { status: 400, headers: API_SECURITY_HEADERS });
        }
        if (prompt.length > MAX_PROMPT_LENGTH) {
          return Response.json(
            { error: `Prompt must be at most ${MAX_PROMPT_LENGTH} characters.` },
            { status: 400, headers: API_SECURITY_HEADERS }
          );
        }

        const apiKey = env.GEMINI_API_KEY;
        if (!apiKey) {
          return Response.json(
            { error: 'GEMINI_API_KEY is not configured on the Cloudflare Worker.' },
            { status: 503, headers: API_SECURITY_HEADERS }
          );
        }

        const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
        const systemInstruction = `You are an expert Excel assistant.
Task: ${prompt}

If the user asks for data (e.g. "create a table of 5 planets"), respond ONLY with a JSON array of arrays (rows).
Example: [["Name", "Type"], ["Earth", "Planet"]]

If the user asks for a formula (e.g. "sum of column A"), respond ONLY with the formula string.
Example: =SUM(A:A)

If the user asks a question, just answer text.

Do not include markdown formatting (like \`\`\`json). Just raw content.`;

        const upstream = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: systemInstruction }] }],
            }),
          }
        );

        const data = (await upstream.json().catch(() => ({}))) as GeminiResponse;
        if (!upstream.ok) {
          return Response.json(
            { error: 'Upstream AI request failed. Please try again.' },
            { status: upstream.status >= 500 ? 502 : upstream.status, headers: API_SECURITY_HEADERS }
          );
        }

        const text = (data?.candidates?.[0]?.content?.parts || [])
          .map((part) => part.text || '')
          .join('')
          .trim();

        return Response.json({ text }, { headers: API_SECURITY_HEADERS });
      } catch {
        return Response.json({ error: 'Failed to generate content.' }, { status: 500, headers: API_SECURITY_HEADERS });
      }
    }

    return env.ASSETS.fetch(request);
  },
};
