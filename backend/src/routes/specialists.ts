import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { requireAuth } from '../auth';
import { SPECIALISTS, getSpecialistById } from '../specialists';
import { streamChat, chat } from '../ollama';
import {
  createSpecialistConversation,
  getSpecialistConversations,
  getConversation,
  getMessages,
  addMessage,
  updateConversationTitle,
  touchConversation,
  deleteConversation,
  createConsultSession,
  createConsultResult,
  updateConsultResult,
  getConsultResults,
  getConsultSession,
} from '../db';
import type { OllamaMessage } from '../ollama';

const router = Router();
router.use(requireAuth);

// ---------------------------------------------------------------------------
// GET /api/specialists
// List all available specialists
// ---------------------------------------------------------------------------
router.get('/specialists', (_req: Request, res: Response): void => {
  res.json(
    SPECIALISTS.map(({ id, name, emoji, description, color }) => ({
      id,
      name,
      emoji,
      description,
      color,
    })),
  );
});

// ---------------------------------------------------------------------------
// GET /api/specialists/:specialistId/conversations
// List conversations for a specific specialist
// ---------------------------------------------------------------------------
router.get(
  '/specialists/:specialistId/conversations',
  (req: Request, res: Response): void => {
    const specialist = getSpecialistById(req.params.specialistId);
    if (!specialist) {
      res.status(404).json({ error: 'Specialist not found' });
      return;
    }
    const convs = getSpecialistConversations(req.user!.userId, specialist.id);
    res.json(convs);
  },
);

// ---------------------------------------------------------------------------
// POST /api/specialists/:specialistId/conversations
// Spawn a new conversation with a specific specialist
// ---------------------------------------------------------------------------
router.post(
  '/specialists/:specialistId/conversations',
  (req: Request, res: Response): void => {
    const specialist = getSpecialistById(req.params.specialistId);
    if (!specialist) {
      res.status(404).json({ error: 'Specialist not found' });
      return;
    }
    const id = uuidv4();
    const title =
      (req.body as { title?: string }).title ??
      `${specialist.emoji} ${specialist.name} session`;
    createSpecialistConversation(id, req.user!.userId, specialist.id, title);
    res.status(201).json({ id, title, specialist_id: specialist.id });
  },
);

// ---------------------------------------------------------------------------
// DELETE /api/specialists/conversations/:id
// Delete a specialist conversation
// ---------------------------------------------------------------------------
router.delete(
  '/specialists/conversations/:id',
  (req: Request, res: Response): void => {
    const conv = getConversation(req.params.id, req.user!.userId);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }
    deleteConversation(req.params.id, req.user!.userId);
    res.status(204).send();
  },
);

// ---------------------------------------------------------------------------
// GET /api/specialists/conversations/:id/messages
// ---------------------------------------------------------------------------
router.get(
  '/specialists/conversations/:id/messages',
  (req: Request, res: Response): void => {
    const conv = getConversation(req.params.id, req.user!.userId);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }
    res.json(getMessages(req.params.id));
  },
);

// ---------------------------------------------------------------------------
// POST /api/specialists/conversations/:id/chat
// Stream chat with a specialist agent (SSE)
// ---------------------------------------------------------------------------
router.post(
  '/specialists/conversations/:id/chat',
  async (req: Request, res: Response): Promise<void> => {
    const conv = getConversation(req.params.id, req.user!.userId);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }

    const specialistId = (conv as { specialist_id?: string }).specialist_id;
    const specialist = specialistId ? getSpecialistById(specialistId) : undefined;
    if (!specialist) {
      res.status(400).json({ error: 'Conversation has no specialist assigned' });
      return;
    }

    const { content } = req.body as { content?: unknown };
    if (typeof content !== 'string' || !content.trim()) {
      res.status(400).json({ error: 'content is required' });
      return;
    }

    const userMsgId = uuidv4();
    addMessage(userMsgId, conv.id, 'user', content.trim());

    const history = getMessages(conv.id);
    const ollamaMessages: OllamaMessage[] = [
      { role: 'system', content: specialist.systemPrompt },
      ...history.map((m) => ({ role: m.role as OllamaMessage['role'], content: m.content })),
    ];

    if (history.length === 1) {
      const short = content.trim().slice(0, 55);
      updateConversationTitle(conv.id, `${specialist.emoji} ${short}${short.length < content.trim().length ? '…' : ''}`);
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const send = (obj: unknown) => res.write(`data: ${JSON.stringify(obj)}\n\n`);

    try {
      const fullReply = await streamChat(ollamaMessages, (token) => {
        send({ type: 'token', content: token });
      });
      const assistantMsgId = uuidv4();
      addMessage(assistantMsgId, conv.id, 'assistant', fullReply);
      touchConversation(conv.id);
      send({ type: 'done', messageId: assistantMsgId, specialistId: specialist.id });
    } catch (err: unknown) {
      send({ type: 'error', error: err instanceof Error ? err.message : String(err) });
    } finally {
      res.end();
    }
  },
);

// ---------------------------------------------------------------------------
// POST /api/consult
// Spawn parallel sub-agents for all (or selected) specialists.
//
// Body: { query: string, specialistIds?: string[] }
//
// Response: { consultSessionId: string, results: [{id, specialistId},...] }
// The actual answers are fetched via GET /api/consult/:sessionId
// Background processing starts immediately.
// ---------------------------------------------------------------------------
router.post('/consult', async (req: Request, res: Response): Promise<void> => {
  const { query, specialistIds } = req.body as {
    query?: unknown;
    specialistIds?: unknown;
  };

  if (typeof query !== 'string' || !query.trim()) {
    res.status(400).json({ error: 'query is required' });
    return;
  }

  const targetIds: string[] =
    Array.isArray(specialistIds) && specialistIds.length > 0
      ? (specialistIds as string[]).filter((id) => getSpecialistById(id))
      : SPECIALISTS.map((s) => s.id);

  const consultSessionId = uuidv4();
  createConsultSession(consultSessionId, req.user!.userId, query.trim());

  // Create a result placeholder for each specialist
  const resultMap: Record<string, string> = {};
  for (const sId of targetIds) {
    const resultId = uuidv4();
    createConsultResult(resultId, consultSessionId, sId);
    resultMap[sId] = resultId;
  }

  // Respond immediately with session ID — processing is async
  res.status(202).json({
    consultSessionId,
    specialists: targetIds.map((sId) => ({
      resultId: resultMap[sId],
      specialistId: sId,
    })),
  });

  // Fan out — run all specialists in parallel (fire-and-forget)
  const tasks = targetIds.map(async (sId) => {
    const specialist = getSpecialistById(sId)!;
    const resultId = resultMap[sId];
    updateConsultResult(resultId, '', 'streaming');

    const messages: OllamaMessage[] = [
      { role: 'system', content: specialist.systemPrompt },
      { role: 'user', content: query.trim() },
    ];

    try {
      const reply = await chat(messages);
      updateConsultResult(resultId, reply, 'done');
    } catch (err: unknown) {
      updateConsultResult(
        resultId,
        '',
        'error',
        err instanceof Error ? err.message : String(err),
      );
    }
  });

  // Log any errors (responses already sent)
  Promise.all(tasks).catch((e) =>
    console.error('[MedFusion] Consult session error:', e),
  );
});

// ---------------------------------------------------------------------------
// GET /api/consult/:sessionId
// Poll results for a consult session
// ---------------------------------------------------------------------------
router.get('/consult/:sessionId', (req: Request, res: Response): void => {
  const session = getConsultSession(req.params.sessionId, req.user!.userId);
  if (!session) {
    res.status(404).json({ error: 'Consult session not found' });
    return;
  }

  const results = getConsultResults(req.params.sessionId);
  const allDone = results.every((r) => r.status === 'done' || r.status === 'error');

  res.json({
    id: session.id,
    query: session.query,
    done: allDone,
    results,
  });
});

export default router;
