import { Router, Request, Response } from 'express';
import { checkOllamaHealth } from '../ollama';
import { config } from '../config';

const router = Router();
const startTime = Date.now();

/**
 * GET /api/status
 * Public endpoint — no auth required for monitoring.
 */
router.get('/', async (_req: Request, res: Response): Promise<void> => {
  const health = await checkOllamaHealth();

  res.json({
    status: health.healthy && health.modelAvailable ? 'ok' : 'degraded',
    model: config.ollamaModel,
    ollamaUrl: config.ollamaBaseUrl,
    ollama: {
      healthy: health.healthy,
      modelAvailable: health.modelAvailable,
      error: health.error ?? null,
    },
    uptime: Math.floor((Date.now() - startTime) / 1000),
    telegramEnabled: Boolean(config.telegramBotToken),
    version: '1.0.0',
  });
});

export default router;
