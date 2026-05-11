import { config } from './config';

export interface OllamaMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OllamaHealthResult {
  healthy: boolean;
  modelAvailable: boolean;
  error?: string;
}

/**
 * Check if Ollama is running and the medgemma:4b model is available.
 */
export async function checkOllamaHealth(): Promise<OllamaHealthResult> {
  try {
    const res = await fetch(`${config.ollamaBaseUrl}/api/tags`, {
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return { healthy: false, modelAvailable: false, error: `Ollama returned HTTP ${res.status}` };
    }

    const data = (await res.json()) as { models?: Array<{ name: string }> };
    const models: string[] = (data.models ?? []).map((m) => m.name);
    const modelAvailable = models.some(
      (m) => m === config.ollamaModel || m.startsWith(`${config.ollamaModel}:`),
    );

    return { healthy: true, modelAvailable };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return { healthy: false, modelAvailable: false, error: message };
  }
}

/**
 * Stream a chat completion from Ollama (medgemma:4b only).
 * Calls onChunk for each streamed token, returns the full assistant reply.
 */
export async function streamChat(
  messages: OllamaMessage[],
  onChunk: (token: string) => void,
): Promise<string> {
  const body = JSON.stringify({
    model: config.ollamaModel,
    messages,
    stream: true,
  });

  const res = await fetch(`${config.ollamaBaseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    signal: AbortSignal.timeout(120_000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Ollama API error ${res.status}: ${text}`);
  }

  if (!res.body) {
    throw new Error('Ollama returned no response body');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let fullReply = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const chunk = decoder.decode(value, { stream: true });
    const lines = chunk.split('\n').filter(Boolean);

    for (const line of lines) {
      try {
        const parsed = JSON.parse(line) as {
          message?: { content?: string };
          done?: boolean;
        };
        const token = parsed.message?.content ?? '';
        if (token) {
          fullReply += token;
          onChunk(token);
        }
      } catch {
        // Skip malformed lines
      }
    }
  }

  return fullReply;
}

/**
 * Non-streaming chat (used by Telegram bot).
 */
export async function chat(messages: OllamaMessage[]): Promise<string> {
  const body = JSON.stringify({
    model: config.ollamaModel,
    messages,
    stream: false,
  });

  const res = await fetch(`${config.ollamaBaseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    signal: AbortSignal.timeout(120_000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Ollama API error ${res.status}: ${text}`);
  }

  const data = (await res.json()) as { message?: { content?: string } };
  return data.message?.content ?? '';
}
