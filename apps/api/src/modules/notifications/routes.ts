import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { ApiError, ok } from '../../plugins/errors.ts';
import { processTelegramUpdate, telegramUpdate } from './commands.ts';
import { webhookConfigFromEnv } from './config.ts';
import { createReplyLimiter } from './reply-limit.ts';
import { createTelegramBot, type TelegramBot } from './telegram-bot.ts';
import { assertWebhookSecret, TELEGRAM_SECRET_HEADER } from './webhook-auth.ts';

const acknowledged = () => ok(true);
const BODY_LIMIT_BYTES = 64 * 1024;

const routes: FastifyPluginAsync = async (app) => {
  const takeReply = createReplyLimiter(app.telegramWebhook?.now);
  const authorizedBots = new WeakMap<FastifyRequest, TelegramBot>();

  app.setErrorHandler((error, _request, reply) => {
    const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
    if (code === 'FST_ERR_CTP_INVALID_JSON_BODY' || code === 'FST_ERR_CTP_EMPTY_JSON_BODY') {
      return reply.send(acknowledged());
    }
    // Delegate auth and size errors to the common API envelope.
    throw error;
  });

  app.post('/api/telegram/webhook', {
    bodyLimit: BODY_LIMIT_BYTES,
    onRequest: async (request) => {
      const injected = app.telegramWebhook;
      const env = injected ? null : webhookConfigFromEnv(process.env, () => {});
      assertWebhookSecret(injected?.secret ?? env?.webhookSecret, request.headers[TELEGRAM_SECRET_HEADER]);
      if (injected) authorizedBots.set(request, injected.bot);
      else if (env) authorizedBots.set(request, createTelegramBot({ token: env.token }));
    },
  }, async (request) => {
    const bot = authorizedBots.get(request);
    if (!bot) {
      throw new ApiError(503, 'TELEGRAM_WEBHOOK_NOT_CONFIGURED', 'Chưa cấu hình webhook Telegram.');
    }
    const update = telegramUpdate.safeParse(request.body);
    if (!update.success) return acknowledged();

    try {
      await processTelegramUpdate(app.pool, bot, update.data, takeReply);
    } catch {
      // PG errors can include values from SQL (such as a chat ID). Retry with a generic 5xx.
      request.log.error('Telegram webhook database operation failed');
      throw new ApiError(500, 'INTERNAL_ERROR', 'Không xử lý được cập nhật Telegram.');
    }
    return acknowledged();
  });
};

export default routes;
