import { setTimeout as sleep } from 'node:timers/promises';

type Editable = { editText: (text: string, params?: any) => Promise<unknown>; };

// Повторяет редактирование при обрыве связи с Telegram. Не бросает исключений:
// сбой отправки сообщения не означает, что само действие не выполнено.
export const safeEdit = async (context: Editable, text: string, params?: object, attempts = 4) => {
    for (let i = 1; i <= attempts; i++) {
        try {
            await context.editText(text, params);
            return true;
        } catch (error) {
            // Предыдущая попытка дошла, но ответ потерялся
            if (error instanceof Error && /message is not modified/i.test(error.message)) return true;
            if (i === attempts) {
                console.error('[safeEdit]', error);
                return false;
            }
            await sleep(i * 500);
        }
    }
    return false;
};
