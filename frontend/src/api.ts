const BASE = '/api';

function getToken(): string | null {
  return localStorage.getItem('mf_token');
}

function authHeaders(): HeadersInit {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText })) as { error?: string };
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

// --- Auth ---

export async function login(username: string, password: string): Promise<{ token: string; username: string }> {
  const res = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  return handleResponse(res);
}

export async function getMe(): Promise<{ userId: string; username: string }> {
  const res = await fetch(`${BASE}/auth/me`, { headers: authHeaders() });
  return handleResponse(res);
}

// --- Status ---

export interface SystemStatus {
  status: 'ok' | 'degraded';
  model: string;
  ollamaUrl: string;
  ollama: { healthy: boolean; modelAvailable: boolean; error: string | null };
  uptime: number;
  telegramEnabled: boolean;
  version: string;
}

export async function getStatus(): Promise<SystemStatus> {
  const res = await fetch(`${BASE}/status`);
  return handleResponse(res);
}

// --- Conversations ---

export interface Conversation {
  id: string;
  title: string;
  source: string;
  created_at: string;
  updated_at: string;
}

export async function listConversations(): Promise<Conversation[]> {
  const res = await fetch(`${BASE}/conversations`, { headers: authHeaders() });
  return handleResponse(res);
}

export async function createConversation(title?: string): Promise<{ id: string; title: string }> {
  const res = await fetch(`${BASE}/conversations`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ title: title ?? 'New conversation' }),
  });
  return handleResponse(res);
}

export async function deleteConversation(id: string): Promise<void> {
  const res = await fetch(`${BASE}/conversations/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  if (!res.ok && res.status !== 204) {
    throw new Error(`Delete failed: HTTP ${res.status}`);
  }
}

// --- Messages ---

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  created_at: string;
}

export async function getMessages(conversationId: string): Promise<Message[]> {
  const res = await fetch(`${BASE}/conversations/${conversationId}/messages`, {
    headers: authHeaders(),
  });
  return handleResponse(res);
}

/**
 * Stream chat response using SSE.
 * Calls onToken for each token, onDone when complete, onError on failure.
 */
export function streamChat(
  conversationId: string,
  content: string,
  onToken: (token: string) => void,
  onDone: (messageId: string) => void,
  onError: (error: string) => void,
): () => void {
  const controller = new AbortController();

  (async () => {
    try {
      const res = await fetch(`${BASE}/conversations/${conversationId}/chat`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ content }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` })) as { error?: string };
        onError(body.error ?? `HTTP ${res.status}`);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const event = JSON.parse(line.slice(6)) as
              | { type: 'token'; content: string }
              | { type: 'done'; messageId: string }
              | { type: 'error'; error: string };

            if (event.type === 'token') onToken(event.content);
            else if (event.type === 'done') onDone(event.messageId);
            else if (event.type === 'error') onError(event.error);
          } catch {
            // skip malformed
          }
        }
      }
    } catch (err: unknown) {
      if ((err as Error).name !== 'AbortError') {
        onError(err instanceof Error ? err.message : String(err));
      }
    }
  })();

  return () => controller.abort();
}

// ---------------------------------------------------------------------------
// Specialists
// ---------------------------------------------------------------------------

export interface SpecialistInfo {
  id: string;
  name: string;
  emoji: string;
  description: string;
  color: string;
}

export async function listSpecialists(): Promise<SpecialistInfo[]> {
  const res = await fetch(`${BASE}/specialists`, { headers: authHeaders() });
  return handleResponse(res);
}

export interface SpecialistConversation {
  id: string;
  title: string;
  specialist_id: string;
  created_at: string;
  updated_at: string;
}

export async function listSpecialistConversations(
  specialistId: string,
): Promise<SpecialistConversation[]> {
  const res = await fetch(`${BASE}/specialists/${specialistId}/conversations`, {
    headers: authHeaders(),
  });
  return handleResponse(res);
}

export async function createSpecialistConversation(
  specialistId: string,
  title?: string,
): Promise<{ id: string; title: string; specialist_id: string }> {
  const res = await fetch(`${BASE}/specialists/${specialistId}/conversations`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ title }),
  });
  return handleResponse(res);
}

export async function deleteSpecialistConversation(id: string): Promise<void> {
  await fetch(`${BASE}/specialists/conversations/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
}

export async function getSpecialistMessages(conversationId: string): Promise<Message[]> {
  const res = await fetch(`${BASE}/specialists/conversations/${conversationId}/messages`, {
    headers: authHeaders(),
  });
  return handleResponse(res);
}

/** Stream a specialist chat — same SSE protocol as regular chat */
export function streamSpecialistChat(
  conversationId: string,
  content: string,
  onToken: (token: string) => void,
  onDone: (messageId: string) => void,
  onError: (error: string) => void,
): () => void {
  const controller = new AbortController();

  (async () => {
    try {
      const res = await fetch(`${BASE}/specialists/conversations/${conversationId}/chat`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ content }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({ error: `HTTP ${res.status}` })) as { error?: string };
        onError(body.error ?? `HTTP ${res.status}`);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const event = JSON.parse(line.slice(6)) as
              | { type: 'token'; content: string }
              | { type: 'done'; messageId: string }
              | { type: 'error'; error: string };
            if (event.type === 'token') onToken(event.content);
            else if (event.type === 'done') onDone(event.messageId);
            else if (event.type === 'error') onError(event.error);
          } catch { /* skip */ }
        }
      }
    } catch (err: unknown) {
      if ((err as Error).name !== 'AbortError') {
        onError(err instanceof Error ? err.message : String(err));
      }
    }
  })();

  return () => controller.abort();
}

// ---------------------------------------------------------------------------
// Consult (parallel multi-agent)
// ---------------------------------------------------------------------------

export interface ConsultResult {
  id: string;
  consult_session_id: string;
  specialist_id: string;
  content: string;
  status: 'pending' | 'streaming' | 'done' | 'error';
  error: string | null;
  created_at: string;
}

export interface ConsultSession {
  id: string;
  query: string;
  done: boolean;
  results: ConsultResult[];
}

export async function startConsult(
  query: string,
  specialistIds?: string[],
): Promise<{ consultSessionId: string; specialists: Array<{ resultId: string; specialistId: string }> }> {
  const res = await fetch(`${BASE}/consult`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ query, specialistIds }),
  });
  return handleResponse(res);
}

export async function pollConsult(sessionId: string): Promise<ConsultSession> {
  const res = await fetch(`${BASE}/consult/${sessionId}`, { headers: authHeaders() });
  return handleResponse(res);
}
