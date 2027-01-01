import type { Bot, Context } from 'gramio';

const answered = new Set<string>();

// Ошибки показываются окном; заодно запоминаем, на какие нажатия уже ответили
export const setupCallbackAnswer = (bot: Bot) => {
    bot.preRequest('answerCallbackQuery', context => {
        const params = context.params;
        answered.add(params.callback_query_id);
        if (params.text && /^(❌|🚫)/.test(params.text)) params.show_alert = true;
        return context;
    });
};

// Если обработчик не ответил на нажатие, отвечаем за него
export const callbackAnswerMiddleware = async (context: Context<Bot>, next: () => Promise<unknown>) => {
    if (!context.is('callback_query')) return next();

    try {
        await next();
    } finally {
        if (!answered.delete(context.id)) {
            await context.answerCallbackQuery().catch(() => { });
            answered.delete(context.id);
        }
    }
};
