import TelegramBot from 'node-telegram-bot-api';
import { v4 as uuidv4 } from 'uuid';
import { config } from './config';
import { chat } from './ollama';
import {
  findConversationByTelegramChat,
  createConversation,
  getMessages,
  addMessage,
  touchConversation,
  getUserByUsername,
} from './db';
import type { OllamaMessage } from './ollama';

let bot: TelegramBot | null = null;

export function startTelegramBot(): void {
  if (!config.telegramBotToken) return;

  bot = new TelegramBot(config.telegramBotToken, { polling: true });

  bot.on('message', async (msg) => {
    const chatId = msg.chat.id;
    const userId = msg.from?.id;
    const text = msg.text?.trim();

    if (!text || !userId) return;

    // Check if user is allowed
    if (
      config.telegramAllowedUserIds.length > 0 &&
      !config.telegramAllowedUserIds.includes(userId)
    ) {
      await bot!.sendMessage(chatId, '⛔ You are not authorized to use MedFusion.');
      return;
    }

    // /start command
    if (text === '/start') {
      await bot!.sendMessage(
        chatId,
        '👋 Welcome to *MedFusion* — your personal medical AI assistant powered by MedGemma 4B.\n\nSend me any medical question and I\'ll do my best to help.\n\n⚠️ Always consult a qualified healthcare professional for diagnosis and treatment.',
        { parse_mode: 'Markdown' },
      );
      return;
    }

    // /new command — start a new conversation
    if (text === '/new') {
      const convId = uuidv4();
      // Use the admin user's account for Telegram conversations
      const adminUser = getUserByUsername(config.adminUsername);
      if (!adminUser) {
        await bot!.sendMessage(chatId, '⚠️ MedFusion is not fully set up yet. Run setup first.');
        return;
      }
      createConversation(convId, adminUser.id, 'Telegram conversation', 'telegram', String(chatId));
      await bot!.sendMessage(chatId, '✅ Started a new conversation.');
      return;
    }

    // Find or create a conversation for this Telegram chat
    let conv = findConversationByTelegramChat(String(chatId));

    if (!conv) {
      const adminUser = getUserByUsername(config.adminUsername);
      if (!adminUser) {
        await bot!.sendMessage(chatId, '⚠️ MedFusion is not set up yet.');
        return;
      }
      const convId = uuidv4();
      createConversation(
        convId,
        adminUser.id,
        text.slice(0, 60),
        'telegram',
        String(chatId),
      );
      conv = { id: convId, user_id: adminUser.id };
    }

    // Store user message
    addMessage(uuidv4(), conv.id, 'user', text);

    // Send typing indicator
    await bot!.sendChatAction(chatId, 'typing');

    // Build message history
    const history = getMessages(conv.id);
    const ollamaMessages: OllamaMessage[] = [
      { role: 'system', content: config.systemPrompt },
      ...history.map((m) => ({ role: m.role as OllamaMessage['role'], content: m.content })),
    ];

    try {
      const reply = await chat(ollamaMessages);
      addMessage(uuidv4(), conv.id, 'assistant', reply);
      touchConversation(conv.id);

      // Split long replies (Telegram limit is 4096 chars)
      const chunks = splitMessage(reply, 4096);
      for (const chunk of chunks) {
        await bot!.sendMessage(chatId, chunk, { parse_mode: 'Markdown' });
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      console.error('[Telegram] Ollama error:', message);
      await bot!.sendMessage(
        chatId,
        '⚠️ Sorry, I encountered an error. Please check that Ollama and MedGemma 4B are running.',
      );
    }
  });

  bot.on('polling_error', (err) => {
    console.error('[Telegram] Polling error:', err.message);
  });

  console.log('[MedFusion] Telegram bot started');
}

function splitMessage(text: string, maxLength: number): string[] {
  if (text.length <= maxLength) return [text];
  const chunks: string[] = [];
  let remaining = text;
  while (remaining.length > 0) {
    chunks.push(remaining.slice(0, maxLength));
    remaining = remaining.slice(maxLength);
  }
  return chunks;
}

export function stopTelegramBot(): void {
  if (bot) {
    bot.stopPolling();
    bot = null;
  }
}
