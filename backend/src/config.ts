import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const config = {
  port: parseInt(process.env.PORT ?? '3000', 10),
  nodeEnv: process.env.NODE_ENV ?? 'development',

  jwtSecret: process.env.JWT_SECRET ?? 'INSECURE_DEFAULT_CHANGE_IN_PRODUCTION',
  // Expiry in seconds (default 24 h = 86400 s)
  jwtExpiresIn: parseInt(process.env.JWT_EXPIRES_IN_SECONDS ?? '86400', 10),

  adminUsername: process.env.ADMIN_USERNAME ?? 'admin',
  adminPassword: process.env.ADMIN_PASSWORD ?? 'changeme123',

  ollamaBaseUrl: process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434',
  ollamaModel: 'medgemma:4b', // Locked to MedGemma 4B only

  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN ?? '',
  telegramAllowedUserIds: (process.env.TELEGRAM_ALLOWED_USER_IDS ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
    .map(Number),

  dbPath: process.env.DB_PATH ?? path.resolve(__dirname, '../../data/medfusion.db'),

  systemPrompt:
    process.env.SYSTEM_PROMPT ??
    'You are MedFusion, a medical AI assistant powered by MedGemma. You provide evidence-based medical information to help healthcare professionals and patients understand health topics. Always recommend consulting a qualified healthcare professional for diagnosis and treatment decisions. Do not provide definitive diagnoses.',
} as const;
