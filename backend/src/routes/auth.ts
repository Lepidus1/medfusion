import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { getUserByUsername } from '../db';
import { signToken } from '../auth';

const router = Router();

/**
 * POST /api/auth/login
 * Body: { username: string, password: string }
 */
router.post('/login', async (req: Request, res: Response): Promise<void> => {
  const { username, password } = req.body as { username?: unknown; password?: unknown };

  if (typeof username !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'username and password are required' });
    return;
  }

  const user = getUserByUsername(username);
  if (!user) {
    // Use constant-time comparison to avoid user enumeration
    await bcrypt.compare(password, '$2a$12$invalidhashpadding000000000000000000000000000000000000000');
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  const token = signToken(user.id, user.username);
  res.json({ token, username: user.username });
});

/**
 * GET /api/auth/me
 */
router.get('/me', (req: Request, res: Response): void => {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthenticated' });
    return;
  }
  res.json({ userId: req.user.userId, username: req.user.username });
});

export default router;
