import { TelegramError } from 'gramio';

// Только ошибки, при которых писать пользователю действительно нельзя
export const isUnreachable = (error: unknown) =>
    error instanceof TelegramError && (error.code === 403 || /chat not found/i.test(error.message));
