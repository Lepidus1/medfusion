import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import {
  getConversations,
  getConversation,
  createConversation,
  deleteConversation,
  getMessages,
  addMessage,
  updateConversationTitle,
  touchConversation,
} from '../db';
import { streamChat } from '../ollama';
import { requireAuth } from '../auth';
import { config } from '../config';
import type { OllamaMessage } from '../ollama';

const router = Router();

// All chat routes require authentication
router.use(requireAuth);

/**
 * GET /api/conversations
 * List all conversations for the current user.
 */
router.get('/conversations', (req: Request, res: Response): void => {
  const conversations = getConversations(req.user!.userId);
  res.json(conversations);
});

/**
 * POST /api/conversations
 * Create a new conversation.
 */
router.post('/conversations', (req: Request, res: Response): void => {
  const id = uuidv4();
  const title = (req.body as { title?: string }).title ?? 'New conversation';
  createConversation(id, req.user!.userId, title, 'web');
  res.status(201).json({ id, title });
});

/**
 * DELETE /api/conversations/:id
 */
router.delete('/conversations/:id', (req: Request, res: Response): void => {
  const conv = getConversation(req.params.id, req.user!.userId);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }
  deleteConversation(req.params.id, req.user!.userId);
  res.status(204).send();
});

/**
 * GET /api/conversations/:id/messages
 */
router.get('/conversations/:id/messages', (req: Request, res: Response): void => {
  const conv = getConversation(req.params.id, req.user!.userId);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }
  const messages = getMessages(req.params.id);
  res.json(messages);
});

/**
 * POST /api/conversations/:id/chat
 * Send a user message and stream the assistant reply via SSE.
 *
 * The client should set: Accept: text/event-stream
 * Events emitted:
 *   data: {"type":"token","content":"..."}
 *   data: {"type":"done","messageId":"..."}
 *   data: {"type":"error","error":"..."}
 */
router.post('/conversations/:id/chat', async (req: Request, res: Response): Promise<void> => {
  const conv = getConversation(req.params.id, req.user!.userId);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }

  const { content } = req.body as { content?: unknown };
  if (typeof content !== 'string' || !content.trim()) {
    res.status(400).json({ error: 'content is required' });
    return;
  }

  // Store user message
  const userMsgId = uuidv4();
  addMessage(userMsgId, conv.id, 'user', content.trim());

  // Build message history for Ollama
  const history = getMessages(conv.id);
  const ollamaMessages: OllamaMessage[] = [
    { role: 'system', content: config.systemPrompt },
    ...history.map((m) => ({ role: m.role as OllamaMessage['role'], content: m.content })),
  ];

  // Auto-title conversation from first user message
  if (history.length === 1) {
    const shortTitle = content.trim().slice(0, 60) + (content.trim().length > 60 ? '…' : '');
    updateConversationTitle(conv.id, shortTitle);
  }

  // Set SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const send = (obj: unknown) => res.write(`data: ${JSON.stringify(obj)}\n\n`);

  try {
    let fullReply = '';

    fullReply = await streamChat(ollamaMessages, (token) => {
      send({ type: 'token', content: token });
    });

    // Store assistant reply
    const assistantMsgId = uuidv4();
    addMessage(assistantMsgId, conv.id, 'assistant', fullReply);
    touchConversation(conv.id);

    send({ type: 'done', messageId: assistantMsgId });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    send({ type: 'error', error: message });
  } finally {
    res.end();
  }
});

export default router;
